# ADR-017 — Kustomize para Organizar os Manifestos Kubernetes

- **Status:** Aprovado
- **Data:** 18/12/2026
- **Autor:** Michel Lisboa
- **Revisores:** A definir

## Contexto

A aplicação roda em mais de um ambiente: kind (desenvolvimento) e, futuramente, EKS (com Argo CD, em outra tarefa). Os ambientes compartilham quase tudo (Deployment, Service, HPA, PDB, Gateway), e diferem em poucos pontos: imagem e tag, endereço do banco, TLS do banco, URL pública, credenciais e a infraestrutura do Gateway.

Copiar o YAML por ambiente gera divergência. Precisamos de uma forma de manter uma **base única** e aplicar as diferenças de cada ambiente.

## Decisão

Usar o **Kustomize**, na estrutura `base` + `overlays`:

```
k8s/
  base/                  # manifestos comuns a todos os ambientes
  overlays/kind/         # diferenças do ambiente local
  infra/kind-gateway/    # GatewayClass do controller (cluster, não da aplicação)
```

- A base é válida sozinha (`kubectl kustomize k8s/base`).
- Cada overlay referencia a base e ajusta apenas o necessário: `images` (imagem/tag), `configMapGenerator` com `behavior: merge` (valores do ConfigMap), `secretGenerator` (Secret a partir de arquivo não versionado) e *patches* quando preciso.
- Aplicação com o próprio `kubectl`: `kubectl apply -k k8s/overlays/kind`.

## Alternativas consideradas

### YAML puro (um conjunto por ambiente)

Sem ferramenta nenhuma, mas duplica os arquivos e deixa os ambientes divergirem com o tempo. Descartado.

### Helm

Padrão de mercado para distribuir aplicações, com *templates* e valores. Descartado, por ora, porque a aplicação é uma só, de uso interno: *templates* Go no YAML dificultam a leitura, exigem a instalação do `helm`, e o benefício (empacotamento, parametrização complexa, lógica condicional) não compensa. O Helm continua útil para instalar componentes de terceiros, e o Argo CD suporta os dois.

### Jsonnet / CDK8s / Pulumi

Mais poderosos (linguagem de programação), mas adicionam uma linguagem e ferramentas à equipe sem necessidade para o tamanho atual.

**Decisão:** Não adotados.

## Consequências

### Positivas

- Uma única base, com as diferenças por ambiente explícitas e pequenas
- Sem *templates*: os arquivos da base são YAML válido do Kubernetes
- Integrado ao `kubectl` (`apply -k`, `diff -k`, `delete -k`, `kustomize`), sem instalar nada além dele
- Suportado nativamente pelo Argo CD, o que facilita a tarefa seguinte (EKS)
- O `secretGenerator` e o `configMapGenerator` evitam versionar credenciais e permitem gerar a configuração por ambiente

### Negativas

- Sem lógica condicional nem laços: diferenças maiores exigem *patches*, que podem ficar verbosos
- Os *patches* dependem da estrutura da base; mudar a base pode quebrar um overlay (valide com `kubectl kustomize`)
- Com `disableNameSuffixHash`, mudar um ConfigMap/Secret não reinicia os pods sozinho: é preciso `kubectl rollout restart`
- Uma segunda ferramenta (Helm) ainda será necessária para instalar componentes de terceiros, se forem adotados
