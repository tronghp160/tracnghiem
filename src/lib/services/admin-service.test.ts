// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(),
  isAdminUser: () => false,
  isBanned: () => false,
}));

import { eq } from 'drizzle-orm';
import { verifyPassword } from 'better-auth/crypto';
import { db } from '@/lib/db';
import { account, decks, importLogs, questionReports, session, studySessions, user } from '@/lib/db/schema';
import {
  adminDeleteDeck,
  adminStats,
  banUser,
  deleteUser,
  getDeckDetail,
  listAllReports,
  listDecks,
  listImportLogs,
  listUsers,
  resetUserPassword,
  setUserRole,
  unbanUser,
  updateSettings,
} from './admin-service';
import { createDraft } from './deck-service';
import { createReport, quickFixAnswer } from './question-service';
import { finalize } from './review-service';
import { getSessionView, startSession, submitAnswer, finishSession } from './study-service';
import { getAllSettings } from '@/lib/settings';
import { draftInput, fakeChapter, makeUser, setupTestDb } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

async function makeAdmin() {
  const adminId = await makeUser();
  await db.update(user).set({ role: 'admin' }).where(eq(user.id, adminId));
  return adminId;
}

async function makeSession(userId: string) {
  await db.insert(session).values({
    id: `s-${userId}-${Math.random()}`,
    token: `t-${userId}-${Math.random()}`,
    userId,
    expiresAt: new Date(Date.now() + 86_400_000),
  });
}

describe('users', () => {
  it('lists with search and pagination', async () => {
    const admin = await makeAdmin();
    for (let i = 0; i < 23; i++) await makeUser(`page-user-${i}@list.test`);
    const first = await listUsers({ q: 'list.test', page: 1 });
    expect(first.total).toBe(23);
    expect(first.rows).toHaveLength(20);
    expect(first.pageCount).toBe(2);
    expect((await listUsers({ q: 'list.test', page: 2 })).rows).toHaveLength(3);
    expect((await listUsers({ q: 'list.test', page: 'abc' })).page).toBe(1);
    // wildcard characters in the search are literal
    expect((await listUsers({ q: '%' })).total).toBe(0);
    expect((await listUsers({ q: 'page-user-7@' })).rows.map((r) => r.email)).toEqual(['page-user-7@list.test']);
    const [adminRow] = await db.select().from(user).where(eq(user.id, admin));
    const me = (await listUsers({ q: adminRow.email })).rows[0];
    expect(me).toMatchObject({ id: admin, role: 'admin', deckCount: 0, banned: false });
  });

  it('changes roles but never demotes the last admin', async () => {
    const [a1] = [await makeAdmin()];
    const target = await makeUser();
    await setUserRole(a1, target, 'admin');
    expect((await db.select().from(user).where(eq(user.id, target)))[0].role).toBe('admin');
    await setUserRole(a1, target, 'user');
    // demoting is fine while another admin exists…
    await db.update(user).set({ role: 'user' }).where(eq(user.role, 'admin'));
    await db.update(user).set({ role: 'admin' }).where(eq(user.id, a1));
    // …but not for the last one
    await expect(setUserRole(a1, a1, 'user')).rejects.toThrow('admin cuối cùng');
    await expect(setUserRole(a1, target, 'superuser')).rejects.toThrow();
    await expect(setUserRole(a1, 'nobody', 'user')).rejects.toThrow('Không tìm thấy người dùng');
  });

  it('bans (with reason, signing the user out), unbans, and protects self and the last admin', async () => {
    const admin = await makeAdmin();
    const target = await makeUser();
    await makeSession(target);
    await makeSession(target);

    await banUser(admin, target, '  Spam  ');
    const [banned] = await db.select().from(user).where(eq(user.id, target));
    expect(banned).toMatchObject({ banned: true, banReason: 'Spam', banExpires: null });
    expect(await db.select().from(session).where(eq(session.userId, target))).toHaveLength(0);

    await unbanUser(admin, target);
    expect((await db.select().from(user).where(eq(user.id, target)))[0]).toMatchObject({ banned: false, banReason: null });

    await expect(banUser(admin, admin, '')).rejects.toThrow('tự khoá');
  });

  it('refuses to ban or delete the last active admin', async () => {
    await db.update(user).set({ role: 'user' }).where(eq(user.role, 'admin')); // start from a clean slate
    const only = await makeAdmin();
    const helper = await makeUser();
    await expect(banUser(helper, only, '')).rejects.toThrow('admin cuối cùng');
    const [row] = await db.select().from(user).where(eq(user.id, only));
    await expect(deleteUser(helper, only, row.email)).rejects.toThrow('admin cuối cùng');
    // with a second active admin it works again
    const second = await makeAdmin();
    await banUser(helper, second, '');
    await unbanUser(helper, second);
    await banUser(helper, only, '');
  });

  it('resets the password: a working temporary password is created and sessions are revoked', async () => {
    const admin = await makeAdmin();
    const target = await makeUser();
    await makeSession(target);
    const { temporaryPassword } = await resetUserPassword(admin, target);
    expect(temporaryPassword).toHaveLength(12);
    const [acc] = await db.select().from(account).where(eq(account.userId, target));
    expect(acc.providerId).toBe('credential');
    expect(await verifyPassword({ hash: acc.password!, password: temporaryPassword })).toBe(true);
    expect(await db.select().from(session).where(eq(session.userId, target))).toHaveLength(0);

    // resetting again replaces the old password instead of adding another account row
    const again = await resetUserPassword(admin, target);
    expect(await db.select().from(account).where(eq(account.userId, target))).toHaveLength(1);
    expect(again.temporaryPassword).not.toBe(temporaryPassword);
  });

  it('deletes a user only after typing the email, cascading to their decks', async () => {
    const admin = await makeAdmin();
    const target = await makeUser('to-delete@x.test');
    await createDraft(target, draftInput());
    await expect(deleteUser(admin, target, 'wrong@x.test')).rejects.toThrow('không khớp');
    await expect(deleteUser(admin, admin, 'whatever')).rejects.toThrow('tự xoá');
    await deleteUser(admin, target, ' TO-DELETE@x.test ');
    expect(await db.select().from(user).where(eq(user.id, target))).toHaveLength(0);
    expect(await db.select().from(decks).where(eq(decks.ownerId, target))).toHaveLength(0);
  });
});

describe('decks, reports, logs, settings, stats', () => {
  it('lists decks with owner info, shows details and deletes', async () => {
    const admin = await makeAdmin();
    const owner = await makeUser('deck-owner@x.test');
    const { deckId } = await createDraft(owner, draftInput({ title: 'Bộ đề Triết quản trị' }));
    const list = await listDecks({ q: 'Triết quản trị' });
    expect(list.rows).toHaveLength(1);
    expect(list.rows[0]).toMatchObject({ id: deckId, ownerEmail: 'deck-owner@x.test', status: 'draft' });
    expect((await listDecks({ q: 'deck-owner@' })).total).toBe(1);

    const detail = await getDeckDetail(deckId);
    expect(detail?.deck.parseSummary?.markingMethod.label).toBe('tô nền (highlight) màu vàng');
    expect(detail?.chapters.map((c) => c.n)).toEqual([3]);
    expect(await getDeckDetail('00000000-0000-4000-8000-000000000000')).toBeNull();

    await adminDeleteDeck(admin, deckId);
    expect(await getDeckDetail(deckId)).toBeNull();
    await expect(adminDeleteDeck(admin, deckId)).rejects.toThrow('Không tìm thấy bộ đề');
  });

  it('lists reports and lets an admin fix the answer of someone else\'s question (re-grading their answers)', async () => {
    const owner = await makeUser();
    const reporter = await makeUser();
    const { deckId } = await createDraft(owner, draftInput({ chapters: [fakeChapter(0, 2)] }));
    await finalize(owner, deckId, {});
    await db.update(decks).set({ visibility: 'public' }).where(eq(decks.id, deckId));
    const s = await startSession(owner, deckId, { mode: 'practice' });
    const v = await getSessionView(owner, s.sessionId);
    await submitAnswer(owner, { sessionId: s.sessionId, questionId: v.questions[0].id, chosenKey: 'C' });
    await finishSession(owner, s.sessionId);

    await createReport(reporter, { questionId: v.questions[0].id, reason: 'wrong_answer', note: 'phải là C' });
    const reports = await listAllReports({ status: 'open' });
    const mine = reports.rows.find((r) => r.questionId === v.questions[0].id)!;
    expect(mine).toMatchObject({ reason: 'wrong_answer', status: 'open', reporterEmail: expect.stringContaining('@') });

    await expect(quickFixAnswer(reporter, v.questions[0].id, ['C'])).rejects.toThrow('Chỉ chủ bộ đề');
    await quickFixAnswer(reporter, v.questions[0].id, ['C'], { asAdmin: true });
    const [sess] = await db.select().from(studySessions).where(eq(studySessions.id, s.sessionId));
    expect(sess.correctCount).toBe(1); // the owner's past answer was re-graded
    expect((await listAllReports({ status: 'resolved' })).rows).toHaveLength(0);
    await db.update(questionReports).set({ status: 'resolved' }).where(eq(questionReports.id, mine.id));
    expect((await listAllReports({ status: 'resolved' })).rows.map((r) => r.id)).toContain(mine.id);
  });

  it('filters import logs: failed and "many errors"', async () => {
    const u = await makeUser('logger@x.test');
    const stats = (questionsN: number, noAnswer: number) => ({
      chapters: 1,
      questions: questionsN,
      issueCounts: { NO_ANSWER: noAnswer, NUMBER_GAP: 50 },
      markingMethod: 'in đậm',
      coverage: 0.8,
    });
    await db.insert(importLogs).values([
      { userId: u, fileNames: ['ok.docx'], success: true, durationMs: 10, stats: stats(100, 2) },
      { userId: u, fileNames: ['bad.docx'], success: true, durationMs: 10, stats: stats(100, 20) },
      { userId: u, fileNames: ['broken.docx'], success: false, durationMs: 5, errorMessage: 'File không phải .docx' },
    ]);
    const mine = (r: Awaited<ReturnType<typeof listImportLogs>>) => r.rows.filter((x) => x.userEmail === 'logger@x.test').map((x) => x.fileNames[0]).sort();
    expect(mine(await listImportLogs({ filter: 'all' }))).toEqual(['bad.docx', 'broken.docx', 'ok.docx']);
    expect(mine(await listImportLogs({ filter: 'failed' }))).toEqual(['broken.docx']);
    expect(mine(await listImportLogs({ filter: 'many-errors' }))).toEqual(['bad.docx']);
  });

  it('updates validated settings which then drive registration and limits', async () => {
    const admin = await makeAdmin();
    const saved = await updateSettings(admin, {
      registration_open: false,
      max_decks_per_user: 5,
      max_questions_per_deck: 500,
      max_file_mb: 8,
    });
    expect(saved).toEqual({ registration_open: false, max_decks_per_user: 5, max_questions_per_deck: 500, max_file_mb: 8 });
    expect(await getAllSettings()).toEqual(saved);
    await expect(updateSettings(admin, { ...saved, max_file_mb: 0 })).rejects.toThrow();
    await expect(updateSettings(admin, { ...saved, registration_open: 'yes' })).rejects.toThrow();
    await updateSettings(admin, { registration_open: true, max_decks_per_user: 30, max_questions_per_deck: 3000, max_file_mb: 15 });
  });

  it('computes the dashboard numbers', async () => {
    const stats = await adminStats();
    expect(stats.users).toBeGreaterThan(0);
    expect(stats.sessionsPerDay).toHaveLength(14);
    expect(stats.sessionsPerDay[13].date).toBe(new Date().toISOString().slice(0, 10));
    expect(stats.sessionsPerDay.reduce((n, d) => n + d.count, 0)).toBe(stats.sessions7d + (await countOlderThan7d()));
    expect(stats.importSuccessRate).not.toBeNull();
    expect(stats.importSuccessRate!).toBeGreaterThan(0);
    expect(stats.importSuccessRate!).toBeLessThanOrEqual(1);
  });
});

async function countOlderThan7d() {
  const rows = await db.select().from(studySessions);
  const cutoff7 = Date.now() - 7 * 86_400_000;
  const cutoff14 = Date.now() - 14 * 86_400_000;
  return rows.filter((r) => r.startedAt.getTime() < cutoff7 && r.startedAt.getTime() >= cutoff14).length;
}
