/**
 * Gera em backend/emails-preview/ uma página HTML para cada e-mail enviado ao cliente,
 * com dados fictícios e os mesmos modelos usados no envio. Não envia e-mails.
 *
 * Uso: npm run emails:preview
 */
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';
import {
  EMAIL_LOGO_CONTENT_ID,
  RenderedEmail,
} from '@/infrastructure/services/email/templates/email-layout';
import { renderWorkOrderAwaitingApprovalEmail } from '@/infrastructure/services/email/templates/work-order-awaiting-approval.template';
import { renderWorkOrderStatusChangedEmail } from '@/infrastructure/services/email/templates/work-order-status-changed.template';
import { escapeHtml } from '@/shared/presentation/formatters';

const OUTPUT_DIR = join(__dirname, '..', 'emails-preview');

const SAMPLE = {
  customerName: 'Maria Silva',
  orderNumber: 'OS-0042/2026',
  vehicle: 'Fiat Uno - ABC1D23',
};
// Data fixa: gerar de novo só muda o resultado se o modelo mudar
const SAMPLE_DATE = new Date('2026-12-22T12:00:00-03:00');

function renderSample(status: WorkOrderStatus): RenderedEmail {
  if (status !== WorkOrderStatus.AWAITING_APPROVAL) {
    return renderWorkOrderStatusChangedEmail({
      ...SAMPLE,
      status,
      changedAt: SAMPLE_DATE,
    });
  }
  return renderWorkOrderAwaitingApprovalEmail({
    ...SAMPLE,
    items: [
      { description: 'Troca de óleo', quantity: 1, unitPrice: 150, subtotal: 150 },
      { description: 'Filtro de óleo', quantity: 2, unitPrice: 40, subtotal: 80 },
    ],
    total: 230,
    generatedAt: SAMPLE_DATE,
    approveUrl: 'https://example.com/approve',
    rejectUrl: 'https://example.com/reject',
  });
}

// O navegador não resolve cid:, o endereço do anexo inline usado nos e-mails.
function embedLogo({ html, attachments }: RenderedEmail): string {
  const logo = attachments.find((a) => a.contentId === EMAIL_LOGO_CONTENT_ID);
  return html.replace(
    `cid:${EMAIL_LOGO_CONTENT_ID}`,
    `data:${logo.contentType};base64,${logo.content.toString('base64')}`,
  );
}

rmSync(OUTPUT_DIR, { recursive: true, force: true });
mkdirSync(OUTPUT_DIR);

const links = Object.values(WorkOrderStatus).map((status, index) => {
  const email = renderSample(status);
  const file = `${index + 1}-${status}.html`;
  writeFileSync(join(OUTPUT_DIR, file), embedLogo(email));
  return `<li><a href="${file}">${status}</a>: ${escapeHtml(email.subject)}</li>`;
});

writeFileSync(
  join(OUTPUT_DIR, 'index.html'),
  `<!DOCTYPE html><html lang="pt-BR"><meta charset="UTF-8"><title>Prévia dos e-mails</title><h1>Prévia dos e-mails</h1><ol>${links.join('')}</ol></html>`,
);

console.log(`Prévia gerada: ${join(OUTPUT_DIR, 'index.html')}`);
