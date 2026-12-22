import { randomUUID } from 'crypto';
import { TypeOrmVehicleRepository } from '@/infrastructure/database/typeorm/repositories/typeorm-vehicle.repository';
import { VehicleOrmEntity } from '@/infrastructure/database/typeorm/entities/vehicle.orm-entity';
import {
  IntegrationDatabase,
  openIntegrationDatabase,
  resetWorkshopData,
} from './support/integration-database';
import { buildWorkshop } from './support/workshop-scenario';

const databaseTests =
  process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true'
    ? describe
    : describe.skip;

databaseTests('PostgreSQL vehicle search', () => {
  let harness: IntegrationDatabase;
  let vehicles: TypeOrmVehicleRepository;

  beforeAll(async () => {
    harness = await openIntegrationDatabase();
    const { database } = harness;
    await resetWorkshopData(database);
    // O cenário já cria um Chevrolet Onix prata, placa ABC1D23
    const { clientUserId } = await buildWorkshop(database);
    for (const [plate, brand, model, color] of [
      ['HND1234', 'Honda', 'HR-V', 'Branco'],
      ['TCR5678', 'Volkswagen', 'T-Cross', 'Azul'],
      ['MBZ9012', 'Mercedes-Benz', 'Classe A', 'Preto'],
      ['PAL3456', 'Fiat', 'Palio Weekend', 'Vermelho'],
    ]) {
      await database.query(
        `INSERT INTO vehicles (id, license_plate, brand, model, year, color, user_id)
        VALUES ($1, $2, $3, $4, 2020, $5, $6)`,
        [randomUUID(), plate, brand, model, color, clientUserId],
      );
    }
    vehicles = new TypeOrmVehicleRepository(
      database.getRepository(VehicleOrmEntity),
    );
  }, 60000);

  afterAll(async () => {
    await harness?.close();
  }, 30000);

  it.each([
    ['ABC1D23', 'ABC1D23'],
    ['ABC-1D23', 'ABC1D23'],
    ['abc-1d23', 'ABC1D23'],
    ['HR-V', 'HND1234'],
    ['hr-v', 'HND1234'],
    ['T-Cross', 'TCR5678'],
    ['Mercedes-Benz', 'MBZ9012'],
    ['weekend palio', 'PAL3456'],
    ['prata', 'ABC1D23'],
  ])('a busca por "%s" encontra só o veículo %s', async (search, plate) => {
    const result = await vehicles.findAll({ page: 1, limit: 10, search });
    expect(result.data.map((vehicle) => vehicle.license_plate)).toEqual([
      plate,
    ]);
    expect(result.meta.totalItems).toBe(1);
  });

  it('não encontra termo inexistente', async () => {
    const result = await vehicles.findAll({
      page: 1,
      limit: 10,
      search: 'XYZ-9999',
    });
    expect(result.data).toEqual([]);
  });

  it('busca em branco lista todos os veículos', async () => {
    const result = await vehicles.findAll({ page: 1, limit: 10, search: '  ' });
    expect(result.meta.totalItems).toBe(5);
  });
});
