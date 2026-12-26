# Kubernetes

Manifestos para executar o backend no Kubernetes, organizados com **Kustomize** ([ADR-017](../adr/adr-017-kustomize.md)). A entrada é feita pela **Gateway API** ([ADR-015](../adr/adr-015-gateway-api-vs-ingress.md)) e o PostgreSQL fica **fora do cluster**, como o RDS da AWS ([ADR-016](../adr/adr-016-banco-externo-ao-cluster.md)).

```mermaid
flowchart TD
    U["Usuários"] --> E["Gateway (Envoy Gateway)"]
    E --> R["HTTPRoute"]
    R --> S["Service oficina-backend :80"]

    subgraph K8S["Cluster Kubernetes (namespace oficina)"]
        S --> D["Deployment oficina-backend"]
        D --> P1["Pod 1"]
        D --> P2["Pod 2"]
        D --> P3["Pod N"]

        CM["ConfigMap oficina-config"] -.-> D
        SEC["Secret oficina-secrets"] -.-> D

        MS["Metrics Server"] --> HPA["HPA (2 a 6 réplicas)"]
        HPA -->|"Aumenta ou reduz réplicas"| D
    end

    P1 --> DB["PostgreSQL (RDS / rds-local)"]
    P2 --> DB
    P3 --> DB

    subgraph OBS["Namespace observability"]
        OC["OpenTelemetry Collector (DaemonSet)"] --> G["Grafana, Tempo, Prometheus e Loki"]
    end
    D -->|"OTLP: traces, métricas e logs"| OC
    KL["Kubelet"] -->|"CPU e memória"| OC
```

## Conteúdo

| Recurso | Arquivo | Função |
|---|---|---|
| Namespace | [base/namespace.yaml](../../k8s/base/namespace.yaml) | Namespace `oficina`, com o perfil de segurança `restricted` |
| ConfigMap | [base/configmap.yaml](../../k8s/base/configmap.yaml) | Configurações não sensíveis (host do banco, porta, JWT_EXPIRES_IN, etc.) |
| Secret | [base/secret.example.yaml](../../k8s/base/secret.example.yaml) | **Modelo** das credenciais; o Secret real é gerado por overlay e não é versionado |
| Deployment | [base/deployment.yaml](../../k8s/base/deployment.yaml) | 2 réplicas iniciais, rolling update sem indisponibilidade, probes, *resources* e contexto de segurança |
| Service | [base/service.yaml](../../k8s/base/service.yaml) | `ClusterIP` na porta 80, encaminhando para a 3000 dos pods |
| HPA | [base/hpa.yaml](../../k8s/base/hpa.yaml) | 2 a 6 réplicas, alvo de 70% de CPU e 80% de memória |
| PodDisruptionBudget | [base/pdb.yaml](../../k8s/base/pdb.yaml) | Mantém ao menos 1 pod durante manutenção de nós |
| Gateway / HTTPRoute | [base/gateway.yaml](../../k8s/base/gateway.yaml), [base/httproute.yaml](../../k8s/base/httproute.yaml) | Ponto de entrada HTTP; encaminha `/` para o Service |
| GatewayClass | [infra/kind-gateway/](../../k8s/infra/kind-gateway) | Liga o Gateway ao controller (Envoy Gateway); fica fora da base porque muda por ambiente |
| Observabilidade | [infra/observability/](../../k8s/infra/observability) | OpenTelemetry Collector e Grafana, no namespace `observability` ([Observabilidade](#observabilidade)) |
| Banco local | [local-db/docker-compose.yml](../../k8s/local-db/docker-compose.yml) | Container PostgreSQL que simula o RDS |
| Job do seed | [jobs/seed/](../../k8s/jobs/seed) | Executa o seed de usuários sob demanda (`scripts/seed.sh`) |
| Scripts | [scripts/](../../k8s/scripts) | `kind-up.sh`, `kind-down.sh` e `seed.sh` |

### Requests e limits

| | CPU | Memória |
|---|---|---|
| `requests` (mínimo garantido, base do cálculo do HPA) | 100m | 256Mi |
| `limits` (máximo permitido) | 500m | 512Mi |

São valores iniciais: em repouso cada pod usa cerca de 1m de CPU e 56Mi de memória. Ajuste-os depois de medir com carga real (`kubectl top pods`).

### Probes

| Probe | Endpoint | O que verifica |
|---|---|---|
| `startupProbe` | `GET /health` | Aguarda o boot (migrations e seeds) por até 150 s |
| `livenessProbe` | `GET /health` | O processo responde (não consulta o banco, para não reiniciar pods por falha do banco) |
| `readinessProbe` | `GET /health/ready` | O banco está acessível; senão o pod sai do balanceamento |

## Como o Kustomize está organizado

```
k8s/
  base/                  # recursos comuns a todos os ambientes (válido sozinho)
    kustomization.yaml   #   lista de resources, namespace e tag da imagem
  overlays/
    kind/                # diferenças do ambiente local
      kustomization.yaml #   referencia a base e ajusta imagem, ConfigMap e Secret
      secrets.env.example
  infra/
    kind-gateway/        # GatewayClass + EnvoyProxy (infraestrutura do cluster, aplicada à parte)
    observability/       # OpenTelemetry Collector, Grafana e dashboard (também aplicada à parte)
```

- **Base:** os manifestos completos, com valores padrão. O `kustomization.yaml` aplica o namespace `oficina` a todos os recursos e fixa a tag da imagem em `images`.
- **Overlay:** um `kustomization.yaml` que aponta para `../../base` e muda só o necessário. O overlay `kind` usa:
  - `images`: troca `ghcr.io/room-9-devs/tech-challenge-backend:vX.Y.Z` por `oficina-backend:local`;
  - `configMapGenerator` com `behavior: merge`: sobrescreve `DATABASE_HOST`, `DATABASE_SSL` e `APP_PUBLIC_URL` no ConfigMap da base e acrescenta as variáveis `OTEL_*`;
  - `resources` com `clienttrafficpolicy.yaml`: habilita HTTP/1.0 no Envoy, para o teste do HPA com o `ab`;
  - `secretGenerator` com `envs`: cria o Secret `oficina-secrets` a partir de `secrets.env` (ignorado pelo git);
  - `generatorOptions.disableNameSuffixHash`: mantém os nomes `oficina-config` e `oficina-secrets` estáveis.
- **Infra:** a `GatewayClass` depende do controller instalado, então é aplicada separadamente. Num novo ambiente (EKS), crie um overlay e uma pasta de infra próprios.

### Comandos do Kustomize

Todos são do `kubectl` (a partir da raiz do repositório); não é preciso instalar o `kustomize`.

```bash
# Ver o YAML final gerado, sem aplicar
kubectl kustomize k8s/overlays/kind

# Comparar com o que está no cluster
kubectl diff -k k8s/overlays/kind

# Aplicar (cria ou atualiza)
kubectl apply -k k8s/overlays/kind

# Remover tudo o que o overlay criou
kubectl delete -k k8s/overlays/kind
```

Para criar um overlay novo (ex.: `overlays/eks`): crie a pasta com um `kustomization.yaml` que tenha `resources: [../../base]`, `namespace: oficina` e os ajustes do ambiente, e valide com `kubectl kustomize k8s/overlays/eks`.

**Trocar a versão da imagem** (publicada pelo CI como `vX.Y.Z` ou `sha-<commit>`, nunca `latest`):

```bash
cd k8s/overlays/<ambiente>
kustomize edit set image ghcr.io/room-9-devs/tech-challenge-backend=ghcr.io/room-9-devs/tech-challenge-backend:v1.2.0
# sem o binário kustomize: edite o campo images.newTag do kustomization.yaml
```

## Executar localmente (kind)

### Pré-requisitos

[Docker](https://docs.docker.com/get-docker/), [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation) e [kubectl](https://kubernetes.io/docs/tasks/tools/). As portas **8080** e **55432** do host devem estar livres. Reserve 6 GB de memória para o Docker: com a observabilidade, o cluster usou cerca de 4 GB sob carga. Em Windows, rode os scripts pelo Git Bash ou WSL.

### Executar os scripts no Windows

Os scripts em [scripts/](../../k8s/scripts) são bash. Use o **Git Bash** (vem com o Git para Windows), a partir da raiz do repositório:

```powershell
# No PowerShell ou no terminal do VS Code
& "C:\Program Files\Git\bin\bash.exe" k8s/scripts/kind-up.sh

# Opcional: alias para a sessão atual, para usar só "bash ..."
Set-Alias bash "C:\Program Files\Git\bin\bash.exe"
```

Ou abra o Git Bash na pasta do projeto (botão direito na pasta, "Open Git Bash here") e rode `bash k8s/scripts/kind-up.sh`.

> **Atenção:** no PowerShell, o comando `bash` sozinho costuma abrir o **WSL** (`C:\WINDOWS\system32\bash.exe`). Dentro do WSL o `kubectl` é outro e não enxerga o cluster do kind, e o erro típico é `the server could not find the requested resource`. Para conferir qual bash está em uso: `bash -c "uname -a"` (se mencionar `microsoft`, é o WSL).

### Subir tudo com um comando

```bash
bash k8s/scripts/kind-up.sh
```

O script cria um cluster chamado `oficina` (não mexe nos seus outros clusters) e executa, em ordem, os passos manuais abaixo. Para poupar memória, `OBSERVABILITY=false bash k8s/scripts/kind-up.sh` não instala o Collector nem o Grafana; a aplicação funciona do mesmo jeito.

### Passo a passo manual

```bash
# 1. Cluster kind (expõe a porta 8080 do host no NodePort 30080)
kind create cluster --config k8s/scripts/kind-config.yaml
kubectl config use-context kind-oficina

# 2. "RDS local": PostgreSQL na rede docker "kind" (precisa do passo 1)
docker compose -f k8s/local-db/docker-compose.yml up -d --wait

# 3. metrics-server (o HPA depende dele); no kind o kubelet usa certificado autoassinado
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.2/components.yaml
kubectl -n kube-system patch deployment metrics-server --type=json \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'

# 4. Controller da Gateway API (Envoy Gateway, já inclui os CRDs) e a GatewayClass
kubectl apply --server-side -f https://github.com/envoyproxy/gateway/releases/download/v1.10.1/install.yaml
kubectl -n envoy-gateway-system wait --for=condition=Available deployment/envoy-gateway --timeout=180s
kubectl apply -k k8s/infra/kind-gateway

# 5. Observabilidade (opcional): OpenTelemetry Collector e Grafana
kubectl apply -k k8s/infra/observability

# 6. Imagem da aplicação, carregada no cluster
docker build --target production -t oficina-backend:local backend
kind load docker-image oficina-backend:local --name oficina

# 7. Secret local (não versionado)
cp k8s/overlays/kind/secrets.env.example k8s/overlays/kind/secrets.env
#    opcional: coloque um JWT_SECRET forte (openssl rand -hex 32) e a RESEND_API_KEY

# 8. Aplicação
kubectl apply -k k8s/overlays/kind
kubectl -n oficina rollout status deployment/oficina-backend
```

### Verificar

```bash
kubectl -n oficina get pods,svc,hpa,pdb,gateway,httproute
curl http://localhost:8080/health          # {"status":"ok"}
curl http://localhost:8080/health/ready    # {"status":"ok","database":"up"}
# Swagger: http://localhost:8080/docs
```

Os usuários de demonstração ([README principal](../../README.md#usuários-de-demonstração-e-autenticação)) são criados pelo Job de seed, que você executa depois (ver [Executar o seed](#executar-o-seed-usuários-de-demonstração)).

### Testar o HPA

Acompanhe o HPA e os pods em dois terminais separados, enquanto gera carga por uma das opções abaixo:

```bash
kubectl -n oficina get hpa -w
kubectl -n oficina get pods -w
```

Use uma rota que gaste CPU, como `/docs-json` (gera o JSON do Swagger). `/health` é leve demais para disparar o HPA.

#### Opção 1: de fora do cluster, com o Apache Bench (`ab`)

A carga entra pelo Gateway, em `localhost:8080`, como um cliente real. Sem instalar nada, use o `ab` da imagem oficial do Apache (`httpd`), que acessa o host por `host.docker.internal`:

```bash
docker run --rm httpd:2.4-alpine \
  ab -k -t 90 -n 10000000 -c 30 http://host.docker.internal:8080/docs-json
```

| Parâmetro | Significado |
|---|---|
| `-k` | Reaproveita conexões (keep-alive). **Use sempre**: sem ele o `ab` abre uma conexão por requisição e, no Docker Desktop, trava com `apr_pollset_poll: The timeout specified has expired` |
| `-t 90` | Roda por 90 segundos |
| `-n 10000000` | Número máximo de requisições (alto, para o `-t` encerrar o teste; sem `-n`, o `-t` limita em 50.000) |
| `-c 30` | 30 conexões simultâneas |

Se tiver o `ab` instalado no computador (`apache2-utils` no Debian/Ubuntu, ou os binários do Apache no Windows), troque o endereço por `http://localhost:8080/docs-json` e omita o `docker run`. Em Linux, o `docker run` precisa de `--add-host=host.docker.internal:host-gateway`.

O `ab` fala HTTP/1.0, que o Envoy recusa por padrão (resposta `426 Upgrade Required`). O overlay `kind` inclui o [clienttrafficpolicy.yaml](../../k8s/overlays/kind/clienttrafficpolicy.yaml), que habilita HTTP/1.0 só no ambiente local.

Ao final, confira no resultado do `ab` `Failed requests: 0` e `Non-2xx responses` ausente. Se aparecer `Non-2xx responses`, o Gateway ou os pods estão recusando as requisições.

#### Opção 2: de dentro do cluster, sem ferramentas na máquina

```bash
kubectl -n oficina run load --image=busybox:1.37 --restart=Never -- sh -c \
  'for i in 1 2 3 4 5 6 7 8; do (while true; do wget -q -O- http://oficina-backend/docs-json >/dev/null; done) & done; wait'

# Parar a carga
kubectl -n oficina delete pod load
```

#### O que esperar

Resultados observados no kind: com a opção 1, a CPU foi a cerca de 280% do `request` e as réplicas subiram de 2 para 6 (o máximo), a cerca de 320 requisições por segundo; com a opção 2, de 2 para 4 e depois 6, em cerca de 1 minuto. O HPA aumenta rápido, mas só reduz as réplicas depois de 5 minutos abaixo da meta (`stabilizationWindowSeconds: 300`), e de uma em uma por minuto.

### Executar o seed (usuários de demonstração)

O `npm run seed` usa `ts-node`, que não existe na imagem de produção. Por isso o seed roda como um **Job** do Kubernetes ([jobs/seed](../../k8s/jobs/seed)), executando o código já compilado (`node dist/infrastructure/database/seeds/run-seeds.js`), com a mesma imagem, o mesmo ConfigMap e o mesmo Secret da aplicação.

```bash
bash k8s/scripts/seed.sh
```

O script:

1. espera o Deployment ficar pronto (as migrations rodam no boot dos pods, então as tabelas já existem);
2. recusa iniciar se já houver um seed em execução;
3. remove o Job anterior (Jobs são imutáveis) e cria um novo com a imagem que está rodando;
4. espera terminar e mostra o log.

**Sem execuções concorrentes**, em três camadas:

- O Job tem nome fixo (`oficina-seed`), `parallelism: 1` e `completions: 1`: o Kubernetes não cria um segundo enquanto o primeiro existe, e o `seed.sh` aborta se há um ativo.
- O `run-seeds.ts` pega um *advisory lock* do PostgreSQL (`pg_advisory_lock`): se duas execuções chegarem ao banco ao mesmo tempo, a segunda espera a primeira terminar.
- Os seeds são idempotentes (verificam se o registro existe antes de criar), então rodar de novo é seguro.

Comandos manuais, se preferir não usar o script:

```bash
IMAGE=$(kubectl -n oficina get deployment oficina-backend -o jsonpath='{.spec.template.spec.containers[0].image}')
kubectl kustomize k8s/jobs/seed | sed "s|__IMAGE__|$IMAGE|" | kubectl apply -f -
kubectl -n oficina logs -f job/oficina-seed
kubectl -n oficina delete job oficina-seed     # antes de rodar de novo
```

O Job é removido sozinho 1 hora depois de terminar (`ttlSecondsAfterFinished`). Os seeds de reparos, produtos e tipos de evento não passam por aqui: a própria aplicação os executa no boot.

### Observabilidade

O backend envia traces, métricas e logs por OTLP ao **OpenTelemetry Collector**, que identifica o pod de origem, coleta CPU e memória do kubelet e encaminha tudo ao Grafana ([ADR-020](../adr/adr-020-observabilidade-opentelemetry.md)).

```bash
kubectl -n observability get pods
kubectl -n observability port-forward svc/grafana-lgtm 3001:3000
```

Abra <http://localhost:3001> e, em **Dashboards**, o **Oficina - Backend**: requisições, latência p95 e erros por rota, CPU e memória por pod com a meta do HPA, erros nos logs e traces lentos. Para vê-lo em movimento, deixe-o aberto durante o [teste do HPA](#testar-o-hpa).

- **Um Collector por nó** (DaemonSet), porque cada um lê apenas o kubelet do próprio nó. O Service usa `internalTrafficPolicy: Local` para entregar a telemetria ao Collector do mesmo nó.
- **Permissões:** o Collector tem uma ClusterRole somente de leitura (pods, namespaces, ReplicaSets e `nodes/stats`).
- **Segurança:** o namespace usa o perfil `restricted`. O Grafana não pede login e, por isso, só é acessível por `port-forward`; não o exponha pelo Gateway.
- **Dados temporários:** o Grafana usa `emptyDir`, e o histórico se perde quando o pod é recriado. O `otel-lgtm` serve para desenvolvimento e demonstração.
- **Outro ambiente (ex.: EKS):** defina `OTEL_EXPORTER_OTLP_ENDPOINT` no overlay e aponte o exportador de [collector-config.yaml](../../k8s/infra/observability/collector-config.yaml) para a plataforma escolhida. Sem a variável, a telemetria fica desligada.
- **Alterar o dashboard:** edite-o no Grafana, exporte o JSON para [dashboards/oficina-backend.json](../../k8s/infra/observability/dashboards/oficina-backend.json) e rode `kubectl apply -k k8s/infra/observability`.

### Operação

```bash
kubectl -n oficina logs deploy/oficina-backend -f          # logs
kubectl -n oficina top pods                                # consumo (metrics-server)
kubectl -n oficina rollout restart deployment/oficina-backend  # após mudar ConfigMap/Secret
kubectl -n oficina rollout history deployment/oficina-backend
kubectl -n oficina rollout undo deployment/oficina-backend     # volta à versão anterior
kubectl -n oficina describe pod <pod>                      # diagnóstico (eventos, probes)
```

**Atualizar a aplicação:** reconstrua a imagem com outra tag (`docker build ... -t oficina-backend:v2`), carregue com `kind load docker-image`, ajuste `images.newTag` no overlay e rode `kubectl apply -k`. Com `maxUnavailable: 0`, não há indisponibilidade.

### Encerrar

```bash
bash k8s/scripts/kind-down.sh              # remove o cluster e o container do banco
bash k8s/scripts/kind-down.sh --volumes    # remove também os dados do banco
```

## Configuração e segredos

| Variável | Onde | Observação |
|---|---|---|
| `NODE_ENV`, `PORT`, `TZ`, `DATABASE_HOST/PORT/NAME`, `DATABASE_SSL`, `JWT_EXPIRES_IN`, `AUTH_THROTTLE_LIMIT`, `WORK_ORDER_APPROVAL_TTL_HOURS`, `TRUST_PROXY`, `APP_PUBLIC_URL`, `EMAIL_FROM` | ConfigMap `oficina-config` | Não sensíveis |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_RESOURCE_ATTRIBUTES`, `OTEL_METRIC_EXPORT_INTERVAL`, `OTEL_METRIC_EXPORT_TIMEOUT` | ConfigMap `oficina-config`, só no overlay `kind` | Telemetria; sem o endereço, fica desligada |
| `DATABASE_USER`, `DATABASE_PASSWORD`, `JWT_SECRET`, `RESEND_API_KEY`, `FIPE_API_TOKEN`, `EMAIL_REDIRECT_TO` | Secret `oficina-secrets` | Nunca versionar valores reais |

- `DATABASE_SSL=true` é obrigatório no RDS (TLS). No `rds-local` fica `false`.
- `TRUST_PROXY=1` faz o limite de tentativas de login (por IP) enxergar o IP real atrás do Gateway.
- Um Secret do Kubernetes é apenas codificado em base64, não criptografado. Na AWS, a tarefa de infraestrutura deve sincronizá-lo de um gerenciador de segredos (ex.: External Secrets + Secrets Manager).

## Limitações conhecidas

- **Migrations e seeds rodam no boot** de cada pod. Com várias réplicas subindo ao mesmo tempo no primeiro deploy contra um banco vazio, pode haver corrida entre as migrations. No kind, os 2 pods subiram sem problema, mas para um banco novo na AWS prefira subir primeiro com 1 réplica (`kubectl -n oficina scale deployment/oficina-backend --replicas=1`, esperar ficar pronto e aplicar o overlay completo) ou executar as migrations em um Job dedicado.
- O HPA só reduz as réplicas depois de 5 minutos abaixo da meta.
- Cada pod abre seu próprio *pool* de conexões: com 6 réplicas, confira o `max_connections` do banco.
- TLS e domínio próprio ainda não estão configurados (apenas HTTP na porta 80); entram na tarefa de infraestrutura.
