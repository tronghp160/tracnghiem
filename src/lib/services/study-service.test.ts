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
import { decks, questions, sessionAnswers, studySessions, userQuestionStats } from '@/lib/db/schema';
import { createDraft } from './deck-service';
import { finalize } from './review-service';
import {
  finishSession,
  getDeckOverview,
  getDeckPartsOverview,
  getResults,
  getSessionView,
  startSession,
  submitAnswer,
  toggleStar,
} from './study-service';
import { draftInput, fakeChapter, makeUser, setupTestDb } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

/** Ready deck: chapter 1 has 5 questions (answer B), chapter 2 has 3 (answer B). */
async function readyDeck(userId: string) {
  const { deckId } = await createDraft(userId, draftInput({ chapters: [fakeChapter(0, 5), fakeChapter(1, 3)] }));
  await finalize(userId, deckId, {});
  const rows = await db.select().from(questions).where(eq(questions.deckId, deckId)).orderBy(questions.orderIndex);
  return { deckId, rows };
}

const practice = { mode: 'practice' as const };

describe('startSession', () => {
  it('needs a finished (ready) deck and belongs to its owner', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { deckId: draftId } = await createDraft(owner, draftInput());
    await expect(startSession(owner, draftId, practice)).rejects.toThrow('hoàn tất việc đối chiếu');
    const { deckId } = await readyDeck(owner);
    await expect(startSession(other, deckId, practice)).rejects.toThrow('Không tìm thấy bộ đề');
  });

  it('selects questions in natural order, by chapter, with a count limit', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const all = await startSession(userId, deckId, practice);
    expect(all.total).toBe(8);

    const view = await getSessionView(userId, all.sessionId);
    expect(view.questions.map((q) => q.originalNumber)).toEqual([1, 2, 3, 4, 5, 1, 2, 3]);

    const [, c2] = (await db.select().from(questions).where(eq(questions.deckId, deckId))).reduce(
      (acc, q) => (acc.includes(q.chapterId) ? acc : [...acc, q.chapterId]),
      [] as string[],
    );
    const onlyTwo = await startSession(userId, deckId, { mode: 'practice', chapterIds: [c2] });
    expect(onlyTwo.total).toBe(3);
    const limited = await startSession(userId, deckId, { mode: 'practice', count: 4 });
    expect(limited.total).toBe(4);
  });

  it('skips excluded and unanswerable questions', async () => {
    const userId = await makeUser();
    const { deckId, rows } = await readyDeck(userId);
    await db.update(questions).set({ excluded: true }).where(eq(questions.id, rows[0].id));
    await db.update(questions).set({ correctKeys: [] }).where(eq(questions.id, rows[1].id));
    const s = await startSession(userId, deckId, practice);
    expect(s.total).toBe(6);
  });

  it('shuffles questions / options reproducibly and keeps noShuffle questions in order', async () => {
    const userId = await makeUser();
    const { deckId, rows } = await readyDeck(userId);
    await db.update(questions).set({ noShuffle: true }).where(eq(questions.id, rows[0].id));
    const s = await startSession(userId, deckId, { mode: 'exam', shuffleQuestions: true, shuffleOptions: true });
    const stored = (await db.select().from(studySessions).where(eq(studySessions.id, s.sessionId)))[0];
    expect([...stored.questionIds].sort()).toEqual(rows.map((r) => r.id).sort());
    expect(stored.optionOrders?.[rows[0].id]).toEqual(['A', 'B', 'C', 'D']);
    const other = rows.find((r) => r.id !== rows[0].id)!;
    expect([...(stored.optionOrders?.[other.id] ?? [])].sort()).toEqual(['A', 'B', 'C', 'D']);

    // viewing twice gives the same order (refresh-safe) and options follow the stored order
    const v1 = await getSessionView(userId, s.sessionId);
    const v2 = await getSessionView(userId, s.sessionId);
    expect(v1.questions.map((q) => q.id)).toEqual(v2.questions.map((q) => q.id));
    const q = v1.questions.find((x) => x.id === other.id)!;
    expect(q.options.map((o) => o.key)).toEqual(stored.optionOrders![other.id]);
    expect(stored.timeLimitSec).toBeNull();
  });

  it('exam time limit is stored in seconds and only for exams', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const exam = await startSession(userId, deckId, { mode: 'exam', timeLimitMinutes: 12 });
    const prac = await startSession(userId, deckId, { mode: 'practice', timeLimitMinutes: 12 });
    const rows = await db.select().from(studySessions).where(eq(studySessions.userId, userId));
    expect(rows.find((r) => r.id === exam.sessionId)?.timeLimitSec).toBe(720);
    expect(rows.find((r) => r.id === prac.sessionId)?.timeLimitSec).toBeNull();
  });

  it('refuses empty selections with a clear message', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    await expect(startSession(userId, deckId, { mode: 'wrong_review' })).rejects.toThrow('chưa có câu nào làm sai');
    await expect(startSession(userId, deckId, { mode: 'starred' })).rejects.toThrow('chưa đánh dấu');
    await expect(startSession(userId, deckId, { mode: 'bogus' })).rejects.toThrow();
  });
});

describe('practice sessions', () => {
  it('grades on the server, updates stats once and ignores retries', async () => {
    const userId = await makeUser();
    const { deckId, rows } = await readyDeck(userId);
    const { sessionId } = await startSession(userId, deckId, { mode: 'practice', count: 3 });
    const view = await getSessionView(userId, sessionId);
    expect(view.questions[0].correctKeys).toEqual(['B']); // practice sends the key for instant feedback

    const [a, b] = view.questions;
    expect(await submitAnswer(userId, { sessionId, questionId: a.id, chosenKey: 'B' })).toEqual({
      graded: true,
      isCorrect: true,
      correctKeys: ['B'],
    });
    expect(await submitAnswer(userId, { sessionId, questionId: b.id, chosenKey: 'C' })).toMatchObject({ isCorrect: false });
    // retry with a different key must not change the stored result nor the stats
    expect(await submitAnswer(userId, { sessionId, questionId: b.id, chosenKey: 'B' })).toMatchObject({ isCorrect: false });

    const stats = await db.select().from(userQuestionStats).where(eq(userQuestionStats.userId, userId));
    const byQ = new Map(stats.map((s) => [s.questionId, s]));
    expect(byQ.get(a.id)).toMatchObject({ timesAnswered: 1, timesCorrect: 1, lastResult: true });
    expect(byQ.get(b.id)).toMatchObject({ timesAnswered: 1, timesCorrect: 0, lastResult: false });

    const result = await finishSession(userId, sessionId);
    expect(result).toMatchObject({ correctCount: 1, total: 3 });
    expect(await finishSession(userId, sessionId)).toEqual(result); // idempotent
    await expect(submitAnswer(userId, { sessionId, questionId: a.id, chosenKey: 'A' })).rejects.toThrow('đã kết thúc');
    expect(rows.length).toBe(8);
  });

  it('wrong-answer review lists wrong questions and drops them once answered correctly', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const first = await startSession(userId, deckId, { mode: 'practice', count: 4 });
    const v = await getSessionView(userId, first.sessionId);
    await submitAnswer(userId, { sessionId: first.sessionId, questionId: v.questions[0].id, chosenKey: 'A' });
    await submitAnswer(userId, { sessionId: first.sessionId, questionId: v.questions[1].id, chosenKey: 'B' });
    await submitAnswer(userId, { sessionId: first.sessionId, questionId: v.questions[2].id, chosenKey: 'D' });
    await finishSession(userId, first.sessionId);

    expect((await getDeckOverview(userId, deckId)).wrongCount).toBe(2);
    const review = await startSession(userId, deckId, { mode: 'wrong_review' });
    expect(review.total).toBe(2);
    const rv = await getSessionView(userId, review.sessionId);
    expect(rv.questions.map((q) => q.id).sort()).toEqual([v.questions[0].id, v.questions[2].id].sort());
    await submitAnswer(userId, { sessionId: review.sessionId, questionId: v.questions[0].id, chosenKey: 'B' });
    expect((await getDeckOverview(userId, deckId)).wrongCount).toBe(1);
    await expect(startSession(userId, deckId, { mode: 'wrong_review', chapterIds: [] })).resolves.toMatchObject({ total: 1 });
  });

  it('"redo the wrong ones" of a finished session', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const s = await startSession(userId, deckId, { mode: 'exam', count: 5 });
    const v = await getSessionView(userId, s.sessionId);
    await submitAnswer(userId, { sessionId: s.sessionId, questionId: v.questions[0].id, chosenKey: 'B' });
    await submitAnswer(userId, { sessionId: s.sessionId, questionId: v.questions[1].id, chosenKey: 'A' });
    await finishSession(userId, s.sessionId);
    const redo = await startSession(userId, deckId, { mode: 'practice', fromSessionId: s.sessionId });
    expect(redo.total).toBe(4); // 1 wrong + 3 unanswered
    const rv = await getSessionView(userId, redo.sessionId);
    expect(rv.questions.map((q) => q.id)).not.toContain(v.questions[0].id);
  });
});

describe('exam sessions', () => {
  it('hides correct keys, grades only on finish, supports changing answers and unanswered questions', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const { sessionId } = await startSession(userId, deckId, { mode: 'exam', count: 4, timeLimitMinutes: 5 });
    const view = await getSessionView(userId, sessionId);
    expect(view.questions.every((q) => q.correctKeys === undefined)).toBe(true);
    expect(JSON.stringify(view)).not.toContain('correctKeys');

    const [q1, q2, q3] = view.questions;
    expect(await submitAnswer(userId, { sessionId, questionId: q1.id, chosenKey: 'A' })).toEqual({ graded: false });
    await submitAnswer(userId, { sessionId, questionId: q1.id, chosenKey: 'B' }); // changed mind
    await submitAnswer(userId, { sessionId, questionId: q2.id, chosenKey: 'D' });
    await submitAnswer(userId, { sessionId, questionId: q3.id, chosenKey: 'C' });
    await submitAnswer(userId, { sessionId, questionId: q3.id, chosenKey: null }); // cleared

    // nothing graded and no stats yet
    expect(await db.select().from(userQuestionStats).where(eq(userQuestionStats.userId, userId))).toHaveLength(0);

    const res = await finishSession(userId, sessionId);
    expect(res).toMatchObject({ correctCount: 1, total: 4 });
    const stats = await db.select().from(userQuestionStats).where(eq(userQuestionStats.userId, userId));
    expect(stats.map((s) => [s.timesAnswered, s.lastResult]).sort()).toEqual([[1, false], [1, true]]);

    const results = await getResults(userId, sessionId);
    expect(results.session).toMatchObject({ total: 4, correct: 1, answered: 2, percent: 25 });
    expect(results.wrong).toHaveLength(3);
    expect(results.wrong.find((w) => w.questionId === q2.id)).toMatchObject({ chosenKey: 'D', correctKeys: ['B'] });
    expect(results.wrong.find((w) => w.questionId === q3.id)?.chosenKey).toBeNull();
    expect(results.byChapter.reduce((n, c) => n + c.total, 0)).toBe(4);
    expect(results.previousPercent).toBeNull();
  });

  it('compares with the previous finished session of the same mode', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const run = async (answer: string) => {
      const { sessionId } = await startSession(userId, deckId, { mode: 'exam', count: 2 });
      const v = await getSessionView(userId, sessionId);
      for (const q of v.questions) await submitAnswer(userId, { sessionId, questionId: q.id, chosenKey: answer });
      await finishSession(userId, sessionId);
      return sessionId;
    };
    await run('A');
    const second = await run('B');
    expect((await getResults(userId, second)).previousPercent).toBe(0);
    expect((await getResults(userId, second)).session.percent).toBe(100);
  });
});

describe('security and validation', () => {
  it('other users cannot read or answer someone else\'s session', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { deckId } = await readyDeck(owner);
    const { sessionId } = await startSession(owner, deckId, practice);
    const v = await getSessionView(owner, sessionId);
    await expect(getSessionView(other, sessionId)).rejects.toThrow('Không tìm thấy phiên học');
    await expect(submitAnswer(other, { sessionId, questionId: v.questions[0].id, chosenKey: 'A' })).rejects.toThrow('Không tìm thấy phiên học');
    await expect(finishSession(other, sessionId)).rejects.toThrow('Không tìm thấy phiên học');
    await expect(getResults(other, sessionId)).rejects.toThrow('Không tìm thấy phiên học');
    await expect(getSessionView(owner, 'not-a-uuid')).rejects.toThrow('Không tìm thấy phiên học');
  });

  it('rejects questions outside the session and invalid options', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const s = await startSession(userId, deckId, { mode: 'practice', count: 1 });
    const v = await getSessionView(userId, s.sessionId);
    const outside = (await db.select().from(questions).where(eq(questions.deckId, deckId))).find((q) => q.id !== v.questions[0].id)!;
    await expect(submitAnswer(userId, { sessionId: s.sessionId, questionId: outside.id, chosenKey: 'A' })).rejects.toThrow('không thuộc phiên');
    await expect(submitAnswer(userId, { sessionId: s.sessionId, questionId: v.questions[0].id, chosenKey: 'H' })).rejects.toThrow('không hợp lệ');
    await expect(submitAnswer(userId, { sessionId: s.sessionId, questionId: v.questions[0].id, chosenKey: 'zz' })).rejects.toThrow();
  });
});

describe('stars and deck overview', () => {
  it('toggles ★ only on own questions and feeds the starred mode', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { deckId, rows } = await readyDeck(owner);
    expect(await toggleStar(owner, rows[0].id)).toEqual({ starred: true });
    expect(await toggleStar(owner, rows[1].id, true)).toEqual({ starred: true });
    expect(await toggleStar(owner, rows[1].id, false)).toEqual({ starred: false });
    await expect(toggleStar(other, rows[0].id)).rejects.toThrow('Không tìm thấy câu hỏi');
    await expect(toggleStar(owner, 'nope')).rejects.toThrow('Không tìm thấy câu hỏi');

    const s = await startSession(owner, deckId, { mode: 'starred' });
    expect(s.total).toBe(1);
    expect((await getSessionView(owner, s.sessionId)).questions[0].starred).toBe(true);
    expect((await getDeckOverview(owner, deckId)).starredCount).toBe(1);
  });

  it('reports per-chapter progress and the unfinished session', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const { sessionId } = await startSession(userId, deckId, { mode: 'practice', count: 3 });
    const v = await getSessionView(userId, sessionId);
    await submitAnswer(userId, { sessionId, questionId: v.questions[0].id, chosenKey: 'B' });
    await submitAnswer(userId, { sessionId, questionId: v.questions[1].id, chosenKey: 'A' });

    const o = await getDeckOverview(userId, deckId);
    expect(o).toMatchObject({ total: 8, answered: 2, correct: 1, wrongCount: 1 });
    expect(o.chapters.map((c) => [c.total, c.answered])).toEqual([[5, 2], [3, 0]]);
    expect(o.unfinished).toEqual({ id: sessionId, mode: 'practice', answered: 2, total: 3 });

    await finishSession(userId, sessionId);
    expect((await getDeckOverview(userId, deckId)).unfinished).toBeNull();
  });

  it('deleting a deck removes sessions, answers and stats', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const { sessionId } = await startSession(userId, deckId, { mode: 'practice', count: 1 });
    const v = await getSessionView(userId, sessionId);
    await submitAnswer(userId, { sessionId, questionId: v.questions[0].id, chosenKey: 'B' });
    await db.delete(decks).where(eq(decks.id, deckId));
    expect(await db.select().from(studySessions).where(eq(studySessions.id, sessionId))).toHaveLength(0);
    expect(await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, sessionId))).toHaveLength(0);
    expect(await db.select().from(userQuestionStats).where(and(eq(userQuestionStats.userId, userId)))).toHaveLength(0);
  });

  it('splits deck questions into parts and tracks progress per part', async () => {
    const userId = await makeUser();
    const { deckId } = await readyDeck(userId);
    const partsOverview = await getDeckPartsOverview(userId, deckId, 3);
    expect(partsOverview.totalQuestions).toBe(8);
    expect(partsOverview.batchSize).toBe(3);
    expect(partsOverview.parts).toHaveLength(3);
    expect(partsOverview.parts[0]).toMatchObject({
      partIndex: 1,
      fromQuestion: 1,
      toQuestion: 3,
      totalQuestions: 3,
      answeredCount: 0,
      correctCount: 0,
      status: 'not_started',
    });
    expect(partsOverview.parts[2]).toMatchObject({
      partIndex: 3,
      fromQuestion: 7,
      toQuestion: 8,
      totalQuestions: 2,
      status: 'not_started',
    });

    // Start session for Part 1
    const part1 = partsOverview.parts[0];
    const sessionRes = await startSession(userId, deckId, {
      mode: 'practice',
      questionIds: part1.questionIds,
      title: 'Phần 1: Câu 1 – 3',
    });
    expect(sessionRes.total).toBe(3);
    const sessionView = await getSessionView(userId, sessionRes.sessionId);
    expect(sessionView.questions).toHaveLength(3);

    // Answer 2 questions in Part 1 (one correct B, one wrong A)
    await submitAnswer(userId, { sessionId: sessionRes.sessionId, questionId: sessionView.questions[0].id, chosenKey: 'B' });
    await submitAnswer(userId, { sessionId: sessionRes.sessionId, questionId: sessionView.questions[1].id, chosenKey: 'A' });
    await finishSession(userId, sessionRes.sessionId);

    // Recheck parts overview
    const updated = await getDeckPartsOverview(userId, deckId, 3);
    expect(updated.parts[0]).toMatchObject({
      partIndex: 1,
      answeredCount: 2,
      correctCount: 1,
      status: 'in_progress',
    });

    // Even a small 2-question part (Part 3) supports both shuffleQuestions and shuffleOptions
    const part3 = updated.parts[2];
    const shuffledPartSession = await startSession(userId, deckId, {
      mode: 'practice',
      questionIds: part3.questionIds,
      title: 'Phần 3: Câu 7 – 8 · Luyện tập',
      shuffleQuestions: true,
      shuffleOptions: true,
    });
    expect(shuffledPartSession.total).toBe(2);
    const shuffledView = await getSessionView(userId, shuffledPartSession.sessionId);
    expect(shuffledView.questions.map((q) => q.id).sort()).toEqual([...part3.questionIds].sort());
    expect(shuffledView.questions[0].options).toHaveLength(4);
  });
});
