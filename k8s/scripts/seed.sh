#!/usr/bin/env bash
# Executa o seed (equivalente ao `npm run seed`) como um Job no cluster, depois que a aplicação subiu.
# Uso: k8s/scripts/seed.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
NS=oficina
JOB=oficina-seed

echo ">> Aguardando a aplicação (as migrations rodam no boot dos pods)"
kubectl -n "$NS" rollout status deployment/oficina-backend --timeout=300s

# Não concorrente: se já há um seed em execução, não inicia outro
ACTIVE=$(kubectl -n "$NS" get job "$JOB" -o jsonpath='{.status.active}' 2>/dev/null || true)
if [ -n "$ACTIVE" ] && [ "$ACTIVE" != "0" ]; then
  echo "Já existe um seed em execução ($JOB). Acompanhe com: kubectl -n $NS logs -f job/$JOB" >&2
  exit 1
fi

# Jobs são imutáveis: remove a execução anterior (já terminada) antes de criar a nova
kubectl -n "$NS" delete job "$JOB" --ignore-not-found --wait=true

# Mesma imagem (mesma versão) que está rodando
IMAGE=$(kubectl -n "$NS" get deployment oficina-backend -o jsonpath='{.spec.template.spec.containers[0].image}')
echo ">> Executando o seed com a imagem $IMAGE"
kubectl kustomize "$ROOT/k8s/jobs/seed" | sed "s|__IMAGE__|$IMAGE|" | kubectl apply -f -

# Espera terminar (sucesso ou falha) e mostra o log
kubectl -n "$NS" wait --for=condition=Complete "job/$JOB" --timeout=300s &
WAIT_OK=$!
kubectl -n "$NS" wait --for=condition=Failed "job/$JOB" --timeout=300s &
WAIT_FAIL=$!
wait -n "$WAIT_OK" "$WAIT_FAIL" || true
kill "$WAIT_OK" "$WAIT_FAIL" 2>/dev/null || true

kubectl -n "$NS" logs "job/$JOB" --tail=50 || true
if kubectl -n "$NS" get job "$JOB" -o jsonpath='{.status.succeeded}' | grep -q 1; then
  echo "Seed concluído."
else
  echo "O seed falhou. Veja: kubectl -n $NS describe job/$JOB" >&2
  exit 1
fi
