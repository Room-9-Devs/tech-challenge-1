import { WorkOrderQuery } from '@/domain/repositories/work-order.repository';
import { WorkOrderActorDto } from '../work-order-actor.dto';
export interface ListWorkOrdersInputDto {
  query: Omit<WorkOrderQuery, 'clientId' | 'excludedStatuses'>;
  includeClosed?: boolean;
  actor: WorkOrderActorDto;
}
