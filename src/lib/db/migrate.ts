import path from 'node:path';
import { migrate as migrateNeon } from 'drizzle-orm/neon-serverless/migrator';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import type { NeonDatabase } from 'drizzle-orm/neon-serverless';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { getDb, isLocalDb } from './index';

/** Applies the SQL migrations in /drizzle to whichever database is configured. Idempotent. */
export async function runMigrations(): Promise<void> {
  const migrationsFolder = path.join(process.cwd(), 'drizzle');
  const db = getDb();
  if (isLocalDb()) {
    await migratePglite(db as unknown as PgliteDatabase, { migrationsFolder });
  } else {
    await migrateNeon(db as unknown as NeonDatabase, { migrationsFolder });
  }
}
