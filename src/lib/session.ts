import { cache } from 'react';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getAuth } from '@/lib/auth';

export const getSession = cache(async () => {
  return getAuth().api.getSession({ headers: await headers() });
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;
export type SessionUser = SessionData['user'];

export function isBanned(user: {
  banned?: boolean | null;
  banExpires?: Date | string | null;
}): boolean {
  if (!user.banned) return false;
  if (!user.banExpires) return true;
  return new Date(user.banExpires).getTime() > Date.now();
}

export function isAdminUser(user: { role?: string | null }): boolean {
  return (user.role ?? '')
    .split(',')
    .map((r) => r.trim())
    .includes('admin');
}

/** Only allow same-site relative redirect targets. */
export function safeNext(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback;
  }
  return next;
}

/** Redirects to /login when there is no valid session or the account is banned. */
export async function requireUser(next = '/dashboard'): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(safeNext(next))}`);
  if (isBanned(session.user)) redirect('/login?error=banned');
  return session.user;
}

/** Admin guard: anyone else gets a 404 so the admin area does not reveal itself. */
export async function requireAdmin(): Promise<SessionUser> {
  const session = await getSession();
  if (!session || isBanned(session.user) || !isAdminUser(session.user)) notFound();
  return session.user;
}
