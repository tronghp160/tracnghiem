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
  adminCloneDeck,
  adminCreateQuestion,
  adminDeleteDeck,
  adminDeleteQuestion,
  adminDeleteStudySession,
  adminExtendSessionTime,
  adminForceSubmitSession,
  adminRenameChapter,
  adminStats,
  adminTransferDeck,
  adminUpdateDeck,
  adminUpdateQuestion,
  banUser,
  buildDeckDocxBuffer,
  createUserByAdmin,
  deleteUser,
  getAdminLeaderboards,
  getAdminStudySessionDetail,
  getDeckDetail,
  getLiveActivityFeed,
  getUser360Detail,
  listAdminStudySessions,
  listAllReports,
  listAuditLogs,
  listDecks,
  listImportLogs,
  listUsers,
  resetUserPassword,
  revokeAllUserSessions,
  revokeUserSession,
  setUserRole,
  unbanUser,
  updateSettings,
  updateUserByAdmin,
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
      announcement_banner: 'Lịch bảo trì lúc 23:00',
      announcement_tone: 'warning',
      maintenance_mode: true,
    });
    expect(saved).toEqual({
      registration_open: false,
      max_decks_per_user: 5,
      max_questions_per_deck: 500,
      max_file_mb: 8,
      announcement_banner: 'Lịch bảo trì lúc 23:00',
      announcement_tone: 'warning',
      maintenance_mode: true,
    });
    expect(await getAllSettings()).toEqual(saved);
    await expect(updateSettings(admin, { ...saved, max_file_mb: 0 })).rejects.toThrow();
    await expect(updateSettings(admin, { ...saved, registration_open: 'yes' })).rejects.toThrow();
    await updateSettings(admin, {
      registration_open: true,
      max_decks_per_user: 30,
      max_questions_per_deck: 3000,
      max_file_mb: 15,
      announcement_banner: '',
      announcement_tone: 'info',
      maintenance_mode: false,
    });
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

describe('super-admin 360 capabilities', () => {
  it('creates users, updates profiles, bans with expiry, inspects user 360 and revokes device sessions', async () => {
    const admin = await makeAdmin();
    const { userId } = await createUserByAdmin(admin, {
      name: 'Sinh Viên D24',
      email: 'sv-d24@360.test',
      password: 'Password123!',
      role: 'user',
      emailVerified: true,
    });

    await expect(
      createUserByAdmin(admin, {
        name: 'Dup',
        email: 'SV-D24@360.test',
        password: 'Password123!',
      }),
    ).rejects.toThrow('đã được sử dụng');

    await updateUserByAdmin(admin, userId, { name: 'Sinh Viên D24 Đã Sửa', emailVerified: false });
    await resetUserPassword(admin, userId, 'CustomPass999');
    const [acc] = await db.select().from(account).where(eq(account.userId, userId));
    expect(await verifyPassword({ hash: acc.password!, password: 'CustomPass999' })).toBe(true);

    const s1 = `sess-1-${Math.random()}`;
    const s2 = `sess-2-${Math.random()}`;
    await db.insert(session).values([
      {
        id: s1,
        token: `tok-${s1}`,
        userId,
        ipAddress: '113.161.72.10',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
        expiresAt: new Date(Date.now() + 86_400_000),
      },
      {
        id: s2,
        token: `tok-${s2}`,
        userId,
        ipAddress: '27.74.10.5',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1',
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ]);

    const u360 = await getUser360Detail(userId);
    expect(u360?.profile.name).toBe('Sinh Viên D24 Đã Sửa');
    expect(u360?.sessions).toHaveLength(2);
    expect(u360?.sessions.map((s) => s.device.deviceType).sort()).toEqual(['desktop', 'mobile']);

    await revokeUserSession(admin, s1);
    expect((await getUser360Detail(userId))?.sessions).toHaveLength(1);
    const revAll = await revokeAllUserSessions(admin, userId);
    expect(revAll.revokedCount).toBe(1);

    await banUser(admin, userId, 'Tạm khoá kiểm tra', 24);
    const bannedDetail = await getUser360Detail(userId);
    expect(bannedDetail?.profile.banned).toBe(true);
    expect(bannedDetail?.profile.banExpires).not.toBeNull();
    await unbanUser(admin, userId);
  });

  it('manages decks, questions, chapters, cloning, ownership transfer, docx export, exam interventions and audit logs', async () => {
    const admin = await makeAdmin();
    const student1 = await makeUser('student1-360@x.test');
    const student2 = await makeUser('student2-360@x.test');

    const { deckId } = await createDraft(student1, draftInput({ title: 'Đề CNXH 360', chapters: [fakeChapter(0, 3)] }));
    await finalize(student1, deckId, {});

    await adminUpdateDeck(admin, deckId, { title: 'Đề CNXH Đã Duyệt', subject: 'CNXHKH', visibility: 'public' });
    const detail = await getDeckDetail(deckId);
    expect(detail?.deck).toMatchObject({ title: 'Đề CNXH Đã Duyệt', subject: 'CNXHKH', visibility: 'public' });

    const chapterId = detail!.chapters[0].id;
    await adminRenameChapter(admin, chapterId, 'Chương 1: Nhập môn');

    const { questionId: addedQId } = await adminCreateQuestion(admin, deckId, chapterId, {
      stem: 'Câu hỏi bổ sung bởi Admin?',
      options: [
        { key: 'A', text: 'Đúng' },
        { key: 'B', text: 'Sai' },
      ],
      correctKeys: ['A'],
    });
    expect((await getDeckDetail(deckId))?.deck.questionCount).toBe(4);

    await adminUpdateQuestion(admin, addedQId, {
      stem: 'Câu hỏi bổ sung (đã chỉnh)?',
      options: [
        { key: 'A', text: 'Sai' },
        { key: 'B', text: 'Đúng' },
      ],
      correctKeys: ['B'],
    });

    const exported = await buildDeckDocxBuffer(deckId);
    expect(exported.buffer.byteLength).toBeGreaterThan(1000);
    expect(exported.filename).toContain('.docx');

    await adminDeleteQuestion(admin, addedQId);
    expect((await getDeckDetail(deckId))?.deck.questionCount).toBe(3);

    // Exam monitoring & interventions
    const started = await startSession(student1, deckId, { mode: 'exam', timeLimitMinutes: 10 });
    const view = await getSessionView(student1, started.sessionId);
    await submitAnswer(student1, { sessionId: started.sessionId, questionId: view.questions[0].id, chosenKey: 'A' });

    const activeList = await listAdminStudySessions({ state: 'in_progress', q: 'student1-360@' });
    expect(activeList.rows.map((r) => r.id)).toContain(started.sessionId);

    const extended = await adminExtendSessionTime(admin, started.sessionId, 15);
    expect(extended.timeLimitSec).toBe(1500);

    const sessDetailBefore = await getAdminStudySessionDetail(started.sessionId);
    expect(sessDetailBefore?.items).toHaveLength(3);

    const submitted = await adminForceSubmitSession(admin, started.sessionId);
    expect(submitted.totalCount).toBe(3);

    await adminDeleteStudySession(admin, started.sessionId);
    expect(await getAdminStudySessionDetail(started.sessionId)).toBeNull();

    // Transfer & clone deck
    const transferred = await adminTransferDeck(admin, deckId, 'student2-360@x.test');
    expect(transferred.ownerId).toBe(student2);

    const cloned = await adminCloneDeck(admin, deckId);
    expect((await getDeckDetail(cloned.deckId))?.deck.ownerId).toBe(admin);

    // Persistent audit logs & live feed
    const audits = await listAuditLogs({ q: 'transfer_deck' });
    expect(audits.total).toBeGreaterThanOrEqual(1);
    const feed = await getLiveActivityFeed(20);
    expect(feed.length).toBeGreaterThan(0);
    const boards = await getAdminLeaderboards();
    expect(boards.topUsers.length).toBeGreaterThan(0);
  });
});
