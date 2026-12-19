# ADR-016 — Banco de Dados Externo ao Cluster Kubernetes (RDS)

- **Status:** Aprovado
- **Data:** 18/12/2026
- **Autor:** Michel Lisboa
- **Revisores:** A definir

## Contexto

O [ADR-002](adr-002-banco-dados.md) definiu o PostgreSQL como banco principal. Ao orquestrar a aplicação no Kubernetes, é preciso decidir **onde o banco executa**: dentro do cluster (como `StatefulSet` com volume persistente) ou fora dele (serviço gerenciado, como o Amazon RDS for PostgreSQL, previsto para o ambiente na AWS).

O backend é *stateless* e escala horizontalmente com facilidade (HPA). O banco é o oposto: guarda o estado, exige consistência transacional (mudança de status da OS junto com a reserva e a baixa de estoque) e não escala escrita simplesmente adicionando réplicas.

## Decisão

Manter o PostgreSQL **fora do cluster**. Os manifestos do Kubernetes não criam banco: a aplicação recebe o endereço e as credenciais por `ConfigMap` (`DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_SSL`) e `Secret` (`DATABASE_USER`, `DATABASE_PASSWORD`).

- **Em produção (AWS):** Amazon RDS for PostgreSQL, provisionado na tarefa de infraestrutura (Terraform).
- **Em desenvolvimento (kind):** um container PostgreSQL em `k8s/local-db/docker-compose.yml`, na rede docker do kind, simula o RDS com o host `rds-local`.
- A conexão com TLS é habilitada por `DATABASE_SSL=true`, pois o RDS exige conexão criptografada.

### Justificativa

1. **Escalar verticalmente primeiro.** Para o volume inicial de uma oficina, aumentar CPU, memória e armazenamento de uma única instância é mais simples, mais barato e mais seguro do que distribuir o banco (réplicas de escrita, *sharding*), que traz complexidade de consistência e operação. Quando a leitura pesar, o RDS oferece réplicas de leitura sem mudar a arquitetura da aplicação.
2. **Isolar falhas.** Um problema no cluster (nó, atualização, falta de recursos, remoção de um namespace por engano) não afeta os dados, e um problema no banco não derruba o plano de controle da aplicação.
3. **Operação gerenciada.** *Backups* automáticos, recuperação *point-in-time*, Multi-AZ, aplicação de *patches* e monitoramento ficam a cargo do serviço, sem a equipe operar *StatefulSet*, volumes e *failover*.
4. **Ciclo de vida diferente.** O banco muda raramente e deve sobreviver à recriação do cluster, enquanto o backend é recriado a cada versão.

## Alternativas consideradas

### PostgreSQL no cluster (StatefulSet + PVC)

Funciona e é conveniente em ambiente local, mas a equipe teria de operar *backup*, restauração, *failover*, atualização de versão e o desempenho do armazenamento. O estado passa a depender do ciclo de vida do cluster.

### Operador de banco no cluster (CloudNativePG, Zalando)

Reduz o trabalho operacional do item anterior, mas adiciona um componente para instalar e manter, e continua acoplando os dados ao cluster.

### Escalar o banco horizontalmente desde o início

Complexidade desproporcional ao tamanho atual do sistema, com impacto nas transações que o domínio exige.

**Decisão:** Não adotados.

## Consequências

### Positivas

- Os manifestos do Kubernetes ficam *stateless* e simples de recriar
- *Backup*, recuperação e alta disponibilidade vêm do serviço gerenciado
- Falhas do cluster não colocam os dados em risco
- Escalar a aplicação (HPA) não exige mexer no banco

### Negativas

- Custo adicional do RDS e dependência do provedor de nuvem
- O número de réplicas da aplicação é limitado pelas conexões que o banco aceita (o `pool` do TypeORM por pod multiplica com o HPA): ao aumentar o máximo de réplicas, é preciso conferir `max_connections` (ou usar um *pooler*)
- Latência de rede entre o cluster e o banco; o banco deve ficar na mesma região e VPC do EKS
- O ambiente local precisa de um container extra para simular o RDS
- As migrations rodam no *boot* da aplicação: com várias réplicas subindo ao mesmo tempo há risco de corrida, que deve ser tratado (ver [README do Kubernetes](../k8s/README.md))

## Referências

- [Amazon RDS for PostgreSQL](https://aws.amazon.com/rds/postgresql/)
- [Classes de instância do Amazon RDS (escala vertical)](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.DBInstanceClass.html)
