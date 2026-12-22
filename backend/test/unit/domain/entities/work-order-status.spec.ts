import {
  WORK_ORDER_STATUS_PRIORITY,
  WorkOrderStatus,
} from '@/domain/entities/work-order-status.enum';

describe('WORK_ORDER_STATUS_PRIORITY', () => {
  it('ranks every status exactly once', () => {
    expect([...WORK_ORDER_STATUS_PRIORITY].sort()).toEqual(
      Object.values(WorkOrderStatus).sort(),
    );
  });

  it('puts work in progress first and closed orders last', () => {
    expect(WORK_ORDER_STATUS_PRIORITY).toEqual([
      'in_progress',
      'approved',
      'awaiting_approval',
      'under_diagnosis',
      'received',
      'completed',
      'delivered',
      'cancelled',
    ]);
  });
});
