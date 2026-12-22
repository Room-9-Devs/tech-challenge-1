import { Logger } from '@nestjs/common';
import { WorkOrderNotificationHandler } from '@/application/event-handlers/work-order-notification.handler';
import { WorkOrder } from '@/domain/entities/work-order.entity';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';
import {
  WorkOrderCreatedEvent,
  WorkOrderStatusChangedEvent,
} from '@/domain/events/work-order.events';
import { DomainEventEmitter } from '@/infrastructure/services/events/domain-event-emitter.service';

describe('WorkOrderNotificationHandler', () => {
  let emitter: DomainEventEmitter;
  let orders: any;
  let notifier: any;
  let issueApprovalToken: any;
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  const order = WorkOrder.reconstitute({
    id: 'order-id',
    number: 'OS-0042/2026',
    status: WorkOrderStatus.AWAITING_APPROVAL,
    vehicleId: 'vehicle-id',
    clientId: 'client-id',
    createdBy: 'staff-id',
  });

  const statusChanged = (from: WorkOrderStatus, to: WorkOrderStatus) =>
    new WorkOrderStatusChangedEvent('order-id', 'staff', 'motivo', {
      from,
      to,
      reason: 'motivo',
    });

  beforeEach(() => {
    emitter = new DomainEventEmitter();
    orders = { findById: jest.fn().mockResolvedValue(order) };
    notifier = {
      notifyAwaitingApproval: jest.fn().mockResolvedValue(undefined),
      notifyStatusChanged: jest.fn().mockResolvedValue(undefined),
    };
    issueApprovalToken = {
      execute: jest.fn().mockResolvedValue('approval-token'),
    };
    new WorkOrderNotificationHandler(
      orders,
      notifier,
      emitter,
      issueApprovalToken,
    ).onApplicationBootstrap();
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should send the quote when the order is awaiting approval', async () => {
    await emitter.emit(
      statusChanged(
        WorkOrderStatus.UNDER_DIAGNOSIS,
        WorkOrderStatus.AWAITING_APPROVAL,
      ),
    );

    expect(orders.findById).toHaveBeenCalledWith('order-id');
    expect(issueApprovalToken.execute).toHaveBeenCalledWith(order);
    expect(notifier.notifyAwaitingApproval).toHaveBeenCalledWith(
      order,
      'approval-token',
    );
    expect(notifier.notifyStatusChanged).not.toHaveBeenCalled();
  });

  it('should still send the quote without links when the approval token cannot be issued', async () => {
    issueApprovalToken.execute.mockRejectedValue(new Error('Database offline'));

    await emitter.emit(
      statusChanged(
        WorkOrderStatus.UNDER_DIAGNOSIS,
        WorkOrderStatus.AWAITING_APPROVAL,
      ),
    );

    expect(notifier.notifyAwaitingApproval).toHaveBeenCalledWith(
      order,
      undefined,
    );
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('link de aprovação'),
      expect.any(String),
    );
  });

  const created = () =>
    new WorkOrderCreatedEvent('order-id', 'staff', 'Ordem de serviço criada', {
      number: 'OS-0042/2026',
    });

  it('should notify the client when the order is opened', async () => {
    await emitter.emit(created());

    expect(orders.findById).toHaveBeenCalledWith('order-id');
    expect(notifier.notifyStatusChanged).toHaveBeenCalledTimes(1);
    expect(notifier.notifyStatusChanged).toHaveBeenCalledWith(
      order,
      WorkOrderStatus.RECEIVED,
    );
    expect(notifier.notifyAwaitingApproval).not.toHaveBeenCalled();
  });

  it('should not fail the opening when the notification fails', async () => {
    notifier.notifyStatusChanged.mockRejectedValue(new Error('Resend offline'));

    await expect(emitter.emit(created())).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Resend offline'),
      expect.any(String),
    );
  });

  it.each([
    [WorkOrderStatus.RECEIVED, WorkOrderStatus.UNDER_DIAGNOSIS],
    [WorkOrderStatus.AWAITING_APPROVAL, WorkOrderStatus.APPROVED],
    [WorkOrderStatus.AWAITING_APPROVAL, WorkOrderStatus.CANCELLED],
    [WorkOrderStatus.APPROVED, WorkOrderStatus.IN_PROGRESS],
    [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.COMPLETED],
    [WorkOrderStatus.COMPLETED, WorkOrderStatus.DELIVERED],
  ])(
    'should notify the change from %s to %s',
    async (from: WorkOrderStatus, to: WorkOrderStatus) => {
      await emitter.emit(statusChanged(from, to));

      expect(notifier.notifyStatusChanged).toHaveBeenCalledTimes(1);
      expect(notifier.notifyStatusChanged).toHaveBeenCalledWith(order, to);
      expect(notifier.notifyAwaitingApproval).not.toHaveBeenCalled();
      expect(issueApprovalToken.execute).not.toHaveBeenCalled();
    },
  );

  it('should skip and warn when the order is not found', async () => {
    orders.findById.mockResolvedValue(null);

    await emitter.emit(
      statusChanged(WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.COMPLETED),
    );

    expect(notifier.notifyStatusChanged).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('order-id'));
  });

  it('should log and not reject the publication when loading the order fails', async () => {
    orders.findById.mockRejectedValue(new Error('Database offline'));

    await expect(
      emitter.emit(
        statusChanged(WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.COMPLETED),
      ),
    ).resolves.toBeUndefined();
    expect(notifier.notifyStatusChanged).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Database offline'),
      expect.any(String),
    );
  });
});
