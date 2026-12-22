import {
  EMAIL_COLORS,
  EMAIL_FONT,
  EMAIL_FOOTER_TEXT,
  EMAIL_TEXT_STYLE,
  RenderedEmail,
  renderEmailHeading,
  renderEmailLayout,
} from './email-layout';
import { NotifiableStatus } from '@/application/ports/work-order-notifier.port';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';
import { escapeHtml, formatDate } from '@/shared/presentation/formatters';

export interface WorkOrderStatusChangedEmailData {
  customerName: string;
  orderNumber: string;
  vehicle: string;
  status: NotifiableStatus;
  changedAt: Date;
}

interface StatusMessage {
  subject: (orderNumber: string) => string;
  title: string;
  // A frase é montada como "<beforeVehicle> <veículo> <afterVehicle>"
  beforeVehicle: string;
  afterVehicle: string;
  nextStep: string;
}

const STATUS_MESSAGES: Record<NotifiableStatus, StatusMessage> = {
  [WorkOrderStatus.RECEIVED]: {
    subject: (orderNumber) => `${orderNumber} aberta`,
    title: 'Veículo recebido',
    beforeVehicle: 'O seu veículo',
    afterVehicle: 'foi recebido na oficina e a ordem de serviço foi aberta.',
    nextStep: 'Avisaremos por e-mail quando o diagnóstico começar.',
  },
  [WorkOrderStatus.UNDER_DIAGNOSIS]: {
    subject: (orderNumber) => `Diagnóstico da ${orderNumber} iniciado`,
    title: 'Em diagnóstico',
    beforeVehicle: 'O seu veículo',
    afterVehicle: 'está em diagnóstico.',
    nextStep: 'Você receberá o orçamento por e-mail assim que ele estiver pronto.',
  },
  [WorkOrderStatus.APPROVED]: {
    subject: (orderNumber) => `Orçamento da ${orderNumber} aprovado`,
    title: 'Orçamento aprovado',
    beforeVehicle: 'O orçamento do seu veículo',
    afterVehicle: 'foi aprovado.',
    nextStep: 'O serviço começará após a confirmação do pagamento pela oficina.',
  },
  [WorkOrderStatus.IN_PROGRESS]: {
    subject: (orderNumber) => `Serviço da ${orderNumber} iniciado`,
    title: 'Em execução',
    beforeVehicle: 'O serviço do seu veículo',
    afterVehicle: 'foi iniciado.',
    nextStep: 'Avisaremos por e-mail quando o serviço for concluído.',
  },
  [WorkOrderStatus.COMPLETED]: {
    subject: (orderNumber) => `Serviço da ${orderNumber} concluído`,
    title: 'Serviço concluído',
    beforeVehicle: 'O serviço do seu veículo',
    afterVehicle: 'foi concluído.',
    nextStep: 'Seu veículo já está pronto para retirada na oficina.',
  },
  [WorkOrderStatus.DELIVERED]: {
    subject: (orderNumber) => `Veículo da ${orderNumber} entregue`,
    title: 'Veículo entregue',
    beforeVehicle: 'O seu veículo',
    afterVehicle: 'foi entregue. Obrigado pela confiança!',
    nextStep: 'Em caso de dúvida sobre o serviço, entre em contato com a oficina.',
  },
  [WorkOrderStatus.CANCELLED]: {
    subject: (orderNumber) => `${orderNumber} cancelada`,
    title: 'Ordem de serviço cancelada',
    beforeVehicle: 'O orçamento do seu veículo',
    afterVehicle: 'foi recusado e a ordem de serviço foi cancelada.',
    nextStep: 'Entre em contato com a oficina para combinar a retirada do veículo.',
  },
};

export function renderWorkOrderStatusChangedEmail(
  data: WorkOrderStatusChangedEmailData,
): RenderedEmail {
  const message = STATUS_MESSAGES[data.status];
  const subject = message.subject(data.orderNumber);

  return {
    subject,
    ...renderEmailLayout({
      title: subject,
      preheader: renderSentence(data, message),
      content: renderContent(data, message),
    }),
    text: renderText(data, message),
  };
}

function renderSentence(
  { vehicle }: WorkOrderStatusChangedEmailData,
  { beforeVehicle, afterVehicle }: StatusMessage,
): string {
  return `${beforeVehicle} ${vehicle} ${afterVehicle}`;
}

function renderContent(
  data: WorkOrderStatusChangedEmailData,
  message: StatusMessage,
): string {
  const colors = EMAIL_COLORS;

  return `${renderEmailHeading({
    highlight: data.orderNumber,
    title: message.title,
    caption: `ATUALIZADO EM ${formatDate(data.changedAt)}`,
  })}
            <p style="margin:24px 0 0 0;${EMAIL_TEXT_STYLE}">Olá, ${escapeHtml(data.customerName)}!</p>
            <p style="margin:8px 0 0 0;${EMAIL_TEXT_STYLE}">${message.beforeVehicle} <strong style="color:${colors.text};">${escapeHtml(data.vehicle)}</strong> ${message.afterVehicle}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${colors.surface}" style="margin-top:24px;background-color:${colors.surface};border-left:4px solid ${colors.primary};">
              <tr>
                <td style="padding:24px;">
                  <p style="margin:0 0 8px 0;font-family:${EMAIL_FONT};font-size:14px;font-weight:700;letter-spacing:1px;color:${colors.text};">PRÓXIMO PASSO</p>
                  <p style="margin:0;${EMAIL_TEXT_STYLE}">${message.nextStep}</p>
                </td>
              </tr>
            </table>`;
}

function renderText(
  data: WorkOrderStatusChangedEmailData,
  message: StatusMessage,
): string {
  return [
    `Olá, ${data.customerName}!`,
    renderSentence(data, message),
    `${data.orderNumber} - ${message.title} - atualizado em ${formatDate(data.changedAt)}`,
    message.nextStep,
    EMAIL_FOOTER_TEXT,
  ].join('\n\n');
}
