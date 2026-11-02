import fs from 'node:fs';
import path from 'node:path';
import { drizzle as drizzleNeon, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { neonConfig, Pool } from '@neondatabase/serverless';
import { PGlite } from '@electric-sql/pglite';
import ws from 'ws';
import * as schema from './schema';

export type Db = NeonDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

interface DbCache {
  db?: Db;
  pglite?: PGlite;
  pool?: Pool;
}
const globalCache = globalThis as unknown as { __onnhanhDb?: DbCache };
const cache: DbCache = (globalCache.__onnhanhDb ??= {});

/** True when no DATABASE_URL is configured → dev falls back to an in-process Postgres (PGlite). */
export function isLocalDb(): boolean {
  return !process.env.DATABASE_URL;
}

export function pgliteDir(): string {
  return process.env.PGLITE_DIR ?? path.join(process.cwd(), '.data', 'pglite');
}

/** Creates (once) and returns the Drizzle client. Lazy so `next build` never opens a connection. */
export function getDb(): Db {
  if (cache.db) return cache.db;
  if (isLocalDb()) {
    // PGLITE_DIR=memory:// gives a throw-away in-memory database (used by tests)
    if (!pgliteDir().startsWith('memory://')) {
      fs.mkdirSync(path.dirname(pgliteDir()), { recursive: true });
    }
    cache.pglite = new PGlite(pgliteDir());
    cache.db = drizzlePglite(cache.pglite, { schema }) as unknown as Db;
  } else {
    if (typeof WebSocket === 'undefined') {
      neonConfig.webSocketConstructor = ws;
    }
    cache.pool = new Pool({ connectionString: process.env.DATABASE_URL });
    cache.db = drizzleNeon(cache.pool, { schema });
  }
  return cache.db;
}

/** Lazy proxy so modules can `import { db }` without connecting at import time. */
export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

export { schema };
