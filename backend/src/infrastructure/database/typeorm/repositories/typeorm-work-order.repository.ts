import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkOrder } from '@/domain/entities/work-order.entity';
import { WORK_ORDER_STATUS_PRIORITY } from '@/domain/entities/work-order-status.enum';
import {
  WorkOrderQuery,
  WorkOrderRepository,
} from '@/domain/repositories/work-order.repository';
import { applyPagination } from '@/shared/pagination/typeorm-pagination.helper';
import { PaginatedOutput } from '@/shared/pagination/pagination.types';
import { WorkOrderOrmEntity } from '../entities/work-order.orm-entity';
import { WorkOrderItemOrmEntity } from '../entities/work-order-item.orm-entity';
import { WorkOrderMapper } from '../mappers/work-order.mapper';

// O TypeORM só aceita uma expressão no ORDER BY paginado com JOIN se ela for selecionada com alias.
const STATUS_PRIORITY_ALIAS = 'status_priority';
const STATUS_PRIORITY_SQL = `CASE workOrder.status ${WORK_ORDER_STATUS_PRIORITY.map(
  (status, position) => `WHEN '${status}' THEN ${position}`,
).join(' ')} END`;

@Injectable()
export class TypeOrmWorkOrderRepository implements WorkOrderRepository {
  constructor(
    @InjectRepository(WorkOrderOrmEntity)
    private readonly repository: Repository<WorkOrderOrmEntity>,
    @InjectRepository(WorkOrderItemOrmEntity)
    private readonly itemRepository: Repository<WorkOrderItemOrmEntity>,
  ) {}

  async save(workOrder: WorkOrder): Promise<WorkOrder> {
    const saved = await this.repository.save(
      WorkOrderMapper.toPersistence(workOrder),
    );
    const withItems = await this.repository.findOne({
      where: { id: saved.id },
      relations: { items: true },
    });
    return WorkOrderMapper.toDomain(withItems ?? saved);
  }

  async findById(id: string): Promise<WorkOrder | null> {
    const inTransaction = this.repository.queryRunner?.isTransactionActive;
    const ormEntity = inTransaction
      ? await this.repository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        })
      : await this.repository.findOne({
          where: { id },
          relations: { items: true },
        });
    if (ormEntity && inTransaction) {
      ormEntity.items = await this.itemRepository.find({
        where: { workOrderId: id },
      });
    }
    return ormEntity ? WorkOrderMapper.toDomain(ormEntity) : null;
  }

  async findAll(query: WorkOrderQuery): Promise<PaginatedOutput<WorkOrder>> {
    const { filters, clientId, excludedStatuses, search, ...pagination } =
      query;
    const queryBuilder = this.repository
      .createQueryBuilder('workOrder')
      .leftJoin('workOrder.vehicle', 'vehicle');

    if (clientId) {
      queryBuilder.andWhere('workOrder.clientId = :clientId', { clientId });
    }

    if (excludedStatuses?.length) {
      queryBuilder.andWhere('workOrder.status NOT IN (:...excludedStatuses)', {
        excludedStatuses,
      });
    }

    for (const [key, value] of Object.entries(filters ?? {})) {
      if (key === 'status' || key === 'vehicleId') {
        queryBuilder.andWhere(`workOrder.${key} = :filter_${key}`, {
          [`filter_${key}`]: value,
        });
      }
    }

    const term = search?.trim();
    if (term) {
      // A placa é salva sem hífen (ABC-1234 → ABC1234); o número da OS mantém o dele.
      queryBuilder.andWhere(
        '(workOrder.number ILIKE :number OR vehicle.licensePlate ILIKE :plate)',
        { number: `%${term}%`, plate: `%${term.replace(/-/g, '')}%` },
      );
    }

    applyPagination(queryBuilder, pagination, {
      alias: 'workOrder',
      searchColumns: [],
      allowedSortColumns: [
        'number',
        'status',
        'totalPrice',
        'createdAt',
        'updatedAt',
      ],
    });

    if (!pagination.sort?.length) {
      queryBuilder
        .addSelect(STATUS_PRIORITY_SQL, STATUS_PRIORITY_ALIAS)
        .orderBy(STATUS_PRIORITY_ALIAS, 'ASC')
        .addOrderBy('workOrder.createdAt', 'ASC')
        .addOrderBy('workOrder.number', 'ASC');
    }

    const [entities, totalItems] = await queryBuilder
      .leftJoinAndSelect('workOrder.items', 'items')
      .getManyAndCount();

    return {
      data: entities.map((entity) => WorkOrderMapper.toDomain(entity)),
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / pagination.limit) || 1,
      },
    };
  }

  async deleteItem(workOrderId: string, itemId: string): Promise<void> {
    await this.itemRepository.delete({ id: itemId, workOrderId });
  }
}
