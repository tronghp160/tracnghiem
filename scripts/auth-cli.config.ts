// Config used ONLY by the Better Auth CLI to generate the Drizzle auth schema:
//   pnpm dlx auth@latest generate --config scripts/auth-cli.config.ts --output src/lib/db/auth-schema.ts
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';

export const auth = betterAuth({
  database: drizzleAdapter({} as never, { provider: 'pg' }),
  emailAndPassword: { enabled: true },
  plugins: [admin()],
});
