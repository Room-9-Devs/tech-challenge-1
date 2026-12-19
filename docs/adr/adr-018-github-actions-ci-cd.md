# ADR-018 — GitHub Actions em vez de Jenkins para o Pipeline de CI/CD

- **Status:** Aprovado
- **Data:** 19/12/2026
- **Autor:** Felipe Santana
- **Revisores:** Julio Cavalcanti, Kevin Villanova, Matheus Andrell, Michel Lisboa

## Contexto

O projeto precisa de um pipeline de CI/CD que, a cada mudança, faça o build da aplicação, rode os testes unitários e de integração, analise as vulnerabilidades e gere a imagem Docker do backend, publicando-a quando sair uma versão nova.

O código já está no GitHub, na organização `Room-9-Devs`, e o fluxo de trabalho da equipe é baseado em *pull requests* para a `develop` e a `main`. A equipe é pequena e não tem ninguém dedicado a manter infraestrutura de CI.

## Decisão

Usar o **GitHub Actions** como ferramenta de CI/CD, com os workflows versionados no próprio repositório, em `.github/workflows`:

| Workflow | Quando roda | O que faz |
|---|---|---|
| `ci.yml` | PR, push para `main`/`develop` e publicação de release | Build da aplicação, chamada dos workflows abaixo e, se ambos passarem, build, análise e publicação da imagem Docker |
| `tests.yml` | Chamado pelo `ci.yml` e sob demanda | Testes unitários e de integração (Jest), com um PostgreSQL como *service container* |
| `trivy.yml` | Chamado pelo `ci.yml`, semanalmente e sob demanda | Análise de vulnerabilidades ([ADR-014](adr-014-analise-vulnerabilidades-trivy.md)) |

- A imagem é publicada no **GitHub Container Registry** (`ghcr.io/room-9-devs/tech-challenge-backend`), autenticada pelo `GITHUB_TOKEN`, sem credenciais extras.
- PRs e a `develop` só fazem o build e a análise da imagem. A publicação acontece no push para a `main` (`latest` e `sha-<commit>`) e na publicação de uma release (`vX.Y.Z`).
- As *actions* de terceiros são fixadas por SHA do commit, e não por tag, para evitar o uso de uma versão adulterada.

## Alternativas consideradas

### Jenkins

Servidor de automação *open source*, muito usado e com milhares de *plugins*.

Daria controle total sobre o ambiente de execução, mas exigiria hospedar e manter um servidor (instalação, atualizações, *backup*, segurança dos *plugins*), além de configurar *webhooks* e credenciais para integrá-lo ao GitHub e ao registry. Esse trabalho de operação não se justifica para uma equipe pequena e um único repositório, e o servidor seria mais um custo e mais um ponto de falha.

**Decisão:** Não adotado.

### GitLab CI

Equivalente ao GitHub Actions dentro do GitLab.

Exigiria migrar o repositório ou espelhá-lo no GitLab, separando o pipeline do lugar onde ficam os *pull requests* e as revisões.

**Decisão:** Não adotado.

## Consequências

### Positivas

- Sem servidor para manter: os *runners* são hospedados pelo GitHub
- Integração nativa com o repositório: o resultado de cada job aparece no próprio *pull request* e pode bloquear o merge
- Pipeline versionado junto com o código e revisado nos mesmos *pull requests*
- Publicação no GHCR com o `GITHUB_TOKEN`, sem credenciais extras para guardar
- Workflows reutilizáveis (`workflow_call`) permitem rodar os testes e o Trivy pelo `ci.yml` e também de forma isolada
- Gratuito para repositórios públicos, e com uma cota de minutos gratuitos para privados

### Negativas

- Dependência da plataforma do GitHub: migrar para outra ferramenta exigiria reescrever os workflows
- Repositórios privados têm cota limitada de minutos nos *runners* hospedados
- Menos controle sobre o ambiente de execução do que um servidor próprio; necessidades específicas exigiriam *runners self-hosted*
- O uso de *actions* de terceiros exige cuidado com a cadeia de suprimentos, por isso a fixação por SHA
