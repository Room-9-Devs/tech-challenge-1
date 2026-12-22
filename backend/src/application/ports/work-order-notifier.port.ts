import { WorkOrder } from '@/domain/entities/work-order.entity';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';

export const WORK_ORDER_NOTIFIER = Symbol('WORK_ORDER_NOTIFIER');

// awaiting_approval tem um e-mail próprio, o do orçamento.
export type NotifiableStatus = Exclude<
  WorkOrderStatus,
  WorkOrderStatus.AWAITING_APPROVAL
>;

// Envio best-effort: falhas são registradas em log e nunca interrompem o fluxo de quem chama.
export interface WorkOrderNotifier {
  // Sem token, o e-mail sai sem os links de aprovação e orienta o cliente a usar o sistema.
  notifyAwaitingApproval(
    order: WorkOrder,
    approvalToken?: string,
  ): Promise<void>;
  // Inclui received, o status com que a OS é aberta.
  notifyStatusChanged(order: WorkOrder, status: NotifiableStatus): Promise<void>;
}
