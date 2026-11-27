import { and, asc, count, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ActionError } from '@/lib/action-error';
import { db, type Tx } from '@/lib/db';
import { chapters, decks, importLogs, questions, studySessions, userQuestionStats } from '@/lib/db/schema';
import { MANUAL_REASON, revalidate, type ParsedChapter, type ParsedQuestion } from '@/lib/parser';
import { normalizeForCompare } from '@/lib/parser/normalize';
import { getSetting } from '@/lib/settings';
import {
  appendBatchSchema,
  createDraftSchema,
  importFailureSchema,
  type AppendBatchInput,
  type ChapterBatchInput,
  type CreateDraftInput,
} from '@/lib/validation/deck';

const INSERT_CHUNK = 200;
const uuid = z.string().uuid();

export function parseDeckId(deckId: unknown): string {
  const r = uuid.safeParse(deckId);
  if (!r.success) throw new ActionError('Không tìm thấy bộ đề.');
  return r.data;
}

/** Loads a deck owned by the user (or any deck when `opts.asAdmin` is true), or throws a friendly error. */
export async function assertDeckOwner(userId: string, deckId: string, opts: { asAdmin?: boolean } = {}) {
  const id = parseDeckId(deckId);
  const where = opts.asAdmin ? eq(decks.id, id) : and(eq(decks.id, id), eq(decks.ownerId, userId));
  const [deck] = await db.select().from(decks).where(where).limit(1);
  if (!deck) throw new ActionError('Không tìm thấy bộ đề.');
  return deck;
}

async function insertBatch(tx: Tx, deckId: string, batch: ChapterBatchInput[]): Promise<number> {
  const existing = await tx
    .select({ id: chapters.id, orderIndex: chapters.orderIndex })
    .from(chapters)
    .where(eq(chapters.deckId, deckId));
  const byIndex = new Map(existing.map((c) => [c.orderIndex, c.id]));

  let inserted = 0;
  for (const ch of batch) {
    let chapterId = byIndex.get(ch.chapterIndex);
    if (!chapterId) {
      const [row] = await tx
        .insert(chapters)
        .values({
          deckId,
          title: ch.title,
          orderIndex: ch.chapterIndex,
          expectedCount: ch.expectedCount,
          detectedFrom: ch.detectedFrom,
        })
        .returning({ id: chapters.id });
      chapterId = row.id;
      byIndex.set(ch.chapterIndex, chapterId);
    }
    if (ch.questions.length === 0) continue;

    const [{ next }] = await tx
      .select({ next: sql<number>`coalesce(max(${questions.orderIndex}), -1) + 1` })
      .from(questions)
      .where(eq(questions.chapterId, chapterId));
    const start = Number(next);

    const rows = ch.questions.map((q, i) => ({
      deckId,
      chapterId: chapterId as string,
      orderIndex: start + i,
      originalNumber: q.originalNumber,
      stem: q.stem,
      options: q.options,
      correctKeys: q.correctKeys,
      noShuffle: q.noShuffle,
      confidence: q.confidence,
      detectionReason: q.detectionReason || null,
      issues: q.issues,
      source: q.source ?? null,
      sourceFile: q.sourceFile ?? null,
    }));
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
      await tx.insert(questions).values(rows.slice(i, i + INSERT_CHUNK));
    }
    inserted += rows.length;
  }
  return inserted;
}

async function countQuestions(deckId: string): Promise<number> {
  const [r] = await db.select({ n: count() }).from(questions).where(eq(questions.deckId, deckId));
  return Number(r.n);
}

function importStats(input: CreateDraftInput) {
  const s = input.parseSummary;
  return {
    chapters: s.totalChapters,
    questions: s.totalQuestions,
    issueCounts: s.issueCounts,
    markingMethod: s.markingMethod.label ?? s.markingMethod.feature,
    coverage: s.markingMethod.coverage,
  };
}

/** Creates the draft deck (+ first batch of questions). With `final: true` issues are recomputed. */
export async function createDraft(userId: string, raw: unknown) {
  const input = createDraftSchema.parse(raw);
  const [maxDecks, maxQuestions] = await Promise.all([
    getSetting('max_decks_per_user'),
    getSetting('max_questions_per_deck'),
  ]);

  const [{ n: deckCount }] = await db.select({ n: count() }).from(decks).where(eq(decks.ownerId, userId));
  if (Number(deckCount) >= maxDecks + (input.forReplace ? 1 : 0)) {
    throw new ActionError(`Bạn đã đạt giới hạn ${maxDecks} bộ đề. Hãy xoá bớt bộ đề cũ rồi thử lại.`);
  }
  if (input.totalQuestions > maxQuestions) {
    throw new ActionError(
      `Bộ đề có ${input.totalQuestions} câu, vượt quá giới hạn ${maxQuestions} câu cho mỗi bộ đề. Hãy tách thành nhiều file.`,
    );
  }

  const deckId = await db.transaction(async (tx) => {
    const [deck] = await tx
      .insert(decks)
      .values({
        ownerId: userId,
        title: input.title,
        subject: input.subject || null,
        sourceFiles: input.sourceFiles,
        parseSummary: input.parseSummary,
        status: 'draft',
      })
      .returning({ id: decks.id });
    const inserted = await insertBatch(tx, deck.id, input.chapters);
    await tx.update(decks).set({ questionCount: inserted }).where(eq(decks.id, deck.id));
    await tx.insert(importLogs).values({
      userId,
      deckId: deck.id,
      fileNames: input.sourceFiles.map((f) => f.name),
      success: true,
      durationMs: Math.round(input.parseSummary.durationMs),
      stats: importStats(input),
    });
    return deck.id;
  });

  if (input.final) await recomputeDeckIssues(deckId);
  return { deckId, questionCount: await countQuestions(deckId) };
}

/** Appends one more batch of questions to a deck that is still being imported. */
export async function appendBatch(userId: string, deckId: string, raw: unknown) {
  const input: AppendBatchInput = appendBatchSchema.parse(raw);
  const deck = await assertDeckOwner(userId, deckId);
  if (deck.status !== 'draft') throw new ActionError('Bộ đề này đã hoàn tất, không thể thêm câu hỏi nữa.');

  const maxQuestions = await getSetting('max_questions_per_deck');
  const incoming = input.chapters.reduce((n, c) => n + c.questions.length, 0);
  const current = await countQuestions(deck.id);
  if (current + incoming > maxQuestions) {
    throw new ActionError(`Bộ đề vượt quá giới hạn ${maxQuestions} câu.`);
  }

  await db.transaction(async (tx) => {
    const inserted = await insertBatch(tx, deck.id, input.chapters);
    await tx
      .update(decks)
      .set({ questionCount: current + inserted })
      .where(eq(decks.id, deck.id));
  });

  if (input.final) await recomputeDeckIssues(deck.id);
  return { questionCount: current + incoming };
}

/** Removes a half-imported deck and marks the import as failed. */
export async function abortDraft(userId: string, deckId: string, errorMessage: string) {
  const deck = await assertDeckOwner(userId, deckId);
  if (deck.status !== 'draft') throw new ActionError('Chỉ huỷ được bộ đề đang nhập dở.');
  await db.transaction(async (tx) => {
    await tx
      .update(importLogs)
      .set({ success: false, errorMessage: errorMessage.slice(0, 500) })
      .where(eq(importLogs.deckId, deck.id));
    await tx.delete(decks).where(eq(decks.id, deck.id));
  });
}

export async function logImportFailure(userId: string, raw: unknown) {
  const input = importFailureSchema.parse(raw);
  await db.insert(importLogs).values({
    userId,
    fileNames: input.fileNames,
    success: false,
    durationMs: Math.round(input.durationMs),
    errorMessage: input.errorMessage,
  });
}

// ---------------------------------------------------------------------------------------
// Issues
// ---------------------------------------------------------------------------------------

/** Builds ParsedChapter[] from DB rows (without the heavy `source` column). */
export async function loadDeckForValidation(deckId: string) {
  const chapterRows = await db
    .select()
    .from(chapters)
    .where(eq(chapters.deckId, deckId))
    .orderBy(asc(chapters.orderIndex));
  const questionRows = await db
    .select({
      id: questions.id,
      chapterId: questions.chapterId,
      orderIndex: questions.orderIndex,
      originalNumber: questions.originalNumber,
      stem: questions.stem,
      options: questions.options,
      correctKeys: questions.correctKeys,
      confidence: questions.confidence,
      detectionReason: questions.detectionReason,
      issues: questions.issues,
      noShuffle: questions.noShuffle,
      sourceFile: questions.sourceFile,
    })
    .from(questions)
    .where(eq(questions.deckId, deckId))
    .orderBy(asc(questions.orderIndex));

  const parsed: ParsedChapter[] = chapterRows.map((c) => ({
    tempId: c.id,
    title: c.title,
    detectedFrom: c.detectedFrom as ParsedChapter['detectedFrom'],
    expectedCount: c.expectedCount,
    issues:
      c.detectedFrom === 'numberRestart'
        ? [
            {
              code: 'AUTO_CHAPTER',
              severity: 'info',
              message:
                'Không tìm thấy tiêu đề chương; đã tự chia theo chỗ số câu bắt đầu lại từ 1. Hãy kiểm tra và đổi tên chương.',
            },
          ]
        : [],
    questions: [],
  }));
  const byId = new Map(parsed.map((c) => [c.tempId, c]));
  for (const r of questionRows) {
    const ch = byId.get(r.chapterId);
    if (!ch) continue;
    const q: ParsedQuestion = {
      tempId: r.id,
      originalNumber: r.originalNumber,
      stem: r.stem,
      options: r.options.map((o) => ({ key: o.key, text: o.text, features: {}, featureValues: {} })),
      correctKeys: r.correctKeys,
      confidence: r.confidence,
      detectionReason: r.detectionReason ?? '',
      issues: r.issues,
      noShuffle: r.noShuffle,
      source: { lines: [] },
      sourceFile: r.sourceFile ?? '',
    };
    ch.questions.push(q);
  }
  return parsed;
}

/** Recomputes derived issues for a whole deck and stores the rows that changed. */
export async function recomputeDeckIssues(deckId: string): Promise<void> {
  const before = await loadDeckForValidation(deckId);
  const after = revalidate(before);
  const changed: { id: string; issues: ParsedQuestion['issues'] }[] = [];
  after.forEach((ch, ci) => {
    ch.questions.forEach((q, qi) => {
      if (JSON.stringify(q.issues) !== JSON.stringify(before[ci].questions[qi].issues)) {
        changed.push({ id: q.tempId, issues: q.issues });
      }
    });
  });
  if (changed.length === 0) return;
  await db.transaction(async (tx) => {
    for (const c of changed) {
      await tx.update(questions).set({ issues: c.issues }).where(eq(questions.id, c.id));
    }
  });
}

export { MANUAL_REASON };

// ---------------------------------------------------------------------------------------
// replace content ("Thay bằng file mới")
// ---------------------------------------------------------------------------------------

/**
 * Replaces the questions of `targetId` with those of the freshly imported draft deck `sourceId`.
 * Study statistics (and ★) of questions whose text did not change are carried over; old sessions are removed.
 * The target becomes a draft again so the new content gets reviewed.
 */
export async function replaceDeckContent(userId: string, targetId: string, sourceId: string) {
  const target = await assertDeckOwner(userId, targetId);
  const source = await assertDeckOwner(userId, sourceId);
  if (target.id === source.id) throw new ActionError('Hai bộ đề trùng nhau.');
  if (source.status !== 'draft') throw new ActionError('Bộ đề nguồn phải là bản nháp vừa nhập.');

  const [oldQs, newQs] = await Promise.all([
    db.select({ id: questions.id, stem: questions.stem }).from(questions).where(eq(questions.deckId, target.id)),
    db.select({ id: questions.id, stem: questions.stem }).from(questions).where(eq(questions.deckId, source.id)),
  ]);
  const pool = new Map<string, string[]>();
  for (const q of oldQs) {
    const key = normalizeForCompare(q.stem);
    if (key.length < 12) continue;
    const list = pool.get(key);
    if (list) list.push(q.id);
    else pool.set(key, [q.id]);
  }
  const pairs: { oldId: string; newId: string }[] = [];
  for (const q of newQs) {
    const key = normalizeForCompare(q.stem);
    const list = key.length >= 12 ? pool.get(key) : undefined;
    const oldId = list?.shift();
    if (oldId) pairs.push({ oldId, newId: q.id });
  }

  await db.transaction(async (tx) => {
    // carry statistics over to the matching new questions
    for (let i = 0; i < pairs.length; i += INSERT_CHUNK) {
      const chunk = pairs.slice(i, i + INSERT_CHUNK);
      const values = sql.join(chunk.map((p) => sql`(${p.oldId}::uuid, ${p.newId}::uuid)`), sql`, `);
      await tx.execute(sql`
        update ${userQuestionStats} as s
        set question_id = v.new_id, deck_id = ${target.id}::uuid
        from (values ${values}) as v(old_id, new_id)
        where s.question_id = v.old_id and s.user_id = ${userId}
      `);
    }
    await tx.delete(studySessions).where(eq(studySessions.deckId, target.id));
    await tx.delete(chapters).where(eq(chapters.deckId, target.id)); // cascades the old questions
    await tx.update(chapters).set({ deckId: target.id }).where(eq(chapters.deckId, source.id));
    await tx.update(questions).set({ deckId: target.id }).where(eq(questions.deckId, source.id));
    await tx.update(importLogs).set({ deckId: target.id }).where(eq(importLogs.deckId, source.id));
    await tx
      .update(decks)
      .set({
        status: 'draft',
        parseSummary: source.parseSummary,
        sourceFiles: source.sourceFiles,
        questionCount: source.questionCount,
        updatedAt: new Date(),
      })
      .where(eq(decks.id, target.id));
    await tx.delete(decks).where(eq(decks.id, source.id));
  });
  await recomputeDeckIssues(target.id);
  return { matched: pairs.length, total: newQs.length };
}
