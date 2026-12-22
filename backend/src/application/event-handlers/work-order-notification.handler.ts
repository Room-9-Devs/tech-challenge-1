import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import {
  WORK_ORDER_NOTIFIER,
  WorkOrderNotifier,
} from '@/application/ports/work-order-notifier.port';
import { IssueWorkOrderApprovalTokenUseCase } from '@/application/use-cases/work-order-approvals/issue-work-order-approval-token/issue-work-order-approval-token.use-case';
import { WorkOrder } from '@/domain/entities/work-order.entity';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';
import {
  WorkOrderCreatedEvent,
  WorkOrderStatusChangedEvent,
} from '@/domain/events/work-order.events';
import {
  WORK_ORDER_REPOSITORY,
  WorkOrderRepository,
} from '@/domain/repositories/work-order.repository';
import {
  DOMAIN_EVENT_SUBSCRIBER,
  DomainEventSubscriber,
} from '@/application/ports/domain-event-subscriber.port';

// Política "Notificar Cliente": reage à abertura e à mudança de status da OS sem que o caso de uso conheça os e-mails.
@Injectable()
export class WorkOrderNotificationHandler implements OnApplicationBootstrap {
  private readonly logger = new Logger(WorkOrderNotificationHandler.name);

  constructor(
    @Inject(WORK_ORDER_REPOSITORY) private readonly orders: WorkOrderRepository,
    @Inject(WORK_ORDER_NOTIFIER) private readonly notifier: WorkOrderNotifier,
    @Inject(DOMAIN_EVENT_SUBSCRIBER) private readonly domainEventSubscriber: DomainEventSubscriber,
    private readonly issueWorkOrderApprovalToken: IssueWorkOrderApprovalTokenUseCase,
  ) {}

  onApplicationBootstrap(): void {
    this.domainEventSubscriber.on(
      'work_order.created',
      (event: WorkOrderCreatedEvent) =>
        this.handle(event.entityId, WorkOrderStatus.RECEIVED),
    );
    this.domainEventSubscriber.on(
      'work_order.status_changed',
      (event: WorkOrderStatusChangedEvent) =>
        this.handle(event.entityId, event.metadata.to),
    );
  }

  // O publisher aguarda os handlers: um erro aqui viraria 500 com o status já gravado.
  private async handle(
    workOrderId: string,
    status: WorkOrderStatus,
  ): Promise<void> {
    try {
      const order = await this.orders.findById(workOrderId);
      if (!order) {
        this.logger.warn(
          `OS ${workOrderId} não encontrada. Notificação não enviada.`,
        );
        return;
      }

      await this.notify(order, status);
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      this.logger.error(
        `Falha ao notificar o status ${status} da OS ${workOrderId}: ${failure.message}`,
        failure.stack,
      );
    }
  }

  // Usa o status do evento, não o da OS recarregada, que pode já ter mudado de novo.
  private async notify(
    order: WorkOrder,
    status: WorkOrderStatus,
  ): Promise<void> {
    if (status !== WorkOrderStatus.AWAITING_APPROVAL) {
      return this.notifier.notifyStatusChanged(order, status);
    }
    return this.notifier.notifyAwaitingApproval(
      order,
      await this.issueApprovalToken(order),
    );
  }

  // Sem token o e-mail ainda sai, só que sem os links: o cliente pode decidir pelo sistema.
  private async issueApprovalToken(
    order: WorkOrder,
  ): Promise<string | undefined> {
    try {
      return await this.issueWorkOrderApprovalToken.execute(order);
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      this.logger.error(
        `Falha ao gerar o link de aprovação da ${order.number}: ${failure.message}`,
        failure.stack,
      );
      return undefined;
    }
  }
}
