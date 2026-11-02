// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(),
  isAdminUser: () => false,
  isBanned: () => false,
}));

import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { decks, questionReports, questions, sessionAnswers, studySessions, userQuestionStats } from '@/lib/db/schema';
import { MANUAL_REASON } from '@/lib/parser';
import { createDraft } from './deck-service';
import { createReport, listReportsForOwner, quickFixAnswer, resolveReport } from './question-service';
import { finalize } from './review-service';
import { finishSession, getDeckOverview, getResults, getSessionView, startSession, submitAnswer } from './study-service';
import { draftInput, fakeChapter, makeUser, setupTestDb } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

async function readyDeck(userId: string) {
  const { deckId } = await createDraft(userId, draftInput({ chapters: [fakeChapter(0, 4)] }));
  await finalize(userId, deckId, {});
  const rows = await db.select().from(questions).where(eq(questions.deckId, deckId)).orderBy(questions.orderIndex);
  return { deckId, rows };
}

describe('quickFixAnswer', () => {
  it('changes the key, marks it as manual and re-grades past practice answers and stats', async () => {
    const userId = await makeUser();
    const { deckId, rows } = await readyDeck(userId);
    const target = rows[0]; // current answer B

    const { sessionId } = await startSession(userId, deckId, { mode: 'practice', count: 4 });
    const view = await getSessionView(userId, sessionId);
    const q = view.questions.find((x) => x.id === target.id)!;
    await submitAnswer(userId, { sessionId, questionId: q.id, chosenKey: 'C' }); // wrong by the old key
    await finishSession(userId, sessionId);
    expect((await getResults(userId, sessionId)).session.correct).toBe(0);
    expect((await getDeckOverview(userId, deckId)).wrongCount).toBe(1);

    expect(await quickFixAnswer(userId, target.id, ['C'])).toEqual({ correctKeys: ['C'] });

    const [row] = await db.select().from(questions).where(eq(questions.id, target.id));
    expect(row).toMatchObject({ correctKeys: ['C'], detectionReason: MANUAL_REASON, editedByUser: true, confidence: 'high' });
    const [ans] = await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, sessionId));
    expect(ans.isCorrect).toBe(true);
    const [stat] = await db.select().from(userQuestionStats).where(eq(userQuestionStats.questionId, target.id));
    expect(stat).toMatchObject({ timesAnswered: 1, timesCorrect: 1, lastResult: true });
    const [session] = await db.select().from(studySessions).where(eq(studySessions.id, sessionId));
    expect(session.correctCount).toBe(1);
    expect((await getDeckOverview(userId, deckId)).wrongCount).toBe(0);
    expect((await getResults(userId, sessionId)).session.correct).toBe(1);
  });

  it('does not grade answers of an unfinished exam (they are graded on finish with the new key)', async () => {
    const userId = await makeUser();
    const { deckId, rows } = await readyDeck(userId);
    const { sessionId } = await startSession(userId, deckId, { mode: 'exam', count: 4 });
    await submitAnswer(userId, { sessionId, questionId: rows[0].id, chosenKey: 'D' });
    await quickFixAnswer(userId, rows[0].id, ['D']);
    expect((await finishSession(userId, sessionId)).correctCount).toBe(1);
  });

  it('accepts several keys, validates input and refuses other users', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { rows } = await readyDeck(owner);
    expect(await quickFixAnswer(owner, rows[1].id, ['D', 'A'])).toEqual({ correctKeys: ['A', 'D'] });
    await expect(quickFixAnswer(owner, rows[1].id, [])).rejects.toThrow('ít nhất một đáp án');
    await expect(quickFixAnswer(owner, rows[1].id, ['H'])).rejects.toThrow('không nằm trong');
    await expect(quickFixAnswer(owner, rows[1].id, ['x'])).rejects.toThrow();
    await expect(quickFixAnswer(other, rows[1].id, ['A'])).rejects.toThrow('Chỉ chủ bộ đề');
    await expect(quickFixAnswer(owner, 'bad-id', ['A'])).rejects.toThrow('Không tìm thấy câu hỏi');
  });
});

describe('reports', () => {
  it('owners cannot report their own questions; private decks are invisible to others', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { rows } = await readyDeck(owner);
    await expect(createReport(owner, { questionId: rows[0].id, reason: 'typo' })).rejects.toThrow('sửa trực tiếp');
    await expect(createReport(other, { questionId: rows[0].id, reason: 'typo' })).rejects.toThrow('Không tìm thấy câu hỏi');
  });

  it('others can report a public deck once per reason; the owner sees and resolves them', async () => {
    const owner = await makeUser();
    const reporter = await makeUser();
    const { deckId, rows } = await readyDeck(owner);
    await db.update(decks).set({ visibility: 'public' }).where(eq(decks.id, deckId));

    const first = await createReport(reporter, { questionId: rows[0].id, reason: 'wrong_answer', note: ' Đáp án phải là C ' });
    expect(first.duplicate).toBe(false);
    expect((await createReport(reporter, { questionId: rows[0].id, reason: 'wrong_answer' })).duplicate).toBe(true);
    await createReport(reporter, { questionId: rows[1].id, reason: 'typo' });
    await expect(createReport(reporter, { questionId: rows[0].id, reason: 'nope' })).rejects.toThrow();

    const list = await listReportsForOwner(owner);
    expect(list).toHaveLength(2);
    expect(list.find((r) => r.id === first.reportId)).toMatchObject({ reason: 'wrong_answer', note: 'Đáp án phải là C', status: 'open', originalNumber: 1 });
    expect(await listReportsForOwner(reporter)).toEqual([]);

    await expect(resolveReport({ id: reporter, isAdmin: false }, first.reportId, 'resolved')).rejects.toThrow('Không tìm thấy báo lỗi');
    await resolveReport({ id: owner, isAdmin: false }, first.reportId, 'resolved');
    const [r] = await db.select().from(questionReports).where(eq(questionReports.id, first.reportId));
    expect(r.status).toBe('resolved');
    expect(r.resolvedAt).not.toBeNull();
    expect((await listReportsForOwner(owner, 'open')).map((x) => x.id)).not.toContain(first.reportId);
    // an admin can resolve any report
    const second = list.find((x) => x.id !== first.reportId)!;
    await resolveReport({ id: reporter, isAdmin: true }, second.id, 'dismissed');
    expect(
      (await db.select().from(questionReports).where(and(eq(questionReports.id, second.id))))[0].status,
    ).toBe('dismissed');
  });
});
