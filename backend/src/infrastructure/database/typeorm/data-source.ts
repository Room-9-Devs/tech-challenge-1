import { DataSource } from 'typeorm';
import { loadEnvironment } from '../../../config/environment';
import { ClientOrmEntity } from './entities/client.orm-entity';
import { EmployeeOrmEntity } from './entities/employee.orm-entity';
import { RefreshTokenOrmEntity } from './entities/refresh-token.orm-entity';
import { RoleOrmEntity } from './entities/role.orm-entity';
import { UserOrmEntity } from './entities/user.orm-entity';
import { VehicleOrmEntity } from './entities/vehicle.orm-entity';
import { RepairOrmEntity } from './entities/repair.orm-entity';
import { ProductOrmEntity } from './entities/product.orm-entity';
import { StockOrmEntity } from './entities/stock.orm-entity';
import { EventTypeOrmEntity } from './entities/event-type.orm-entity';
import { EventOrmEntity } from './entities/event.orm-entity';
import { StockMovementOrmEntity } from './entities/stock-movement.orm-entity';
import { WorkOrderOrmEntity } from './entities/work-order.orm-entity';
import { WorkOrderItemOrmEntity } from './entities/work-order-item.orm-entity';
import { WorkOrderApprovalTokenOrmEntity } from './entities/work-order-approval-token.orm-entity';

loadEnvironment();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'postgres',
  database: process.env.DATABASE_NAME || 'app',
  entities: [
    UserOrmEntity,
    RoleOrmEntity,
    ClientOrmEntity,
    EmployeeOrmEntity,
    RefreshTokenOrmEntity,
    VehicleOrmEntity,
    RepairOrmEntity,
    ProductOrmEntity,
    StockOrmEntity,
    EventTypeOrmEntity,
    EventOrmEntity,
    StockMovementOrmEntity,
    WorkOrderOrmEntity,
    WorkOrderItemOrmEntity,
    WorkOrderApprovalTokenOrmEntity,
  ],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  migrationsRun: false,
  synchronize: false,
  ssl:
    process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});
