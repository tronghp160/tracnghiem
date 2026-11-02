// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(),
  isAdminUser: () => false,
  isBanned: () => false,
}));

import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { chapters, decks, importLogs, questions } from '@/lib/db/schema';
import { parseDocx } from '@/lib/parser';
import { setSetting } from '@/lib/settings';
import { ActionError } from '@/lib/action-error';
import {
  abortDraft,
  appendBatch,
  assertDeckOwner,
  createDraft,
  loadDeckForValidation,
  logImportFailure,
  recomputeDeckIssues,
} from './deck-service';
import { draftInput, fakeChapter, makeUser, setupTestDb, toBatch } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

describe('createDraft', () => {
  it('creates a draft deck with chapters, questions and an import log', async () => {
    const userId = await makeUser();
    const { deckId, questionCount } = await createDraft(userId, draftInput({ chapters: [fakeChapter(0, 3), fakeChapter(1, 2)] }));
    expect(questionCount).toBe(5);

    const deck = await assertDeckOwner(userId, deckId);
    expect(deck).toMatchObject({ title: 'Bộ đề thử', status: 'draft', questionCount: 5, subject: 'Triết học Mác–Lênin' });
    const chs = await db.select().from(chapters).where(eq(chapters.deckId, deckId)).orderBy(chapters.orderIndex);
    expect(chs.map((c) => c.title)).toEqual(['Chương 1', 'Chương 2']);
    const qs = await db.select().from(questions).where(eq(questions.chapterId, chs[0].id)).orderBy(questions.orderIndex);
    expect(qs.map((q) => [q.orderIndex, q.originalNumber])).toEqual([[0, 1], [1, 2], [2, 3]]);
    expect(qs[0].options).toHaveLength(4);
    expect(qs[0].source?.lines).toHaveLength(1);

    const [log] = await db.select().from(importLogs).where(eq(importLogs.deckId, deckId));
    expect(log).toMatchObject({ success: true, userId, fileNames: ['test.docx'] });
    expect(log.stats).toMatchObject({ questions: 5, markingMethod: 'tô nền (highlight) màu vàng' });
  });

  it('rejects invalid input with a validation error', async () => {
    const userId = await makeUser();
    await expect(createDraft(userId, { ...draftInput(), title: '   ' })).rejects.toThrow();
    const bad = draftInput();
    bad.chapters[0].questions[0].options = Array.from({ length: 9 }, () => ({ key: 'A', text: 'x' }));
    await expect(createDraft(userId, bad)).rejects.toThrow();
    const longStem = draftInput();
    longStem.chapters[0].questions[0].stem = 'x'.repeat(5001);
    await expect(createDraft(userId, longStem)).rejects.toThrow();
  });

  it('enforces the deck and question limits from app_settings', async () => {
    const userId = await makeUser();
    await setSetting('max_questions_per_deck', 4);
    await expect(createDraft(userId, draftInput({ chapters: [fakeChapter(0, 5)] }))).rejects.toThrow(/giới hạn 4 câu/);
    await setSetting('max_questions_per_deck', 3000);

    await setSetting('max_decks_per_user', 2);
    await createDraft(userId, draftInput());
    await createDraft(userId, draftInput());
    const err = await createDraft(userId, draftInput()).catch((e) => e);
    expect(err).toBeInstanceOf(ActionError);
    expect(err.message).toContain('giới hạn 2 bộ đề');
    await setSetting('max_decks_per_user', 30);
  });
});

describe('appendBatch', () => {
  it('appends in several batches, continuing question order inside a chapter', async () => {
    const userId = await makeUser();
    const { deckId } = await createDraft(
      userId,
      draftInput({ chapters: [fakeChapter(0, 3, 1)], totalQuestions: 7, final: false }),
    );
    await appendBatch(userId, deckId, { chapters: [fakeChapter(0, 2, 4), fakeChapter(1, 2, 1)], final: true });

    const deck = await assertDeckOwner(userId, deckId);
    expect(deck.questionCount).toBe(7);
    const loaded = await loadDeckForValidation(deckId);
    expect(loaded.map((c) => c.questions.map((q) => q.originalNumber))).toEqual([[1, 2, 3, 4, 5], [1, 2]]);
    const orders = await db.select({ o: questions.orderIndex }).from(questions).where(eq(questions.deckId, deckId));
    expect(orders.map((x) => x.o).sort((a, b) => a - b)).toEqual([0, 0, 1, 1, 2, 3, 4]);
  });

  it('refuses other users, unknown decks, finished decks and over-limit batches', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const { deckId } = await createDraft(owner, draftInput({ final: false }));
    await expect(appendBatch(other, deckId, { chapters: [fakeChapter(0, 1, 9)], final: true })).rejects.toThrow('Không tìm thấy bộ đề');
    await expect(appendBatch(owner, 'not-a-uuid', { chapters: [fakeChapter(0, 1)], final: true })).rejects.toThrow('Không tìm thấy bộ đề');

    await setSetting('max_questions_per_deck', 4);
    await expect(appendBatch(owner, deckId, { chapters: [fakeChapter(0, 5, 9)], final: true })).rejects.toThrow(/giới hạn 4 câu/);
    await setSetting('max_questions_per_deck', 3000);

    await db.update(decks).set({ status: 'ready' }).where(eq(decks.id, deckId));
    await expect(appendBatch(owner, deckId, { chapters: [fakeChapter(0, 1, 9)], final: true })).rejects.toThrow('đã hoàn tất');
  });
});

describe('abortDraft / logImportFailure', () => {
  it('deletes the draft (cascade) and marks the import as failed', async () => {
    const userId = await makeUser();
    const { deckId } = await createDraft(userId, draftInput());
    await abortDraft(userId, deckId, 'mất mạng');
    expect(await db.select().from(decks).where(eq(decks.id, deckId))).toHaveLength(0);
    expect(await db.select().from(questions).where(eq(questions.deckId, deckId))).toHaveLength(0);
    const [log] = await db.select().from(importLogs).where(eq(importLogs.deckId, deckId));
    expect(log).toMatchObject({ success: false, errorMessage: 'mất mạng' });
  });

  it('stores failed parses without any content', async () => {
    const userId = await makeUser();
    await logImportFailure(userId, { fileNames: ['hong.docx'], errorMessage: 'File không phải .docx', durationMs: 12 });
    const rows = await db.select().from(importLogs).where(eq(importLogs.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ success: false, deckId: null, fileNames: ['hong.docx'] });
  });
});

describe('recomputeDeckIssues', () => {
  it('stores server-side issues (duplicates across batches, numbering)', async () => {
    const userId = await makeUser();
    const dup = fakeChapter(0, 2, 1);
    const second = fakeChapter(0, 1, 5); // gap 2 → 5
    second.questions[0].stem = dup.questions[0].stem; // duplicate of question 1
    const { deckId } = await createDraft(userId, draftInput({ chapters: [dup], totalQuestions: 3, final: false }));
    await appendBatch(userId, deckId, { chapters: [second], final: true });

    const loaded = await loadDeckForValidation(deckId);
    const issues = loaded[0].questions.map((q) => q.issues.map((i) => i.code));
    expect(issues[0]).toEqual([]);
    expect(issues[2]).toEqual(['NUMBER_GAP', 'DUPLICATE_QUESTION']);
    // idempotent
    await recomputeDeckIssues(deckId);
    const again = await loadDeckForValidation(deckId);
    expect(again[0].questions.map((q) => q.issues.map((i) => i.code))).toEqual(issues);
  });
});

describe('end to end with a parsed fixture', () => {
  it('saves a real parse result and reads it back unchanged', async () => {
    const file = path.join(process.cwd(), 'fixtures', 'generated', '13-problems.docx');
    const result = await parseDocx(new Uint8Array(fs.readFileSync(file)), { fileName: '13-problems.docx' });
    const userId = await makeUser();
    const { deckId, questionCount } = await createDraft(
      userId,
      draftInput({
        title: '13-problems',
        chapters: toBatch(result.chapters),
        totalQuestions: result.summary.totalQuestions,
        parseSummary: result.summary,
      }),
    );
    expect(questionCount).toBe(16);
    const loaded = await loadDeckForValidation(deckId);
    const codes = (n: number) => loaded[0].questions.find((q) => q.originalNumber === n)!.issues.map((i) => i.code);
    expect(codes(3)).toEqual(['NO_ANSWER']);
    expect(codes(5)).toEqual(['MULTIPLE_ANSWERS', 'NO_ANSWER']);
    expect(codes(14)).toContain('NUMBER_GAP');
    expect(codes(16)).toContain('DUPLICATE_QUESTION');
  });
});
