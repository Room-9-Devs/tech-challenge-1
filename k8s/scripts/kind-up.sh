#!/usr/bin/env bash
# Sobe o ambiente local completo: cluster kind, "RDS local", metrics-server, Envoy Gateway,
# observabilidade (OpenTelemetry Collector e Grafana) e a aplicação.
# Uso: k8s/scripts/kind-up.sh                         (a partir de qualquer pasta)
#      OBSERVABILITY=false k8s/scripts/kind-up.sh     (sem Collector e Grafana, para poupar memória)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CLUSTER=oficina
IMAGE=oficina-backend:local
ENVOY_GATEWAY_VERSION=v1.10.1
METRICS_SERVER_VERSION=v0.9.2

echo ">> Cluster kind '$CLUSTER'"
if ! kind get clusters | grep -qx "$CLUSTER"; then
  kind create cluster --config "$ROOT/k8s/scripts/kind-config.yaml"
fi
kubectl config use-context "kind-$CLUSTER" >/dev/null

echo ">> Banco 'RDS local' (rede docker kind)"
docker compose -f "$ROOT/k8s/local-db/docker-compose.yml" up -d --wait

echo ">> metrics-server (necessário para o HPA)"
kubectl apply -f "https://github.com/kubernetes-sigs/metrics-server/releases/download/$METRICS_SERVER_VERSION/components.yaml"
# O kubelet do kind usa certificado autoassinado
kubectl -n kube-system patch deployment metrics-server --type=json \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]' || true

echo ">> Envoy Gateway $ENVOY_GATEWAY_VERSION (controller do Gateway API)"
kubectl apply --server-side -f "https://github.com/envoyproxy/gateway/releases/download/$ENVOY_GATEWAY_VERSION/install.yaml"
kubectl -n envoy-gateway-system wait --for=condition=Available deployment/envoy-gateway --timeout=180s
kubectl apply -k "$ROOT/k8s/infra/kind-gateway"

if [ "${OBSERVABILITY:-true}" = "true" ]; then
  echo ">> Observabilidade (OpenTelemetry Collector e Grafana)"
  kubectl apply -k "$ROOT/k8s/infra/observability"
fi

echo ">> Imagem da aplicação"
docker build --target production -t "$IMAGE" "$ROOT/backend"
kind load docker-image "$IMAGE" --name "$CLUSTER"

echo ">> Secret local (secrets.env)"
ENV_FILE="$ROOT/k8s/overlays/kind/secrets.env"
if [ ! -f "$ENV_FILE" ]; then
  cp "$ROOT/k8s/overlays/kind/secrets.env.example" "$ENV_FILE"
  if command -v openssl >/dev/null; then
    sed -i.bak "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" "$ENV_FILE" && rm -f "$ENV_FILE.bak"
  fi
fi

echo ">> Aplicando a aplicação (kustomize overlay kind)"
kubectl apply -k "$ROOT/k8s/overlays/kind"
kubectl -n oficina rollout status deployment/oficina-backend --timeout=300s

if [ "${OBSERVABILITY:-true}" = "true" ]; then
  echo ">> Aguardando o Collector e o Grafana (a primeira execução baixa as imagens)"
  # Não é essencial: a aplicação funciona sem a observabilidade
  kubectl -n observability rollout status daemonset/otel-collector --timeout=300s || true
  kubectl -n observability rollout status deployment/grafana-lgtm --timeout=600s || true
fi

echo
echo "Pronto: http://localhost:8080/health  |  http://localhost:8080/docs"
if [ "${OBSERVABILITY:-true}" = "true" ]; then
  echo "Grafana: kubectl -n observability port-forward svc/grafana-lgtm 3001:3000  ->  http://localhost:3001"
fi
