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
import { db } from '@/lib/db';
import { chapters, decks, importLogs, questions, studySessions, userQuestionStats } from '@/lib/db/schema';
import { createDraft, replaceDeckContent } from './deck-service';
import { finalize } from './review-service';
import { finishSession, getDeckOverview, getSessionView, startSession, submitAnswer, toggleStar } from './study-service';
import { draftInput, fakeChapter, makeUser, setupTestDb } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

describe('replaceDeckContent', () => {
  it('swaps the content, keeps statistics of unchanged questions and asks for a new review', async () => {
    const userId = await makeUser();
    // old deck: 4 questions in 1 chapter, studied and finalised
    const { deckId: targetId } = await createDraft(userId, draftInput({ title: 'Bộ đề cũ', chapters: [fakeChapter(0, 4)] }));
    await finalize(userId, targetId, {});
    const { sessionId } = await startSession(userId, targetId, { mode: 'practice' });
    const view = await getSessionView(userId, sessionId);
    await submitAnswer(userId, { sessionId, questionId: view.questions[0].id, chosenKey: 'A' }); // wrong
    await submitAnswer(userId, { sessionId, questionId: view.questions[1].id, chosenKey: 'B' }); // right
    await finishSession(userId, sessionId);
    await toggleStar(userId, view.questions[0].id, true);
    const oldIds = view.questions.map((q) => q.id);

    // new file: questions 1 and 2 unchanged, 3 and 4 reworded, 1 brand new, in 2 chapters
    const ch0 = fakeChapter(0, 2);
    const ch1 = fakeChapter(1, 3, 1, 'Phần mới');
    const { deckId: draftId } = await createDraft(userId, draftInput({ title: 'tạm', chapters: [ch0, ch1] }));

    const result = await replaceDeckContent(userId, targetId, draftId);
    expect(result).toEqual({ matched: 2, total: 5 });

    // the temporary deck is gone, the target keeps its identity and title but is a draft again
    expect(await db.select().from(decks).where(eq(decks.id, draftId))).toHaveLength(0);
    const [deck] = await db.select().from(decks).where(eq(decks.id, targetId));
    expect(deck).toMatchObject({ title: 'Bộ đề cũ', status: 'draft', questionCount: 5 });
    const chs = await db.select().from(chapters).where(eq(chapters.deckId, targetId)).orderBy(chapters.orderIndex);
    expect(chs.map((c) => c.title)).toEqual(['Chương 1', 'Phần mới 2']);
    const qs = await db.select().from(questions).where(eq(questions.deckId, targetId));
    expect(qs).toHaveLength(5);
    expect(qs.some((q) => oldIds.includes(q.id))).toBe(false);

    // statistics followed the two questions whose text matched; the star too
    const stats = await db.select().from(userQuestionStats).where(eq(userQuestionStats.userId, userId));
    expect(stats).toHaveLength(2);
    const bySTem = new Map(qs.map((q) => [q.id, q]));
    const wrongOne = stats.find((s) => s.lastResult === false)!;
    expect(bySTem.get(wrongOne.questionId)?.stem).toBe(view.questions[0].stem);
    expect(wrongOne.starred).toBe(true);
    expect(stats.every((s) => s.deckId === targetId)).toBe(true);

    // old sessions are removed (their question ids no longer exist)
    expect(await db.select().from(studySessions).where(eq(studySessions.deckId, targetId))).toHaveLength(0);
    // the deck must be finalised again before studying; afterwards the carried-over stats are visible
    await finalize(userId, targetId, {});
    expect(await getDeckOverview(userId, targetId)).toMatchObject({ total: 5, answered: 2, correct: 1, wrongCount: 1, starredCount: 1 });
  });

  it('refuses foreign decks, the same deck and non-draft sources; keeps import logs with the target', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { deckId: a } = await createDraft(owner, draftInput());
    const { deckId: b } = await createDraft(owner, draftInput());
    const { deckId: foreign } = await createDraft(other, draftInput());
    await expect(replaceDeckContent(owner, a, a)).rejects.toThrow('trùng nhau');
    await expect(replaceDeckContent(owner, a, foreign)).rejects.toThrow('Không tìm thấy bộ đề');
    await expect(replaceDeckContent(other, a, foreign)).rejects.toThrow('Không tìm thấy bộ đề');
    await finalize(owner, b, {});
    await expect(replaceDeckContent(owner, a, b)).rejects.toThrow('bản nháp');

    const { deckId: c } = await createDraft(owner, draftInput());
    await replaceDeckContent(owner, a, c);
    expect((await db.select().from(importLogs).where(eq(importLogs.deckId, a))).length).toBe(2);
  });
});
