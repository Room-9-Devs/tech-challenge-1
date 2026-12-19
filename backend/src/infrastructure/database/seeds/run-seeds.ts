import { AppDataSource } from '../typeorm/data-source';
import { seedClients } from './client.seed';
import { seedEmployees } from './employee.seed';
import { seedRoles } from './role.seed';
import { seedUsers } from './user.seed';

// Identificador do lock consultivo do PostgreSQL: impede duas execuções do seed ao mesmo tempo
// (ex.: dois Jobs no Kubernetes). A segunda execução espera a primeira terminar.
const SEED_ADVISORY_LOCK_ID = 726_100_001;

async function run(): Promise<void> {
  await AppDataSource.initialize();

  // O lock é da conexão: mantém uma conexão dedicada aberta enquanto o seed roda
  const lockRunner = AppDataSource.createQueryRunner();
  await lockRunner.connect();

  try {
    await lockRunner.query('SELECT pg_advisory_lock($1)', [
      SEED_ADVISORY_LOCK_ID,
    ]);
    await seedRoles(AppDataSource);
    await seedClients(AppDataSource);
    await seedEmployees(AppDataSource);
    await seedUsers(AppDataSource);
  } finally {
    await lockRunner.query('SELECT pg_advisory_unlock($1)', [
      SEED_ADVISORY_LOCK_ID,
    ]);
    await lockRunner.release();
    await AppDataSource.destroy();
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});