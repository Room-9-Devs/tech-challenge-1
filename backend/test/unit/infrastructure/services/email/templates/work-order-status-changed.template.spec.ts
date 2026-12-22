import { NotifiableStatus } from '@/application/ports/work-order-notifier.port';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';
import {
  WorkOrderStatusChangedEmailData,
  renderWorkOrderStatusChangedEmail,
} from '@/infrastructure/services/email/templates/work-order-status-changed.template';

describe('renderWorkOrderStatusChangedEmail', () => {
  const data: WorkOrderStatusChangedEmailData = {
    customerName: 'Maria Silva',
    orderNumber: 'OS-0042/2026',
    vehicle: 'Fiat Uno - ABC1D23',
    status: WorkOrderStatus.COMPLETED,
    changedAt: new Date('2026-10-06T12:00:00Z'),
  };

  it.each<[NotifiableStatus, string, string, string]>([
    [
      WorkOrderStatus.UNDER_DIAGNOSIS,
      'Diagnóstico da OS-0042/2026 iniciado',
      'O seu veículo Fiat Uno - ABC1D23 está em diagnóstico.',
      'receberá o orçamento por e-mail',
    ],
    [
      WorkOrderStatus.APPROVED,
      'Orçamento da OS-0042/2026 aprovado',
      'O orçamento do seu veículo Fiat Uno - ABC1D23 foi aprovado.',
      'após a confirmação do pagamento',
    ],
    [
      WorkOrderStatus.IN_PROGRESS,
      'Serviço da OS-0042/2026 iniciado',
      'O serviço do seu veículo Fiat Uno - ABC1D23 foi iniciado.',
      'quando o serviço for concluído',
    ],
    [
      WorkOrderStatus.COMPLETED,
      'Serviço da OS-0042/2026 concluído',
      'O serviço do seu veículo Fiat Uno - ABC1D23 foi concluído.',
      'pronto para retirada',
    ],
    [
      WorkOrderStatus.DELIVERED,
      'Veículo da OS-0042/2026 entregue',
      'O seu veículo Fiat Uno - ABC1D23 foi entregue.',
      'entre em contato com a oficina',
    ],
    [
      WorkOrderStatus.CANCELLED,
      'OS-0042/2026 cancelada',
      'O orçamento do seu veículo Fiat Uno - ABC1D23 foi recusado',
      'combinar a retirada',
    ],
    [
      WorkOrderStatus.RECEIVED,
      'OS-0042/2026 aberta',
      'O seu veículo Fiat Uno - ABC1D23 foi recebido na oficina',
      'quando o diagnóstico começar',
    ],
  ])(
    'should describe the change to %s and the next step',
    (status, subject, sentence, nextStep) => {
      const email = renderWorkOrderStatusChangedEmail({ ...data, status });

      expect(email.subject).toBe(subject);
      expect(email.text).toContain(sentence);
      expect(email.text).toContain(nextStep);
      expect(email.html).toContain(nextStep);
    },
  );

  it('should render customer, vehicle and date in the html', () => {
    const { html } = renderWorkOrderStatusChangedEmail(data);

    expect(html).toContain('Olá, Maria Silva!');
    expect(html).toContain('Fiat Uno - ABC1D23');
    expect(html).toContain('ATUALIZADO EM 06/10/2026');
  });

  it('should escape user provided values in the html', () => {
    const { html } = renderWorkOrderStatusChangedEmail({
      ...data,
      customerName: '<i>Maria</i>',
      vehicle: '<b>Uno</b>',
    });

    expect(html).not.toContain('<b>Uno</b>');
    expect(html).not.toContain('<i>Maria</i>');
    expect(html).toContain('&lt;b&gt;Uno&lt;/b&gt;');
  });

  it('should render a plain text version', () => {
    const { text } = renderWorkOrderStatusChangedEmail(data);

    expect(text).toContain(
      'OS-0042/2026 - Serviço concluído - atualizado em 06/10/2026',
    );
    expect(text).not.toMatch(/<[a-z]/i);
  });
});
