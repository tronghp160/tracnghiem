import './_env';
import { runMigrations } from '../src/lib/db/migrate';
import { isLocalDb } from '../src/lib/db';

async function main() {
  console.log(`Running migrations on ${isLocalDb() ? 'local PGlite' : 'DATABASE_URL'}…`);
  await runMigrations();
  console.log('Migrations applied.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
