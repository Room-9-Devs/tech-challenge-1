# E-mails enviados ao cliente

O cliente recebe um e-mail na abertura da OS e a cada mudança de status ([ADR-019](../adr/adr-019-notificacao-cada-mudanca-status.md)). Todos usam o mesmo layout. O de orçamento traz os itens, o total e os botões para aprovar ou recusar; os demais informam a nova situação e o próximo passo.

Os exemplos usam dados fictícios.

| Status da OS | Quando é enviado | Assunto |
|---|---|---|
| [Recebida](#recebida) (`received`) | Abertura da OS | OS-0042/2026 aberta |
| [Em diagnóstico](#em-diagnóstico) (`under_diagnosis`) | Início do diagnóstico | Diagnóstico da OS-0042/2026 iniciado |
| [Aguardando aprovação](#aguardando-aprovação) (`awaiting_approval`) | Envio do orçamento | Orçamento da OS-0042/2026 disponível para aprovação |
| [Aprovada](#aprovada) (`approved`) | Aprovação do orçamento | Orçamento da OS-0042/2026 aprovado |
| [Em execução](#em-execução) (`in_progress`) | Início do serviço, após a confirmação do pagamento | Serviço da OS-0042/2026 iniciado |
| [Finalizada](#finalizada) (`completed`) | Conclusão do serviço | Serviço da OS-0042/2026 concluído |
| [Entregue](#entregue) (`delivered`) | Entrega do veículo | Veículo da OS-0042/2026 entregue |
| [Cancelada](#cancelada) (`cancelled`) | Recusa do orçamento | OS-0042/2026 cancelada |

O envio é feito pelo Resend, em reação aos [eventos de domínio](../ddd/eventos-de-dominio.md#reações-a-eventos) da OS. Uma falha no envio é registrada em log e não desfaz a operação. A configuração (`RESEND_API_KEY`, `EMAIL_FROM` e `EMAIL_REDIRECT_TO`) está no [README principal](../../README.md#configuração-do-ambiente).

## Exemplos

### Recebida

![E-mail do status Recebida: OS-0042/2026 aberta](1-received.png)

### Em diagnóstico

![E-mail do status Em diagnóstico: Diagnóstico da OS-0042/2026 iniciado](2-under_diagnosis.png)

### Aguardando aprovação

![E-mail do status Aguardando aprovação: Orçamento da OS-0042/2026 disponível para aprovação](3-awaiting_approval.png)

### Aprovada

![E-mail do status Aprovada: Orçamento da OS-0042/2026 aprovado](4-approved.png)

### Em execução

![E-mail do status Em execução: Serviço da OS-0042/2026 iniciado](5-in_progress.png)

### Finalizada

![E-mail do status Finalizada: Serviço da OS-0042/2026 concluído](6-completed.png)

### Entregue

![E-mail do status Entregue: Veículo da OS-0042/2026 entregue](7-delivered.png)

### Cancelada

![E-mail do status Cancelada: OS-0042/2026 cancelada](8-cancelled.png)

## Gerar a prévia

O comando abaixo gera os mesmos exemplos em HTML, a partir dos modelos usados no envio. Ele não envia e-mails nem precisa do banco ou da chave do Resend:

```bash
cd backend
npm run emails:preview
```

Abra `backend/emails-preview/index.html` no navegador. A pasta não é versionada. Ao alterar um modelo de e-mail, gere a prévia de novo e atualize as imagens desta página.
