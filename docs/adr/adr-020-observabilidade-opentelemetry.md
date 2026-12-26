# ADR-020 — Observabilidade com OpenTelemetry

- **Status:** Proposto
- **Data:** 25/12/2026
- **Autor:** Matheus Andrell
- **Revisores:** A definir

## Contexto

A única fonte de diagnóstico da aplicação eram os logs em texto do NestJS e o histórico de eventos no banco. Com várias réplicas no Kubernetes, isso não basta para responder por que uma requisição demorou, qual consulta ou serviço externo falhou ou qual é a taxa de erro de uma rota.

Além disso, alguns dados não podem sair da aplicação: a URL `/work-order-approvals/:token/:decision` contém o token que aprova o orçamento ([ADR-011](adr-011-aprovacao-orcamento-por-email.md)), e as buscas podem trazer CPF ou CNPJ na query string.

## Decisão

Instrumentar o backend com o **OpenTelemetry** e enviar traces, métricas e logs por **OTLP**.

- **Início:** `infrastructure/telemetry/instrumentation.ts` é o primeiro import do `main.ts`, porque só os módulos carregados depois dele são instrumentados.
- **Opcional:** sem `OTEL_EXPORTER_OTLP_ENDPOINT`, a telemetria não inicia. Testes e CI não dependem dela.
- **Instrumentações escolhidas uma a uma:** HTTP, Express, NestJS, `pg`, `fetch` (FIPE e Resend), Pino e runtime do Node.js. As probes `/health` são ignoradas.
- **Dados sensíveis:** um `SpanProcessor` substitui o token de aprovação e a query string por `REDACTED` em todos os spans, antes da exportação. Um hook só no HTTP não bastaria: a instrumentação do NestJS também grava a URL completa. Os valores dos parâmetros SQL não são registrados.
- **Logs:** um `LoggerService` próprio sobre o **Pino** grava JSON, e o OpenTelemetry acrescenta `trace_id` e `span_id`. Os `Logger` do NestJS já existentes não mudam.
- **Encerramento:** no `SIGTERM`, os dados pendentes são enviados depois que o servidor HTTP fecha, com limite de 5 segundos para não atrasar o encerramento se o Collector estiver fora do ar.
- **Visualização no desenvolvimento:** imagem `grafana/otel-lgtm`, no profile `observability` do Docker Compose.

A aplicação só conhece o protocolo OTLP. Trocar a plataforma de visualização muda apenas a configuração.

## Alternativas consideradas

### SDK de um fornecedor (Datadog, New Relic)

Entregam painéis e alertas prontos, mas têm custo e prendem o código ao fornecedor.

**Decisão:** Não adotado.

### Prometheus, Tempo, Loki, Grafana e Collector em containers separados

É mais próximo de um ambiente de produção, mas exige configurar e manter cinco serviços para o mesmo resultado no desenvolvimento.

**Decisão:** Não adotado no ambiente local.

### Pacote `auto-instrumentations-node`

Ativa dezenas de instrumentações de uma vez, a maioria de bibliotecas que o projeto não usa, e aumenta as dependências analisadas pelo Trivy.

**Decisão:** Não adotado.

### `nestjs-pino`

Integra o Pino ao NestJS, mas, por padrão, anexa a cada log a URL e os cabeçalhos da requisição, inclusive o `Authorization`.

**Decisão:** Não adotado.

## Consequências

### Positivas

- Um único trace mostra a requisição, as consultas SQL e as chamadas externas
- Os logs podem ser localizados pelo `trace_id`
- Latência, volume e taxa de erro ficam disponíveis por rota
- A plataforma de visualização pode ser trocada sem alterar o código

### Negativas

- Maior consumo de CPU e memória. Em um teste local de saturação de `GET /work-orders`, com 100% dos traces coletados, a vazão caiu cerca de 20% e a memória subiu cerca de 25 MB por processo. Isso deve ser considerado nos limites e no HPA; se necessário, reduza a amostragem com `OTEL_TRACES_SAMPLER`
- Mais dependências para manter atualizadas
- Os pacotes de instrumentação ainda são `0.x` e podem trazer mudanças incompatíveis
- Uma rota nova com segredo na URL precisa ser incluída no `SpanProcessor`
- O `otel-lgtm` é voltado para desenvolvimento e demonstração, não para produção
- Os erros registrados nos spans incluem a mensagem da exceção, que não deve conter dados sensíveis
