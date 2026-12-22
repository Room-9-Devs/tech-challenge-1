export enum WorkOrderStatus {
  RECEIVED = 'received',
  UNDER_DIAGNOSIS = 'under_diagnosis',
  AWAITING_APPROVAL = 'awaiting_approval',
  APPROVED = 'approved',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

// Ordem de atendimento na listagem: o que está mais perto de ser concluído vem primeiro.
export const WORK_ORDER_STATUS_PRIORITY: readonly WorkOrderStatus[] = [
  WorkOrderStatus.IN_PROGRESS,
  WorkOrderStatus.APPROVED,
  WorkOrderStatus.AWAITING_APPROVAL,
  WorkOrderStatus.UNDER_DIAGNOSIS,
  WorkOrderStatus.RECEIVED,
  WorkOrderStatus.COMPLETED,
  WorkOrderStatus.DELIVERED,
  WorkOrderStatus.CANCELLED,
];

// OS sem mais trabalho a fazer: ficam fora da listagem padrão, mas continuam no banco.
export const CLOSED_WORK_ORDER_STATUSES: readonly WorkOrderStatus[] = [
  WorkOrderStatus.COMPLETED,
  WorkOrderStatus.DELIVERED,
  WorkOrderStatus.CANCELLED,
];
