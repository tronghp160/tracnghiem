export async function register() {
  // Local dev without DATABASE_URL uses PGlite: apply migrations automatically on boot.
  if (
    process.env.NEXT_RUNTIME === 'nodejs' &&
    !process.env.DATABASE_URL &&
    process.env.NEXT_PHASE !== 'phase-production-build'
  ) {
    const { runMigrations } = await import('@/lib/db/migrate');
    await runMigrations();
  }
}
