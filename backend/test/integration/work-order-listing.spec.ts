import { DataSource } from 'typeorm';
import { WorkOrderStatus } from '@/domain/entities/work-order-status.enum';
import { ListWorkOrdersInputDto } from '@/application/use-cases/work-orders/list-work-orders/list-work-orders-input.dto';
import {
  IntegrationDatabase,
  openIntegrationDatabase,
  resetWorkshopData,
} from './support/integration-database';
import { Workshop, buildWorkshop } from './support/workshop-scenario';

const databaseTests =
  process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true'
    ? describe
    : describe.skip;

databaseTests('PostgreSQL work order listing', () => {
  let harness: IntegrationDatabase;
  let database: DataSource;
  let workshop: Workshop;
  let labels: Map<string, string>;

  beforeAll(async () => {
    harness = await openIntegrationDatabase();
    database = harness.database;
  }, 30000);

  beforeEach(async () => {
    await resetWorkshopData(database);
    workshop = await buildWorkshop(database);
    labels = new Map();

    // Criadas fora da ordem esperada, com duas OS por status aberto
    await seedOrder('received-new', WorkOrderStatus.RECEIVED, 20);
    await seedOrder('received-old', WorkOrderStatus.RECEIVED, 1);
    await seedOrder('diagnosis-new', WorkOrderStatus.UNDER_DIAGNOSIS, 12);
    await seedOrder('diagnosis-old', WorkOrderStatus.UNDER_DIAGNOSIS, 3);
    await seedOrder('awaiting-new', WorkOrderStatus.AWAITING_APPROVAL, 9);
    await seedOrder('awaiting-old', WorkOrderStatus.AWAITING_APPROVAL, 5);
    await seedOrder('approved-new', WorkOrderStatus.APPROVED, 15);
    await seedOrder('approved-old', WorkOrderStatus.APPROVED, 4);
    await seedOrder('progress-new', WorkOrderStatus.IN_PROGRESS, 18);
    await seedOrder('progress-old', WorkOrderStatus.IN_PROGRESS, 10);
    await seedOrder('completed', WorkOrderStatus.COMPLETED, 2);
    await seedOrder('delivered', WorkOrderStatus.DELIVERED, 2);
    await seedOrder('cancelled', WorkOrderStatus.CANCELLED, 2);
  }, 30000);

  afterAll(async () => {
    await harness?.close();
  }, 30000);

  // Dois itens por OS: o JOIN com os itens não pode distorcer a paginação
  async function seedOrder(label: string, status: WorkOrderStatus, day: number) {
    const { id } = await workshop.createWorkOrder.execute({
      vehicleId: workshop.vehicleId,
      actor: workshop.staff,
    });
    await workshop.addItem.execute({
      id,
      serviceId: workshop.repairId,
      quantity: 1,
      actor: workshop.staff,
    });
    await workshop.addItem.execute({
      id,
      productId: workshop.productId,
      quantity: 1,
      actor: workshop.staff,
    });
    await database.query(
      `UPDATE work_orders SET status = $2, created_at = $3 WHERE id = $1`,
      [id, status, new Date(Date.UTC(2026, 11, day, 12))],
    );
    labels.set(id, label);
  }

  async function list(
    query: Partial<ListWorkOrdersInputDto['query']> = {},
    includeClosed?: boolean,
  ) {
    const result = await workshop.listWorkOrders.execute({
      query: { page: 1, limit: 100, ...query },
      includeClosed,
      actor: workshop.staff,
    });
    return {
      labels: result.data.map((order) => labels.get(order.id)),
      items: result.data.map((order) => order.items.length),
      meta: result.meta,
    };
  }

  const OPEN_IN_ORDER = [
    'progress-old',
    'progress-new',
    'approved-old',
    'approved-new',
    'awaiting-old',
    'awaiting-new',
    'diagnosis-old',
    'diagnosis-new',
    'received-old',
    'received-new',
  ];

  it('ordena por status e, em cada status, da mais antiga para a mais recente', async () => {
    const result = await list();
    expect(result.labels).toEqual(OPEN_IN_ORDER);
    expect(result.meta.totalItems).toBe(10);
  });

  it('mantém a ordem e os itens entre as páginas', async () => {
    const pages = await Promise.all(
      [1, 2, 3, 4].map((page) => list({ page, limit: 3 })),
    );
    expect(pages.map((page) => page.labels.length)).toEqual([3, 3, 3, 1]);
    expect(pages.flatMap((page) => page.labels)).toEqual(OPEN_IN_ORDER);
    expect(pages.flatMap((page) => page.items)).toEqual(Array(10).fill(2));
    expect(pages[0].meta).toMatchObject({ totalItems: 10, totalPages: 4 });
  });

  it('desempata pelo número da OS quando a data é a mesma', async () => {
    await database.query(
      `UPDATE work_orders SET created_at = '2026-12-01T12:00:00Z' WHERE status = 'received'`,
    );
    const result = await list({ filters: { status: 'received' } });
    expect(result.labels).toEqual(['received-new', 'received-old']);
  });

  it('includeClosed traz as encerradas ao final', async () => {
    const result = await list({}, true);
    expect(result.labels).toEqual([
      ...OPEN_IN_ORDER,
      'completed',
      'delivered',
      'cancelled',
    ]);
  });

  it.each(['completed', 'delivered', 'cancelled'])(
    'o filtro status=%s mostra as OS encerradas',
    async (status) => {
      const result = await list({ filters: { status } });
      expect(result.labels).toEqual([status]);
    },
  );

  it('sort substitui a ordem padrão, mas não revela as encerradas', async () => {
    const result = await list({ sort: [{ field: 'createdAt', order: 'asc' }] });
    expect(result.labels.slice(0, 3)).toEqual([
      'received-old',
      'diagnosis-old',
      'approved-old',
    ]);
    expect(result.meta.totalItems).toBe(10);
  });

  it.each(['ABC1D23', 'ABC-1D23', 'abc-1d23'])(
    'encontra as OS pela placa %s',
    async (search) => {
      expect((await list({ search })).labels).toEqual(OPEN_IN_ORDER);
    },
  );

  it('encontra a OS pelo número, que mantém o hífen', async () => {
    const search = `OS-0002/${new Date().getFullYear()}`;
    expect((await list({ search })).labels).toEqual(['received-old']);
  });

  it('não encontra OS por uma placa inexistente', async () => {
    expect((await list({ search: 'XYZ-9999' })).labels).toEqual([]);
  });

  it('a busca por placa respeita a ocultação e o includeClosed', async () => {
    const search = 'ABC1D23';
    expect((await list({ search })).labels).toEqual(OPEN_IN_ORDER);
    expect((await list({ search }, true)).meta.totalItems).toBe(13);
  });
});
