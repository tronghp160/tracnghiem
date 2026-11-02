// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(),
  isAdminUser: () => false,
  isBanned: () => false,
}));

import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { chapters, decks, questions } from '@/lib/db/schema';
import {
  addChapter,
  deleteChapter,
  deleteQuestion,
  diffPatch,
  moveQuestions,
  setCorrectKeys,
  splitQuestion,
  toggleExcluded,
  validateReview,
} from '@/lib/review/model';
import { MANUAL_REASON } from '@/lib/parser';
import { applyReviewPatch, finalize, loadReviewData, setChapterVerifiedFor } from './review-service';
import { createDraft } from './deck-service';
import { draftInput, fakeChapter, makeUser, setupTestDb } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

async function makeDeck(userId: string, over: Parameters<typeof draftInput>[0] = {}) {
  const { deckId } = await createDraft(userId, draftInput({ chapters: [fakeChapter(0, 4), fakeChapter(1, 3)], ...over }));
  return deckId;
}

describe('loadReviewData', () => {
  it('returns chapters and ordered questions with sources', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    const data = await loadReviewData(deckId);
    expect(data.chapters.map((c) => c.title)).toEqual(['Chương 1', 'Chương 2']);
    const first = data.questions[data.chapters[0].id];
    expect(first.map((q) => q.originalNumber)).toEqual([1, 2, 3, 4]);
    expect(first[0].source?.lines.length).toBe(1);
    expect(first[0].correctKeys).toEqual(['B']);
  });
});

describe('applyReviewPatch', () => {
  it('persists answer changes, splits, moves, deletions and chapter edits made by the client model', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    const saved = validateReview(await loadReviewData(deckId)).data;
    const [c1, c2] = saved.chapters;

    let cur = setCorrectKeys(saved, saved.questions[c1.id][0].id, ['D']);
    cur = splitQuestion(cur, saved.questions[c1.id][1].id, 2, 'Câu tách ra', randomUUID());
    cur = deleteQuestion(cur, saved.questions[c1.id][2].id);
    const newChapterId = randomUUID();
    cur = addChapter(cur, newChapterId, 'Chương mới', c2.id);
    cur = moveQuestions(cur, [saved.questions[c2.id][0].id], newChapterId);
    cur = toggleExcluded(cur, saved.questions[c2.id][1].id);
    cur = validateReview(cur).data;

    const result = await applyReviewPatch(userId, deckId, diffPatch(saved, cur));
    expect(result.questionCount).toBe(7 - 1 + 1 - 1); // 7 − deleted + split − excluded

    const reloaded = await loadReviewData(deckId);
    expect(reloaded.chapters.map((c) => c.title)).toEqual(['Chương 1', 'Chương 2', 'Chương mới']);
    expect(reloaded.questions[c1.id].map((q) => q.originalNumber)).toEqual([1, 2, 3, 4].filter((n) => n !== 3).flatMap((n) => (n === 2 ? [2, 3] : [n])));
    expect(reloaded.questions[c1.id][0]).toMatchObject({ correctKeys: ['D'], detectionReason: MANUAL_REASON, editedByUser: true });
    expect(reloaded.questions[newChapterId].map((q) => q.originalNumber)).toEqual([1]);
    expect(reloaded.questions[c2.id].find((q) => q.excluded)).toBeTruthy();
    // order indexes are contiguous per chapter
    for (const c of reloaded.chapters) {
      expect(reloaded.questions[c.id].map((q) => q.orderIndex)).toEqual(reloaded.questions[c.id].map((_, i) => i));
    }
    // the server recomputed issues itself
    const split = reloaded.questions[c1.id][2];
    expect(split.issues.map((i) => i.code)).toContain('UNUSUAL_OPTION_COUNT');
    expect((await db.select().from(decks).where(eq(decks.id, deckId)))[0].questionCount).toBe(6);
  });

  it('deleting a chapter removes it with its questions', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    const saved = await loadReviewData(deckId);
    const cur = deleteChapter(saved, saved.chapters[0].id, null);
    await applyReviewPatch(userId, deckId, diffPatch(saved, cur));
    const after = await loadReviewData(deckId);
    expect(after.chapters).toHaveLength(1);
    expect(after.chapters[0].orderIndex).toBe(0);
    expect((await db.select().from(questions).where(eq(questions.deckId, deckId))).length).toBe(3);
  });

  it('is empty-safe and idempotent for no-op patches', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    const saved = await loadReviewData(deckId);
    const empty = diffPatch(saved, saved);
    await expect(applyReviewPatch(userId, deckId, empty)).resolves.toMatchObject({ questionCount: 7 });
  });

  it('rejects patches that touch other decks, other users or unknown rows', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const deckA = await makeDeck(owner);
    const deckB = await makeDeck(owner);
    const a = await loadReviewData(deckA);
    const b = await loadReviewData(deckB);
    const empty = diffPatch(a, a);

    await expect(applyReviewPatch(other, deckA, empty)).rejects.toThrow('Không tìm thấy bộ đề');
    // a question of deck B cannot be updated through deck A
    const foreign = b.questions[b.chapters[0].id][0];
    await expect(
      applyReviewPatch(owner, deckA, { ...empty, updatedQuestions: [{ id: foreign.id, stem: 'hack' }] }),
    ).rejects.toThrow('Không tìm thấy câu hỏi');
    // moving a question into a chapter of another deck is refused
    const mine = a.questions[a.chapters[0].id][0];
    await expect(
      applyReviewPatch(owner, deckA, { ...empty, updatedQuestions: [{ id: mine.id, chapterId: b.chapters[0].id, orderIndex: 0 }] }),
    ).rejects.toThrow('Chương đích không tồn tại');
    // deleting through the wrong deck silently does nothing
    await applyReviewPatch(owner, deckA, { ...empty, deletedQuestionIds: [foreign.id] });
    expect((await loadReviewData(deckB)).questions[b.chapters[0].id]).toHaveLength(4);
    // malformed payloads fail validation
    await expect(applyReviewPatch(owner, deckA, { nonsense: true })).rejects.toThrow();
    await expect(
      applyReviewPatch(owner, deckA, { ...empty, updatedQuestions: [{ id: 'not-a-uuid', stem: 'x' }] }),
    ).rejects.toThrow();
  });

  it('keeps unrelated rows untouched when only the order changes', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    const saved = await loadReviewData(deckId);
    const [c1, c2] = saved.chapters;
    const cur = moveQuestions(saved, [saved.questions[c1.id][0].id], c2.id);
    await applyReviewPatch(userId, deckId, diffPatch(saved, cur));
    const after = await loadReviewData(deckId);
    expect(after.questions[c1.id].map((q) => q.originalNumber)).toEqual([2, 3, 4]);
    expect(after.questions[c2.id].map((q) => q.originalNumber)).toEqual([1, 2, 3, 1]);
  });
});

describe('finalize', () => {
  it('blocks while errors remain, can exclude errored questions, then marks the deck ready', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    const saved = await loadReviewData(deckId);
    const bad = saved.questions[saved.chapters[0].id][0];
    const cur = validateReview(setCorrectKeys(saved, bad.id, [])).data;
    await applyReviewPatch(userId, deckId, diffPatch(saved, cur));

    await expect(finalize(userId, deckId, { excludeErrored: false })).rejects.toThrow('Còn 1 câu lỗi');
    expect((await db.select().from(decks).where(eq(decks.id, deckId)))[0].status).toBe('draft');

    const done = await finalize(userId, deckId, { excludeErrored: true });
    expect(done).toEqual({ questionCount: 6, excluded: 1 });
    const deck = (await db.select().from(decks).where(eq(decks.id, deckId)))[0];
    expect(deck).toMatchObject({ status: 'ready', questionCount: 6 });
    expect((await db.select().from(questions).where(eq(questions.id, bad.id)))[0].excluded).toBe(true);
  });

  it('refuses foreign decks and decks with nothing to study', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const deckId = await makeDeck(owner, { chapters: [fakeChapter(0, 1)] });
    await expect(finalize(other, deckId, {})).rejects.toThrow('Không tìm thấy bộ đề');
    const saved = await loadReviewData(deckId);
    const cur = toggleExcluded(saved, saved.questions[saved.chapters[0].id][0].id);
    await applyReviewPatch(owner, deckId, diffPatch(saved, cur));
    await expect(finalize(owner, deckId, {})).rejects.toThrow('chưa có câu hỏi hợp lệ');
  });

  it('succeeds directly when everything is fine', async () => {
    const userId = await makeUser();
    const deckId = await makeDeck(userId);
    expect(await finalize(userId, deckId, {})).toEqual({ questionCount: 7, excluded: 0 });
  });
});

describe('setChapterVerifiedFor', () => {
  it('toggles the flag only for the owner', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const deckId = await makeDeck(owner);
    const [c1] = (await loadReviewData(deckId)).chapters;
    await setChapterVerifiedFor(owner, deckId, c1.id, true);
    expect((await db.select().from(chapters).where(eq(chapters.id, c1.id)))[0].verified).toBe(true);
    await expect(setChapterVerifiedFor(other, deckId, c1.id, false)).rejects.toThrow('Không tìm thấy bộ đề');
  });
});
