import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { ActionError } from '@/lib/action-error';
import { db, type Tx } from '@/lib/db';
import { chapters, decks, questions } from '@/lib/db/schema';
import type { RChapter, RQuestion, ReviewData } from '@/lib/review/types';
import { finalizeSchema, reviewPatchSchema, type ReviewPatchInput } from '@/lib/validation/review';
import { assertDeckOwner, recomputeDeckIssues } from './deck-service';

const INSERT_CHUNK = 200;
const hasError = (issues: { severity: string }[]) => issues.some((i) => i.severity === 'error');

/** Loads the whole deck (with source blocks) in the shape the review screen edits. */
export async function loadReviewData(deckId: string): Promise<ReviewData> {
  const chapterRows = await db
    .select()
    .from(chapters)
    .where(eq(chapters.deckId, deckId))
    .orderBy(asc(chapters.orderIndex));
  const questionRows = await db
    .select()
    .from(questions)
    .where(eq(questions.deckId, deckId))
    .orderBy(asc(questions.orderIndex));

  const result: ReviewData = {
    chapters: chapterRows.map(
      (c): RChapter => ({
        id: c.id,
        title: c.title,
        orderIndex: c.orderIndex,
        verified: c.verified,
        expectedCount: c.expectedCount,
        detectedFrom: c.detectedFrom,
      }),
    ),
    questions: Object.fromEntries(chapterRows.map((c) => [c.id, [] as RQuestion[]])),
  };
  for (const r of questionRows) {
    result.questions[r.chapterId]?.push({
      id: r.id,
      chapterId: r.chapterId,
      orderIndex: r.orderIndex,
      originalNumber: r.originalNumber,
      stem: r.stem,
      options: r.options,
      correctKeys: r.correctKeys,
      noShuffle: r.noShuffle,
      confidence: r.confidence,
      detectionReason: r.detectionReason ?? '',
      issues: r.issues,
      source: r.source,
      sourceFile: r.sourceFile,
      editedByUser: r.editedByUser,
      excluded: r.excluded,
    });
  }
  return result;
}

/** Updates {chapterId, orderIndex} of many questions in one statement. */
async function bulkReorder(
  tx: Tx,
  deckId: string,
  rows: { id: string; chapterId?: string; orderIndex?: number }[],
) {
  if (rows.length === 0) return;
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    const chunk = rows.slice(i, i + INSERT_CHUNK);
    const values = sql.join(
      chunk.map(
        (r) =>
          sql`(${r.id}::uuid, ${r.chapterId ?? null}::uuid, ${r.orderIndex ?? null}::int)`,
      ),
      sql`, `,
    );
    await tx.execute(sql`
      update ${questions} as q
      set chapter_id = coalesce(v.chapter_id, q.chapter_id),
          order_index = coalesce(v.order_index, q.order_index),
          updated_at = now()
      from (values ${values}) as v(id, chapter_id, order_index)
      where q.id = v.id and q.deck_id = ${deckId}::uuid
    `);
  }
}

/** Applies an edit patch from the review screen, then recomputes the stored issues. */
export async function applyReviewPatch(
  userId: string,
  deckId: string,
  raw: unknown,
  opts: { asAdmin?: boolean } = {},
) {
  const patch: ReviewPatchInput = reviewPatchSchema.parse(raw);
  const deck = await assertDeckOwner(userId, deckId, opts);

  await db.transaction(async (tx) => {
    const chapterIds = new Set(
      (await tx.select({ id: chapters.id }).from(chapters).where(eq(chapters.deckId, deck.id))).map((r) => r.id),
    );
    const questionIds = new Set(
      (await tx.select({ id: questions.id }).from(questions).where(eq(questions.deckId, deck.id))).map((r) => r.id),
    );

    for (const c of patch.createdChapters) {
      if (chapterIds.has(c.id)) throw new ActionError('Chương đã tồn tại.');
      await tx.insert(chapters).values({ ...c, deckId: deck.id });
      chapterIds.add(c.id);
    }

    for (const { id, ...delta } of patch.updatedChapters) {
      if (!chapterIds.has(id)) throw new ActionError('Không tìm thấy chương cần cập nhật.');
      if (Object.keys(delta).length > 0) {
        await tx.update(chapters).set(delta).where(and(eq(chapters.id, id), eq(chapters.deckId, deck.id)));
      }
    }

    for (let i = 0; i < patch.createdQuestions.length; i += INSERT_CHUNK) {
      const chunk = patch.createdQuestions.slice(i, i + INSERT_CHUNK);
      for (const q of chunk) {
        if (questionIds.has(q.id)) throw new ActionError('Câu hỏi đã tồn tại.');
        if (!chapterIds.has(q.chapterId)) throw new ActionError('Chương của câu hỏi không tồn tại.');
      }
      await tx.insert(questions).values(
        chunk.map((q) => ({ ...q, deckId: deck.id, detectionReason: q.detectionReason || null, issues: [] })),
      );
      for (const q of chunk) questionIds.add(q.id);
    }

    const reorderOnly: { id: string; chapterId?: string; orderIndex?: number }[] = [];
    for (const { id, ...delta } of patch.updatedQuestions) {
      if (!questionIds.has(id)) throw new ActionError('Không tìm thấy câu hỏi cần cập nhật.');
      if (delta.chapterId && !chapterIds.has(delta.chapterId)) {
        throw new ActionError('Chương đích không tồn tại.');
      }
      const keys = Object.keys(delta);
      if (keys.length === 0) continue;
      if (keys.every((k) => k === 'chapterId' || k === 'orderIndex')) {
        reorderOnly.push({ id, chapterId: delta.chapterId, orderIndex: delta.orderIndex });
        continue;
      }
      const { detectionReason, ...rest } = delta;
      await tx
        .update(questions)
        .set({ ...rest, ...(detectionReason !== undefined ? { detectionReason: detectionReason || null } : {}) })
        .where(and(eq(questions.id, id), eq(questions.deckId, deck.id)));
    }
    await bulkReorder(tx, deck.id, reorderOnly);

    for (let i = 0; i < patch.deletedQuestionIds.length; i += INSERT_CHUNK) {
      const chunk = patch.deletedQuestionIds.slice(i, i + INSERT_CHUNK);
      await tx.delete(questions).where(and(inArray(questions.id, chunk), eq(questions.deckId, deck.id)));
    }
    if (patch.deletedChapterIds.length > 0) {
      await tx
        .delete(chapters)
        .where(and(inArray(chapters.id, patch.deletedChapterIds), eq(chapters.deckId, deck.id)));
    }
  });

  await recomputeDeckIssues(deck.id);
  const [{ n }] = await db
    .select({ n: count() })
    .from(questions)
    .where(and(eq(questions.deckId, deck.id), eq(questions.excluded, false)));
  await db.update(decks).set({ questionCount: Number(n), updatedAt: new Date() }).where(eq(decks.id, deck.id));
  return { questionCount: Number(n) };
}

export async function setChapterVerifiedFor(
  userId: string,
  deckId: string,
  chapterId: string,
  verified: boolean,
  opts: { asAdmin?: boolean } = {},
) {
  const deck = await assertDeckOwner(userId, deckId, opts);
  await db
    .update(chapters)
    .set({ verified })
    .where(and(eq(chapters.id, chapterId), eq(chapters.deckId, deck.id)));
}

/** Marks a deck as ready. Refuses while questions still have errors unless they are excluded. */
export async function finalize(
  userId: string,
  deckId: string,
  raw: unknown,
  opts: { asAdmin?: boolean } = {},
) {
  const { excludeErrored } = finalizeSchema.parse(raw ?? {});
  const deck = await assertDeckOwner(userId, deckId, opts);
  await recomputeDeckIssues(deck.id);

  const rows = await db
    .select({ id: questions.id, issues: questions.issues })
    .from(questions)
    .where(and(eq(questions.deckId, deck.id), eq(questions.excluded, false)));
  const bad = rows.filter((r) => hasError(r.issues)).map((r) => r.id);

  if (bad.length > 0 && !excludeErrored) {
    throw new ActionError(`Còn ${bad.length} câu lỗi chưa xử lý. Hãy sửa hoặc chọn "Bỏ qua các câu lỗi".`);
  }
  if (rows.length - bad.length <= 0) {
    throw new ActionError('Bộ đề chưa có câu hỏi hợp lệ nào để học.');
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < bad.length; i += INSERT_CHUNK) {
      await tx
        .update(questions)
        .set({ excluded: true })
        .where(inArray(questions.id, bad.slice(i, i + INSERT_CHUNK)));
    }
    await tx
      .update(decks)
      .set({ status: 'ready', questionCount: rows.length - bad.length, updatedAt: new Date() })
      .where(eq(decks.id, deck.id));
  });
  return { questionCount: rows.length - bad.length, excluded: bad.length };
}
