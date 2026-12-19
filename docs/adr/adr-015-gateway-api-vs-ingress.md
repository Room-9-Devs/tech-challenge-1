# ADR-015 — Gateway API em vez de Ingress para a Entrada do Cluster

- **Status:** Aprovado
- **Data:** 18/12/2026
- **Autor:** Michel Lisboa
- **Revisores:** A definir

## Contexto

Ao levar o backend para o Kubernetes, é preciso expor a API (HTTP/HTTPS) para fora do cluster. Hoje a aplicação é um monólito, com um único `Service`, rotas simples (todo o tráfego vai para o mesmo backend, incluindo `/docs` e as páginas de aprovação de orçamento enviadas por e-mail) e, no futuro, será executada em um EKS na AWS.

Existem duas APIs do Kubernetes para isso:

- **Ingress:** API tradicional, em uso há anos, que descreve "host/caminho → Service".
- **Gateway API:** sucessora do Ingress, mantida pelo SIG-Network, com versão estável (`v1`) para HTTP desde outubro de 2023.

O fator decisivo é o estado de manutenção do controller mais usado para Ingress: o **ingress-nginx teve a aposentadoria anunciada pela comunidade Kubernetes em novembro de 2025, com a manutenção encerrada em março de 2026**. Sem correções de segurança, adotá-lo hoje seria começar o projeto sobre uma peça já descontinuada. Além disso, a própria API Ingress está congelada: as novidades de roteamento são desenvolvidas apenas no Gateway API.

## Decisão

Adotar a **Gateway API** (`GatewayClass`, `Gateway` e `HTTPRoute`) como ponto de entrada da aplicação, e não o Ingress.

- Os manifestos da aplicação (`k8s/base`) contêm o `Gateway` e o `HTTPRoute`, que independem do controller.
- A `GatewayClass` (que define **qual controller** atende o Gateway) fica separada, em `k8s/infra`, porque muda por ambiente.
- Em desenvolvimento (kind), o controller é o **Envoy Gateway**: instala-se com um único manifesto, já inclui os CRDs da Gateway API e não exige Helm. No EKS, o controller será escolhido na tarefa de infraestrutura (Envoy Gateway ou AWS Load Balancer Controller), **sem alterar** o `Gateway` e o `HTTPRoute` da aplicação.

### Por que a Gateway API

| Aspecto | Ingress | Gateway API |
|---|---|---|
| Manutenção | Controller mais usado (ingress-nginx) sem manutenção desde mar/2026; API congelada | Evolução ativa; é o caminho oficial do Kubernetes |
| Recursos de roteamento | Básicos (host e caminho). Reescrita, redirecionamento, *timeouts* e divisão de tráfego dependem de *annotations* de cada controller | Nativos na especificação: correspondência por cabeçalho/método/query, redirecionamento, reescrita, *timeouts*, divisão de tráfego por peso (canary), espelhamento |
| Portabilidade | *Annotations* não são portáveis entre controllers | Mesmo YAML funciona em controllers diferentes que implementam a especificação |
| Organização | Um único objeto mistura infraestrutura e aplicação | Separação por papéis: `GatewayClass`/`Gateway` (plataforma) e `HTTPRoute` (time da aplicação) |
| Evolução | Sem suporte nativo a gRPC, TCP/UDP e TLS passthrough padronizados | `GRPCRoute`, `TCPRoute`/`TLSRoute` e políticas, ainda em evolução |
| Simplicidade | YAML curto, ampla documentação | Mais objetos e CRDs a instalar, menos exemplos |

## Alternativas consideradas

### Ingress com ingress-nginx

Cobriria 100% da necessidade atual com pouco YAML e é a opção com mais material de referência. Descartado porque o controller não é mais mantido, e uma migração posterior para a Gateway API custaria mais do que começar com ela.

### Ingress com outro controller (Traefik, AWS Load Balancer Controller, NGINX Inc.)

Resolve o problema de manutenção, mas mantém a limitação da API Ingress (recursos avançados via *annotations* proprietárias, sem portabilidade). Também aceitaria a migração futura como dívida técnica.

### `Service` do tipo `LoadBalancer` direto

Mais simples, mas não oferece roteamento HTTP por caminho/host nem terminação TLS centralizada. Exigiria um balanceador por serviço, caso a aplicação seja dividida.

**Decisão:** Não adotados.

## Consequências

### Positivas

- O ponto de entrada não nasce sobre um componente descontinuado
- Recursos como *timeouts*, divisão de tráfego (canary) e reescrita ficam disponíveis sem *annotations* proprietárias
- A aplicação (`Gateway` + `HTTPRoute`) fica desacoplada do controller, e a troca dele entre kind e EKS é uma mudança só em `k8s/infra`
- A separação entre plataforma e aplicação combina com a evolução planejada (Terraform + Argo CD em outra tarefa)

### Negativas

- Mais objetos e CRDs a instalar no cluster antes da aplicação
- O suporte da Gateway API no AWS Load Balancer Controller é mais recente que o do Ingress: antes de usá-lo no EKS é preciso validar a versão e os recursos suportados
- Menos exemplos e material de apoio que o Ingress, e a maturidade varia por controller
- A equipe precisa aprender um modelo novo (`GatewayClass`/`Gateway`/`HTTPRoute`)
