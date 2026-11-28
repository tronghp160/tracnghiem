import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ActionError } from '@/lib/action-error';
import { db, type Tx } from '@/lib/db';
import {
  chapters,
  decks,
  questions,
  sessionAnswers,
  studySessions,
  userQuestionStats,
} from '@/lib/db/schema';
import { applyOptionOrder, optionOrder, seededRandom, shuffle } from '@/lib/shuffle';
import { isAnswerCorrect, percent } from '@/lib/study/grading';
import { startSessionSchema, submitAnswerSchema, type SessionMode } from '@/lib/validation/study';
import { assertDeckOwner } from './deck-service';

const CHUNK = 200;
const uuid = z.string().uuid();

/** Questions that can actually be asked: not skipped, ≥ 2 options and a known answer. */
const studyable = sql`${questions.excluded} = false
  and cardinality(${questions.correctKeys}) > 0
  and jsonb_array_length(${questions.options}) >= 2`;

const PRACTICE_LIKE: SessionMode[] = ['practice', 'wrong_review', 'starred'];
export const isPracticeLike = (mode: SessionMode) => PRACTICE_LIKE.includes(mode);

async function ownedSession(userId: string, sessionId: string) {
  if (!uuid.safeParse(sessionId).success) throw new ActionError('Không tìm thấy phiên học.');
  const [s] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)))
    .limit(1);
  if (!s) throw new ActionError('Không tìm thấy phiên học.');
  return s;
}

// ---------------------------------------------------------------------------------------
// start
// ---------------------------------------------------------------------------------------

export async function startSession(userId: string, deckId: string, raw: unknown) {
  const cfg = startSessionSchema.parse(raw);
  const deck = await assertDeckOwner(userId, deckId);
  if (deck.status !== 'ready') {
    throw new ActionError('Hãy hoàn tất việc đối chiếu bộ đề trước khi học.');
  }

  // 1. candidate question ids in natural order (chapter order, then question order)
  let candidates: { id: string }[];
  if (cfg.fromSessionId) {
    const source = await ownedSession(userId, cfg.fromSessionId);
    if (source.deckId !== deck.id) throw new ActionError('Phiên cũ không thuộc bộ đề này.');
    const done = await db
      .select({ questionId: sessionAnswers.questionId })
      .from(sessionAnswers)
      .where(and(eq(sessionAnswers.sessionId, source.id), eq(sessionAnswers.isCorrect, true)));
    const correct = new Set(done.map((d) => d.questionId));
    const wanted = source.questionIds.filter((id) => !correct.has(id));
    candidates =
      wanted.length === 0
        ? []
        : await db
            .select({ id: questions.id })
            .from(questions)
            .innerJoin(chapters, eq(chapters.id, questions.chapterId))
            .where(and(inArray(questions.id, wanted), sql`${studyable}`))
            .orderBy(asc(chapters.orderIndex), asc(questions.orderIndex));
  } else if (cfg.questionIds && cfg.questionIds.length > 0) {
    const rows = await db
      .select({ id: questions.id })
      .from(questions)
      .innerJoin(chapters, eq(chapters.id, questions.chapterId))
      .where(and(eq(questions.deckId, deck.id), inArray(questions.id, cfg.questionIds), sql`${studyable}`))
      .orderBy(asc(chapters.orderIndex), asc(questions.orderIndex));
    const set = new Set(rows.map((r) => r.id));
    candidates = cfg.questionIds.filter((id) => set.has(id)).map((id) => ({ id }));
  } else {
    const conditions = [eq(questions.deckId, deck.id), sql`${studyable}`];
    if (cfg.chapterIds.length > 0) conditions.push(inArray(questions.chapterId, cfg.chapterIds));
    const base = db
      .select({ id: questions.id })
      .from(questions)
      .innerJoin(chapters, eq(chapters.id, questions.chapterId));
    if (cfg.mode === 'wrong_review' || cfg.mode === 'starred') {
      candidates = await base
        .innerJoin(
          userQuestionStats,
          and(eq(userQuestionStats.questionId, questions.id), eq(userQuestionStats.userId, userId)),
        )
        .where(
          and(
            ...conditions,
            cfg.mode === 'wrong_review'
              ? eq(userQuestionStats.lastResult, false)
              : eq(userQuestionStats.starred, true),
          ),
        )
        .orderBy(asc(chapters.orderIndex), asc(questions.orderIndex));
    } else {
      candidates = await base.where(and(...conditions)).orderBy(asc(chapters.orderIndex), asc(questions.orderIndex));
    }
  }

  if (cfg.range) {
    const from = Math.max(0, cfg.range.from - 1);
    const to = Math.min(candidates.length, cfg.range.to);
    candidates = candidates.slice(from, to);
  }

  if (candidates.length === 0) {
    throw new ActionError(
      cfg.mode === 'wrong_review'
        ? 'Hiện chưa có câu nào làm sai để ôn.'
        : cfg.mode === 'starred'
          ? 'Bạn chưa đánh dấu ★ câu nào.'
          : 'Không có câu hỏi nào phù hợp để bắt đầu.',
    );
  }

  // 2. order and size
  const rng = seededRandom(randomUUID());
  let ids = candidates.map((c) => c.id);
  if (cfg.shuffleQuestions) ids = shuffle(ids, rng);
  if (cfg.count !== null) ids = ids.slice(0, cfg.count);

  // 3. option order (stored, so a refresh keeps it)
  let optionOrders: Record<string, string[]> | null = null;
  if (cfg.shuffleOptions) {
    optionOrders = {};
    for (let i = 0; i < ids.length; i += CHUNK) {
      const rows = await db
        .select({ id: questions.id, options: questions.options, noShuffle: questions.noShuffle })
        .from(questions)
        .where(inArray(questions.id, ids.slice(i, i + CHUNK)));
      for (const r of rows) {
        optionOrders[r.id] = optionOrder(
          r.options.map((o) => o.key),
          r.noShuffle,
          rng,
        );
      }
    }
  }

  const [{ totalAttempts }] = await db
    .select({ totalAttempts: count() })
    .from(studySessions)
    .where(and(eq(studySessions.userId, userId), eq(studySessions.deckId, deck.id)));
  const attemptNumber = Number(totalAttempts) + 1;

  const [row] = await db
    .insert(studySessions)
    .values({
      userId,
      deckId: deck.id,
      title: cfg.title ?? null,
      mode: cfg.mode,
      chapterIds: cfg.chapterIds,
      questionIds: ids,
      optionOrders,
      timeLimitSec: cfg.mode === 'exam' && cfg.timeLimitMinutes ? cfg.timeLimitMinutes * 60 : null,
      totalCount: ids.length,
      attemptNumber,
    })
    .returning({ id: studySessions.id });
  return { sessionId: row.id, total: ids.length };
}

// ---------------------------------------------------------------------------------------
// view (what the study screen needs)
// ---------------------------------------------------------------------------------------

export interface StudyQuestionView {
  id: string;
  originalNumber: number | null;
  chapterTitle: string;
  stem: string;
  /** in display order; `key` is the ORIGINAL key (what gets stored) */
  options: { key: string; text: string }[];
  starred: boolean;
  /** only sent for practice-like sessions (instant feedback); never for exams */
  correctKeys?: string[];
}

export interface StudySessionView {
  session: {
    id: string;
    deckId: string;
    mode: SessionMode;
    timeLimitSec: number | null;
    startedAt: string;
    finishedAt: string | null;
    total: number;
  };
  deckTitle: string;
  questions: StudyQuestionView[];
  answers: Record<string, { chosenKey: string | null }>;
}

export async function getSessionView(userId: string, sessionId: string): Promise<StudySessionView> {
  const s = await ownedSession(userId, sessionId);
  const [deck] = await db.select({ title: decks.title }).from(decks).where(eq(decks.id, s.deckId)).limit(1);

  const rows: {
    id: string;
    originalNumber: number | null;
    stem: string;
    options: { key: string; text: string }[];
    correctKeys: string[];
    chapterTitle: string;
  }[] = [];
  for (let i = 0; i < s.questionIds.length; i += CHUNK) {
    rows.push(
      ...(await db
        .select({
          id: questions.id,
          originalNumber: questions.originalNumber,
          stem: questions.stem,
          options: questions.options,
          correctKeys: questions.correctKeys,
          chapterTitle: chapters.title,
        })
        .from(questions)
        .innerJoin(chapters, eq(chapters.id, questions.chapterId))
        .where(inArray(questions.id, s.questionIds.slice(i, i + CHUNK)))),
    );
  }
  const byId = new Map(rows.map((r) => [r.id, r]));

  const stars = await db
    .select({ questionId: userQuestionStats.questionId })
    .from(userQuestionStats)
    .where(
      and(
        eq(userQuestionStats.userId, userId),
        eq(userQuestionStats.deckId, s.deckId),
        eq(userQuestionStats.starred, true),
      ),
    );
  const starred = new Set(stars.map((x) => x.questionId));

  const practice = isPracticeLike(s.mode);
  const views: StudyQuestionView[] = [];
  for (const id of s.questionIds) {
    const r = byId.get(id);
    if (!r) continue; // deleted after the session started
    views.push({
      id,
      originalNumber: r.originalNumber,
      chapterTitle: r.chapterTitle,
      stem: r.stem,
      options: applyOptionOrder(r.options, s.optionOrders?.[id]),
      starred: starred.has(id),
      ...(practice ? { correctKeys: r.correctKeys } : {}),
    });
  }

  const answerRows = await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, s.id));
  const answers: StudySessionView['answers'] = {};
  for (const a of answerRows) answers[a.questionId] = { chosenKey: a.chosenKey };

  return {
    session: {
      id: s.id,
      deckId: s.deckId,
      mode: s.mode,
      timeLimitSec: s.timeLimitSec,
      startedAt: s.startedAt.toISOString(),
      finishedAt: s.finishedAt ? s.finishedAt.toISOString() : null,
      total: views.length,
    },
    deckTitle: deck?.title ?? '',
    questions: views,
    answers,
  };
}

// ---------------------------------------------------------------------------------------
// answers
// ---------------------------------------------------------------------------------------

async function bumpStats(
  tx: Tx,
  userId: string,
  deckId: string,
  results: { questionId: string; correct: boolean }[],
) {
  for (let i = 0; i < results.length; i += CHUNK) {
    const chunk = results.slice(i, i + CHUNK);
    await tx
      .insert(userQuestionStats)
      .values(
        chunk.map((r) => ({
          userId,
          questionId: r.questionId,
          deckId,
          timesAnswered: 1,
          timesCorrect: r.correct ? 1 : 0,
          lastResult: r.correct,
          lastAnsweredAt: new Date(),
        })),
      )
      .onConflictDoUpdate({
        target: [userQuestionStats.userId, userQuestionStats.questionId],
        set: {
          timesAnswered: sql`${userQuestionStats.timesAnswered} + 1`,
          timesCorrect: sql`${userQuestionStats.timesCorrect} + excluded.times_correct`,
          lastResult: sql`excluded.last_result`,
          lastAnsweredAt: sql`excluded.last_answered_at`,
        },
      });
  }
}

export type SubmitResult =
  | { graded: true; isCorrect: boolean; correctKeys: string[] }
  | { graded: false };

/** Stores an answer. Practice-like sessions grade immediately (and only once per question); exams grade on finish. */
export async function submitAnswer(userId: string, raw: unknown): Promise<SubmitResult> {
  const input = submitAnswerSchema.parse(raw);
  const s = await ownedSession(userId, input.sessionId);
  if (s.finishedAt) throw new ActionError('Phiên này đã kết thúc.');
  if (!s.questionIds.includes(input.questionId)) throw new ActionError('Câu hỏi không thuộc phiên học này.');

  const [q] = await db
    .select({ options: questions.options, correctKeys: questions.correctKeys })
    .from(questions)
    .where(eq(questions.id, input.questionId))
    .limit(1);
  if (!q) throw new ActionError('Câu hỏi không còn tồn tại.');
  if (input.chosenKey !== null && !q.options.some((o) => o.key === input.chosenKey)) {
    throw new ActionError('Phương án không hợp lệ.');
  }

  if (s.mode === 'exam') {
    await db
      .insert(sessionAnswers)
      .values({ sessionId: s.id, questionId: input.questionId, chosenKey: input.chosenKey, isCorrect: false })
      .onConflictDoUpdate({
        target: [sessionAnswers.sessionId, sessionAnswers.questionId],
        set: { chosenKey: input.chosenKey, answeredAt: new Date() },
      });
    return { graded: false };
  }

  // practice-like: the first answer counts, later submissions of the same question are ignored (retries)
  const [existing] = await db
    .select()
    .from(sessionAnswers)
    .where(and(eq(sessionAnswers.sessionId, s.id), eq(sessionAnswers.questionId, input.questionId)))
    .limit(1);
  if (existing) {
    return { graded: true, isCorrect: existing.isCorrect ?? false, correctKeys: q.correctKeys };
  }
  if (input.chosenKey === null) return { graded: false };

  const isCorrect = isAnswerCorrect(q.correctKeys, input.chosenKey);
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(sessionAnswers)
      .values({ sessionId: s.id, questionId: input.questionId, chosenKey: input.chosenKey, isCorrect })
      .onConflictDoNothing()
      .returning({ q: sessionAnswers.questionId });
    if (inserted.length > 0) {
      await bumpStats(tx, userId, s.deckId, [{ questionId: input.questionId, correct: isCorrect }]);
    }
  });
  return { graded: true, isCorrect, correctKeys: q.correctKeys };
}

export async function finishSession(userId: string, sessionId: string) {
  const s = await ownedSession(userId, sessionId);
  if (s.finishedAt) return { sessionId: s.id, correctCount: s.correctCount, total: s.totalCount };

  const answers = await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, s.id));
  let graded = answers;

  if (s.mode === 'exam') {
    const answeredIds = answers.filter((a) => a.chosenKey !== null).map((a) => a.questionId);
    const keyRows: { id: string; correctKeys: string[] }[] = [];
    for (let i = 0; i < answeredIds.length; i += CHUNK) {
      keyRows.push(
        ...(await db
          .select({ id: questions.id, correctKeys: questions.correctKeys })
          .from(questions)
          .where(inArray(questions.id, answeredIds.slice(i, i + CHUNK)))),
      );
    }
    const keys = new Map(keyRows.map((k) => [k.id, k.correctKeys]));
    graded = answers
      .filter((a) => a.chosenKey !== null)
      .map((a) => ({ ...a, isCorrect: isAnswerCorrect(keys.get(a.questionId) ?? [], a.chosenKey) }));

    await db.transaction(async (tx) => {
      await tx.delete(sessionAnswers).where(eq(sessionAnswers.sessionId, s.id));
      for (let i = 0; i < graded.length; i += CHUNK) {
        await tx.insert(sessionAnswers).values(graded.slice(i, i + CHUNK));
      }
      await bumpStats(
        tx,
        userId,
        s.deckId,
        graded.map((a) => ({ questionId: a.questionId, correct: a.isCorrect === true })),
      );
    });
  }

  const correctCount = graded.filter((a) => a.isCorrect === true).length;
  await db
    .update(studySessions)
    .set({ finishedAt: new Date(), correctCount })
    .where(and(eq(studySessions.id, s.id), isNull(studySessions.finishedAt)));
  return { sessionId: s.id, correctCount, total: s.totalCount };
}

/** ★ on / off for a question of one of the user's decks. */
export async function toggleStar(userId: string, questionId: string, value?: boolean) {
  if (!uuid.safeParse(questionId).success) throw new ActionError('Không tìm thấy câu hỏi.');
  const [q] = await db
    .select({ id: questions.id, deckId: questions.deckId })
    .from(questions)
    .innerJoin(decks, eq(decks.id, questions.deckId))
    .where(and(eq(questions.id, questionId), eq(decks.ownerId, userId)))
    .limit(1);
  if (!q) throw new ActionError('Không tìm thấy câu hỏi.');

  const [current] = await db
    .select({ starred: userQuestionStats.starred })
    .from(userQuestionStats)
    .where(and(eq(userQuestionStats.userId, userId), eq(userQuestionStats.questionId, questionId)))
    .limit(1);
  const starred = value ?? !(current?.starred ?? false);
  await db
    .insert(userQuestionStats)
    .values({ userId, questionId, deckId: q.deckId, starred })
    .onConflictDoUpdate({
      target: [userQuestionStats.userId, userQuestionStats.questionId],
      set: { starred },
    });
  return { starred };
}

// ---------------------------------------------------------------------------------------
// results
// ---------------------------------------------------------------------------------------

export interface ResultsView {
  session: {
    id: string;
    deckId: string;
    mode: SessionMode;
    total: number;
    correct: number;
    answered: number;
    percent: number;
    durationSec: number | null;
    finishedAt: string | null;
  };
  deckTitle: string;
  previousPercent: number | null;
  byChapter: { title: string; total: number; correct: number }[];
  wrong: {
    questionId: string;
    originalNumber: number | null;
    chapterTitle: string;
    stem: string;
    options: { key: string; text: string }[];
    chosenKey: string | null;
    correctKeys: string[];
    starred: boolean;
  }[];
}

export async function getResults(userId: string, sessionId: string): Promise<ResultsView> {
  const s = await ownedSession(userId, sessionId);
  const view = await getSessionView(userId, sessionId);
  const answerRows = await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, s.id));
  const byQ = new Map(answerRows.map((a) => [a.questionId, a]));

  // correct keys are not part of the view for exams → load them for the review of wrong answers
  const keyMap = new Map<string, string[]>();
  for (let i = 0; i < s.questionIds.length; i += CHUNK) {
    const rows = await db
      .select({ id: questions.id, correctKeys: questions.correctKeys })
      .from(questions)
      .where(inArray(questions.id, s.questionIds.slice(i, i + CHUNK)));
    for (const r of rows) keyMap.set(r.id, r.correctKeys);
  }

  const chapterTotals = new Map<string, { total: number; correct: number }>();
  const wrong: ResultsView['wrong'] = [];
  let correct = 0;
  for (const q of view.questions) {
    const a = byQ.get(q.id);
    const ok = a?.isCorrect === true;
    const t = chapterTotals.get(q.chapterTitle) ?? { total: 0, correct: 0 };
    t.total++;
    if (ok) {
      t.correct++;
      correct++;
    }
    chapterTotals.set(q.chapterTitle, t);
    if (!ok) {
      wrong.push({
        questionId: q.id,
        originalNumber: q.originalNumber,
        chapterTitle: q.chapterTitle,
        stem: q.stem,
        options: q.options,
        chosenKey: a?.chosenKey ?? null,
        correctKeys: keyMap.get(q.id) ?? [],
        starred: q.starred,
      });
    }
  }

  // the previous finished session of the same kind, for "so với lần trước"
  const [prev] = await db
    .select({ correct: studySessions.correctCount, total: studySessions.totalCount })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, userId),
        eq(studySessions.deckId, s.deckId),
        eq(studySessions.mode, s.mode),
        sql`${studySessions.finishedAt} is not null`,
        sql`${studySessions.id} <> ${s.id}`,
        s.finishedAt ? sql`${studySessions.finishedAt} < ${s.finishedAt}` : sql`true`,
      ),
    )
    .orderBy(desc(studySessions.finishedAt))
    .limit(1);

  const total = view.questions.length;
  return {
    session: {
      id: s.id,
      deckId: s.deckId,
      mode: s.mode,
      total,
      correct,
      answered: answerRows.filter((a) => a.chosenKey !== null).length,
      percent: percent({ total, correct }),
      durationSec: s.finishedAt ? Math.max(0, Math.round((s.finishedAt.getTime() - s.startedAt.getTime()) / 1000)) : null,
      finishedAt: s.finishedAt ? s.finishedAt.toISOString() : null,
    },
    deckTitle: view.deckTitle,
    previousPercent: prev ? percent({ total: prev.total, correct: prev.correct }) : null,
    byChapter: [...chapterTotals.entries()].map(([title, t]) => ({ title, ...t })),
    wrong,
  };
}

// ---------------------------------------------------------------------------------------
// deck overview
// ---------------------------------------------------------------------------------------

export interface DeckOverview {
  chapters: { id: string; title: string; total: number; answered: number; correct: number }[];
  total: number;
  answered: number;
  correct: number;
  wrongCount: number;
  starredCount: number;
  unfinished: { id: string; mode: SessionMode; answered: number; total: number } | null;
}

export async function getDeckOverview(userId: string, deckId: string): Promise<DeckOverview> {
  const chapterRows = await db
    .select({ id: chapters.id, title: chapters.title })
    .from(chapters)
    .where(eq(chapters.deckId, deckId))
    .orderBy(asc(chapters.orderIndex));

  const totals = await db
    .select({ chapterId: questions.chapterId, n: count() })
    .from(questions)
    .where(and(eq(questions.deckId, deckId), sql`${studyable}`))
    .groupBy(questions.chapterId);

  const stats = await db
    .select({
      chapterId: questions.chapterId,
      answered: count(),
      correct: sql<number>`count(*) filter (where ${userQuestionStats.lastResult} = true)`,
      wrong: sql<number>`count(*) filter (where ${userQuestionStats.lastResult} = false)`,
      starred: sql<number>`count(*) filter (where ${userQuestionStats.starred} = true)`,
      answeredEver: sql<number>`count(*) filter (where ${userQuestionStats.timesAnswered} > 0)`,
    })
    .from(userQuestionStats)
    .innerJoin(questions, eq(questions.id, userQuestionStats.questionId))
    .where(
      and(
        eq(userQuestionStats.userId, userId),
        eq(userQuestionStats.deckId, deckId),
        sql`${studyable}`,
      ),
    )
    .groupBy(questions.chapterId);

  const totalBy = new Map(totals.map((t) => [t.chapterId, Number(t.n)]));
  const statBy = new Map(stats.map((s) => [s.chapterId, s]));
  const rows = chapterRows.map((c) => {
    const st = statBy.get(c.id);
    return {
      id: c.id,
      title: c.title,
      total: totalBy.get(c.id) ?? 0,
      answered: Number(st?.answeredEver ?? 0),
      correct: Number(st?.correct ?? 0),
    };
  });

  const [open] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.userId, userId), eq(studySessions.deckId, deckId), isNull(studySessions.finishedAt)))
    .orderBy(desc(studySessions.startedAt))
    .limit(1);
  let unfinished: DeckOverview['unfinished'] = null;
  if (open) {
    const [{ n }] = await db
      .select({ n: count() })
      .from(sessionAnswers)
      .where(and(eq(sessionAnswers.sessionId, open.id), sql`${sessionAnswers.chosenKey} is not null`));
    unfinished = { id: open.id, mode: open.mode, answered: Number(n), total: open.totalCount };
  }

  return {
    chapters: rows,
    total: rows.reduce((n, c) => n + c.total, 0),
    answered: rows.reduce((n, c) => n + c.answered, 0),
    correct: rows.reduce((n, c) => n + c.correct, 0),
    wrongCount: stats.reduce((n, s) => n + Number(s.wrong), 0),
    starredCount: stats.reduce((n, s) => n + Number(s.starred), 0),
    unfinished,
  };
}

// ---------------------------------------------------------------------------------------
// deck parts overview (Lộ trình học theo phần / chia nhỏ bộ đề)
// ---------------------------------------------------------------------------------------

export interface DeckPartItem {
  partIndex: number;
  title: string;
  fromQuestion: number;
  toQuestion: number;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  status: 'completed' | 'in_progress' | 'not_started';
  questionIds: string[];
}

export interface DeckPartsOverview {
  deckId: string;
  totalQuestions: number;
  batchSize: number;
  parts: DeckPartItem[];
}

export async function getDeckPartsOverview(
  userId: string,
  deckId: string,
  batchSize: number = 25,
): Promise<DeckPartsOverview> {
  const safeBatch = Math.max(1, Math.min(500, batchSize));

  const questionRows = await db
    .select({
      id: questions.id,
      answered: sql<boolean>`coalesce(${userQuestionStats.timesAnswered}, 0) > 0`,
      lastResult: userQuestionStats.lastResult,
    })
    .from(questions)
    .innerJoin(chapters, eq(chapters.id, questions.chapterId))
    .leftJoin(
      userQuestionStats,
      and(eq(userQuestionStats.questionId, questions.id), eq(userQuestionStats.userId, userId)),
    )
    .where(and(eq(questions.deckId, deckId), sql`${studyable}`))
    .orderBy(asc(chapters.orderIndex), asc(questions.orderIndex));

  const totalQuestions = questionRows.length;
  const parts: DeckPartItem[] = [];

  for (let i = 0; i < totalQuestions; i += safeBatch) {
    const chunk = questionRows.slice(i, i + safeBatch);
    const partIndex = Math.floor(i / safeBatch) + 1;
    const fromQuestion = i + 1;
    const toQuestion = i + chunk.length;
    const answeredCount = chunk.filter((q) => q.answered).length;
    const correctCount = chunk.filter((q) => q.lastResult === true).length;
    const status: DeckPartItem['status'] =
      answeredCount === chunk.length && chunk.length > 0
        ? 'completed'
        : answeredCount > 0
          ? 'in_progress'
          : 'not_started';

    parts.push({
      partIndex,
      title: `Phần ${partIndex}: Câu ${fromQuestion} – ${toQuestion}`,
      fromQuestion,
      toQuestion,
      totalQuestions: chunk.length,
      answeredCount,
      correctCount,
      status,
      questionIds: chunk.map((q) => q.id),
    });
  }

  return {
    deckId,
    totalQuestions,
    batchSize: safeBatch,
    parts,
  };
}

