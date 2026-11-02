import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ActionError } from '@/lib/action-error';
import { db } from '@/lib/db';
import {
  chapters,
  decks,
  questionReports,
  questions,
  sessionAnswers,
  studySessions,
  userQuestionStats,
} from '@/lib/db/schema';
import { MANUAL_REASON } from '@/lib/parser';
import { recomputeDeckIssues } from './deck-service';

const uuid = z.string().uuid();
const letter = z.string().regex(/^[A-H]$/);

async function loadQuestion(questionId: string) {
  if (!uuid.safeParse(questionId).success) throw new ActionError('Không tìm thấy câu hỏi.');
  const [row] = await db
    .select({
      id: questions.id,
      deckId: questions.deckId,
      options: questions.options,
      ownerId: decks.ownerId,
      visibility: decks.visibility,
    })
    .from(questions)
    .innerJoin(decks, eq(decks.id, questions.deckId))
    .where(eq(questions.id, questionId))
    .limit(1);
  if (!row) throw new ActionError('Không tìm thấy câu hỏi.');
  return row;
}

/**
 * Re-grades every finished (or practice) answer the user gave to a question after its answer key changed,
 * then rebuilds the aggregated stats of that question and the score of the affected sessions.
 */
export async function regradeQuestion(questionId: string, correctKeys: string[]) {
  await db.transaction(async (tx) => {
    const keys = sql`array[${sql.join(correctKeys.map((k) => sql`${k}`), sql`, `)}]::text[]`;
    await tx.execute(sql`
      update ${sessionAnswers} as sa
      set is_correct = (sa.chosen_key = any(${keys}))
      from ${studySessions} as s
      where sa.session_id = s.id
        and sa.question_id = ${questionId}::uuid
        and sa.chosen_key is not null
        and (s.finished_at is not null or s.mode <> 'exam')
    `);
    await tx.execute(sql`
      update ${studySessions} as s
      set correct_count = (select count(*) from ${sessionAnswers} sa where sa.session_id = s.id and sa.is_correct)
      where s.finished_at is not null
        and s.id in (select session_id from ${sessionAnswers} where question_id = ${questionId}::uuid)
    `);
    const perUser = (await tx.execute(sql`
      select s.user_id as user_id, count(*)::int as answered,
             (count(*) filter (where sa.is_correct))::int as correct,
             (array_agg(sa.is_correct order by sa.answered_at desc))[1] as last_result
      from ${sessionAnswers} sa
      join ${studySessions} s on s.id = sa.session_id
      where sa.question_id = ${questionId}::uuid
        and sa.chosen_key is not null
        and (s.finished_at is not null or s.mode <> 'exam')
      group by s.user_id
    `)).rows as { user_id: string; answered: number; correct: number; last_result: boolean | null }[];
    for (const agg of perUser) {
      await tx
        .update(userQuestionStats)
        .set({ timesAnswered: agg.answered, timesCorrect: agg.correct, lastResult: agg.last_result })
        .where(and(eq(userQuestionStats.userId, agg.user_id), eq(userQuestionStats.questionId, questionId)));
    }
  });
}

/** Owner fixes the answer key of one question right from the study / results screen. */
export async function quickFixAnswer(
  userId: string,
  questionId: string,
  rawKeys: unknown,
  opts: { asAdmin?: boolean } = {},
) {
  const keys = z.array(letter).min(1, 'Hãy chọn ít nhất một đáp án đúng.').max(8).parse(rawKeys);
  const q = await loadQuestion(questionId);
  if (q.ownerId !== userId && !opts.asAdmin) throw new ActionError('Chỉ chủ bộ đề mới sửa được đáp án.');
  const unique = [...new Set(keys)].sort();
  if (!unique.every((k) => q.options.some((o) => o.key === k))) {
    throw new ActionError('Đáp án không nằm trong các phương án của câu này.');
  }
  await db
    .update(questions)
    .set({
      correctKeys: unique,
      confidence: 'high',
      detectionReason: MANUAL_REASON,
      editedByUser: true,
      excluded: false,
    })
    .where(eq(questions.id, questionId));
  await recomputeDeckIssues(q.deckId);
  await regradeQuestion(questionId, unique);
  return { correctKeys: unique };
}

export const REPORT_REASONS = ['wrong_answer', 'typo', 'wrong_chapter', 'duplicate', 'other'] as const;
export const REASON_LABEL: Record<(typeof REPORT_REASONS)[number], string> = {
  wrong_answer: 'Sai đáp án',
  typo: 'Lỗi chính tả',
  wrong_chapter: 'Sai chương',
  duplicate: 'Trùng câu',
  other: 'Khác',
};

const reportSchema = z.object({
  questionId: uuid,
  reason: z.enum(REPORT_REASONS),
  note: z.string().trim().max(1000).optional(),
});

/** Reports a problem in someone else's PUBLIC deck (owners fix their own questions directly). */
export async function createReport(userId: string, raw: unknown) {
  const input = reportSchema.parse(raw);
  const q = await loadQuestion(input.questionId);
  if (q.ownerId === userId) {
    throw new ActionError('Đây là bộ đề của bạn — hãy sửa trực tiếp thay vì báo lỗi.');
  }
  if (q.visibility !== 'public') throw new ActionError('Không tìm thấy câu hỏi.');

  const [existing] = await db
    .select({ id: questionReports.id })
    .from(questionReports)
    .where(
      and(
        eq(questionReports.questionId, input.questionId),
        eq(questionReports.reporterId, userId),
        eq(questionReports.reason, input.reason),
        eq(questionReports.status, 'open'),
      ),
    )
    .limit(1);
  if (existing) return { reportId: existing.id, duplicate: true };

  const [row] = await db
    .insert(questionReports)
    .values({ questionId: input.questionId, deckId: q.deckId, reporterId: userId, reason: input.reason, note: input.note || null })
    .returning({ id: questionReports.id });
  return { reportId: row.id, duplicate: false };
}

export interface ReportListItem {
  id: string;
  reason: (typeof REPORT_REASONS)[number];
  note: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: Date;
  deckId: string;
  deckTitle: string;
  questionId: string;
  originalNumber: number | null;
  stem: string;
  chapterTitle: string;
}

/** Reports other people filed against the user's decks (open first). */
export async function listReportsForOwner(userId: string, status?: 'open' | 'resolved' | 'dismissed'): Promise<ReportListItem[]> {
  const conditions = [eq(decks.ownerId, userId)];
  if (status) conditions.push(eq(questionReports.status, status));
  return db
    .select({
      id: questionReports.id,
      reason: questionReports.reason,
      note: questionReports.note,
      status: questionReports.status,
      createdAt: questionReports.createdAt,
      deckId: decks.id,
      deckTitle: decks.title,
      questionId: questions.id,
      originalNumber: questions.originalNumber,
      stem: questions.stem,
      chapterTitle: chapters.title,
    })
    .from(questionReports)
    .innerJoin(questions, eq(questions.id, questionReports.questionId))
    .innerJoin(decks, eq(decks.id, questionReports.deckId))
    .innerJoin(chapters, eq(chapters.id, questions.chapterId))
    .where(and(...conditions))
    .orderBy(sql`(${questionReports.status} = 'open') desc`, desc(questionReports.createdAt))
    .limit(200);
}

export async function resolveReport(
  actor: { id: string; isAdmin: boolean },
  reportId: string,
  status: 'resolved' | 'dismissed',
) {
  if (!uuid.safeParse(reportId).success) throw new ActionError('Không tìm thấy báo lỗi.');
  const [row] = await db
    .select({ id: questionReports.id, ownerId: decks.ownerId })
    .from(questionReports)
    .innerJoin(decks, eq(decks.id, questionReports.deckId))
    .where(eq(questionReports.id, reportId))
    .limit(1);
  if (!row || (row.ownerId !== actor.id && !actor.isAdmin)) throw new ActionError('Không tìm thấy báo lỗi.');
  await db
    .update(questionReports)
    .set({ status, resolvedAt: new Date() })
    .where(inArray(questionReports.id, [reportId]));
  return { status };
}
