import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '@/shared/pagination/pagination-query.dto';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';

export class ListWorkOrdersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Filtra as OS por status. Aceita também os status encerrados, ocultos por padrão.',
    enum: WorkOrderStatus,
    example: WorkOrderStatus.IN_PROGRESS,
  })
  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @ApiPropertyOptional({
    description:
      'Inclui as OS encerradas (completed, delivered e cancelled), ocultas por padrão.',
    type: Boolean,
    default: false,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'includeClosed deve ser true ou false' })
  includeClosed?: boolean;
}
