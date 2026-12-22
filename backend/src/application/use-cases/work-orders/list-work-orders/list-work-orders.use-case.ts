import { Inject, Injectable } from '@nestjs/common';
import { CLOSED_WORK_ORDER_STATUSES } from '@/domain/entities/work-order-status.enum';
import {
  WorkOrderQuery,
  WorkOrderRepository,
  WORK_ORDER_REPOSITORY,
} from '@/domain/repositories/work-order.repository';
import { ListWorkOrdersInputDto } from './list-work-orders-input.dto';
import { ListWorkOrdersOutputDto } from './list-work-orders-output.dto';

@Injectable()
export class ListWorkOrdersUseCase {
  constructor(
    @Inject(WORK_ORDER_REPOSITORY) private readonly orders: WorkOrderRepository,
  ) {}
  async execute(
    input: ListWorkOrdersInputDto,
  ): Promise<ListWorkOrdersOutputDto> {
    const query: WorkOrderQuery = { ...input.query };
    if (input.actor.entityType === 'client') query.clientId = input.actor.id;
    // Quem filtra por um status quer vê-lo, mesmo que seja de uma OS encerrada.
    if (!input.includeClosed && !query.filters?.status) {
      query.excludedStatuses = CLOSED_WORK_ORDER_STATUSES;
    }
    return this.orders.findAll(query);
  }
}
