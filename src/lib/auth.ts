import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { admin } from 'better-auth/plugins';
import { db, schema } from '@/lib/db';
import { getSetting } from '@/lib/settings';

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isGoogleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function createAuth() {
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
    socialProviders: isGoogleConfigured()
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          },
        }
      : {},
    // Better Auth enables its built-in rate limiter in production; tighten the credential endpoints.
    rateLimit: {
      // default: on in production only. AUTH_RATE_LIMIT=off disables it (used by e2e tests).
      enabled: process.env.AUTH_RATE_LIMIT === 'off' ? false : undefined,
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 5 },
      },
    },
    plugins: [admin(), nextCookies()],
    hooks: {
      // The admin can close public registration (app_settings.registration_open = false).
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-up/email') return;
        const email = String((ctx.body as { email?: unknown } | undefined)?.email ?? '')
          .trim()
          .toLowerCase();
        if (adminEmails().includes(email)) return;
        const open = await getSetting('registration_open');
        if (!open) {
          throw new APIError('FORBIDDEN', { message: 'REGISTRATION_CLOSED' });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const isAdmin = adminEmails().includes(user.email.toLowerCase());
            return { data: { ...user, role: isAdmin ? 'admin' : 'user' } };
          },
        },
      },
    },
  });
}

type AuthInstance = ReturnType<typeof createAuth>;
const globalAuth = globalThis as unknown as { __onnhanhAuth?: AuthInstance };

/** Lazy singleton: the Better Auth instance is built on first use (never during `next build`). */
export function getAuth(): AuthInstance {
  return (globalAuth.__onnhanhAuth ??= createAuth());
}
