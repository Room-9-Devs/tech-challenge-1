# ADR-019 — Notificação do Cliente na Abertura e a Cada Mudança de Status da OS

- **Status:** Aprovado
- **Data:** 22/12/2026
- **Autor:** Julio Cavalcanti
- **Revisores:** Felipe Santana, Kevin Villanova, Matheus Andrell, Michel Lisboa

## Contexto

O [ADR-006](adr-006-envio-emails.md) definiu o envio de e-mails pelo Resend, disparado por eventos de domínio, e limitou os avisos a dois momentos da ordem de serviço (OS): `awaiting_approval` (orçamento) e `completed` (serviço concluído).

Nos demais momentos, o cliente só descobre que a OS avançou se consultar a API ou entrar em contato com a oficina. Ele não é avisado, por exemplo, de que o veículo entrou em diagnóstico, de que o serviço começou ou de que a OS foi cancelada.

## Decisão

Avisar o cliente por e-mail na **abertura da OS** e em **todas as mudanças de status**.

Este ADR complementa o ADR-006 e substitui apenas a regra de quando o e-mail é enviado. O provedor, o disparo por eventos e o envio *best-effort* continuam valendo, assim como o link de aprovação do [ADR-011](adr-011-aprovacao-orcamento-por-email.md).

- O `WorkOrderNotificationHandler` reage a dois eventos: `work_order.created`, para a abertura (`received`), e `work_order.status_changed`, para as demais mudanças.
- Em `awaiting_approval`, o e-mail continua trazendo o orçamento e os links para aprovar ou recusar.
- Nos demais status, um único modelo informa a nova situação e o próximo passo. Só os textos variam.
- Os textos são indexados pelo tipo `NotifiableStatus`: um status novo sem texto definido gera erro de compilação.

Os exemplos de todos os e-mails estão em [docs/emails](../emails/README.md).

## Alternativas consideradas

### Manter os avisos só no orçamento e na conclusão

Enviaria menos mensagens, mas deixaria o cliente sem informação no restante do atendimento, inclusive quando a OS é cancelada.

**Decisão:** Não adotado.

### Avisar só nas mudanças de status, sem a abertura

Bastaria reagir ao evento `work_order.status_changed`. Porém, a OS já nasce em `received`, sem mudança de status, e o cliente não receberia a confirmação de que o veículo foi recebido nem o número da OS.

**Decisão:** Não adotado.

### Um modelo de e-mail para cada status

Daria liberdade para diferenciar cada mensagem, mas repetiria a mesma estrutura em sete arquivos.

**Decisão:** Não adotado.

## Consequências

### Positivas

- O cliente acompanha a OS do início ao fim sem precisar consultar a API ou ligar para a oficina
- Os casos de uso não mudam: a notificação continua sendo uma reação aos eventos de domínio
- Os e-mails seguem o mesmo layout, e um status novo não fica sem texto por esquecimento

### Negativas

- O cliente recebe mais e-mails por OS: sete no fluxo completo, da abertura à entrega
- O consumo da cota do provedor aumenta na mesma proporção
- Não há opção para o cliente escolher quais avisos receber
- Como o envio continua sem fila nem nova tentativa, um aviso que falhar não é reenviado
