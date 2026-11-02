// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

const sessionMock = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('@/lib/session', () => ({
  getSession: sessionMock.getSession,
  isAdminUser: (u: { role?: string | null }) => u.role === 'admin',
  isBanned: () => false,
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { user } from '@/lib/db/schema';
import { createDraft } from '@/lib/services/deck-service';
import { draftInput, makeUser, setupTestDb } from '@/lib/services/test-utils';
import {
  adminBanUser,
  adminDeleteDeck,
  adminDeleteUser,
  adminFixAnswer,
  adminResetPassword,
  adminResolveReport,
  adminSetRole,
  adminUnbanUser,
  adminUpdateSettings,
} from './admin';

beforeAll(async () => {
  await setupTestDb();
});

const asSession = (id: string, role: string) =>
  sessionMock.getSession.mockResolvedValue({ user: { id, role, name: 'x', email: 'x@x.test', banned: false } });

const uuid = '00000000-0000-4000-8000-000000000000';
const settings = { registration_open: true, max_decks_per_user: 30, max_questions_per_deck: 3000, max_file_mb: 15 };

/** Every admin action, called with throw-away arguments. */
const calls: [string, () => Promise<{ ok: boolean; error?: string }>][] = [
  ['adminSetRole', () => adminSetRole('someone', 'admin')],
  ['adminBanUser', () => adminBanUser('someone', 'spam')],
  ['adminUnbanUser', () => adminUnbanUser('someone')],
  ['adminResetPassword', () => adminResetPassword('someone')],
  ['adminDeleteUser', () => adminDeleteUser('someone', 'a@b.c')],
  ['adminDeleteDeck', () => adminDeleteDeck(uuid)],
  ['adminUpdateSettings', () => adminUpdateSettings(settings)],
  ['adminResolveReport', () => adminResolveReport(uuid, 'resolved')],
  ['adminFixAnswer', () => adminFixAnswer(uuid, ['A'])],
];

describe('admin server actions are closed to everyone but admins', () => {
  beforeEach(() => sessionMock.getSession.mockReset());

  for (const [name, call] of calls) {
    it(`${name}: refused for a normal user`, async () => {
      asSession('normal-user', 'user');
      const res = await call();
      expect(res).toEqual({ ok: false, error: 'Bạn không có quyền thực hiện thao tác này.' });
    });

    it(`${name}: refused when signed out`, async () => {
      sessionMock.getSession.mockResolvedValue(null);
      const res = await call();
      expect(res.ok).toBe(false);
      expect(res.error).toContain('đăng nhập');
    });
  }

  it('does not change anything when a normal user tries to promote themselves', async () => {
    const normal = await makeUser();
    asSession(normal, 'user');
    expect((await adminSetRole(normal, 'admin')).ok).toBe(false);
    expect((await db.select().from(user).where(eq(user.id, normal)))[0].role).not.toBe('admin');
  });
});

describe('admin server actions work for an admin', () => {
  it('changes a role, bans and deletes through the actions', async () => {
    const admin = await makeUser();
    await db.update(user).set({ role: 'admin' }).where(eq(user.id, admin));
    const target = await makeUser('victim@x.test');
    const { deckId } = await createDraft(target, draftInput());
    asSession(admin, 'admin');

    expect(await adminSetRole(target, 'admin')).toMatchObject({ ok: true, data: { role: 'admin' } });
    expect(await adminSetRole(target, 'user')).toMatchObject({ ok: true });
    expect(await adminBanUser(target, 'spam')).toMatchObject({ ok: true });
    expect((await db.select().from(user).where(eq(user.id, target)))[0].banned).toBe(true);
    expect(await adminUnbanUser(target)).toMatchObject({ ok: true });
    const reset = await adminResetPassword(target);
    expect(reset.ok && reset.data.temporaryPassword.length).toBe(12);
    expect(await adminDeleteDeck(deckId)).toMatchObject({ ok: true });
    expect(await adminDeleteUser(target, 'nope@x.test')).toEqual({ ok: false, error: 'Email xác nhận không khớp.' });
    expect(await adminDeleteUser(target, 'victim@x.test')).toMatchObject({ ok: true });
    expect(await adminUpdateSettings(settings)).toMatchObject({ ok: true });
    expect(await adminUpdateSettings({ ...settings, max_file_mb: 999 })).toMatchObject({ ok: false });
    // domain rules still apply: nobody can ban themselves
    expect(await adminBanUser(admin, '')).toMatchObject({ ok: false });
  });
});
