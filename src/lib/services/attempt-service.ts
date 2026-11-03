import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ActionError } from '@/lib/action-error';
import { db } from '@/lib/db';
import {
  chapters,
  questions,
  sessionAnswers,
  studySessions,
  userQuestionStats,
} from '@/lib/db/schema';
import { applyOptionOrder, optionOrder, seededRandom, shuffle } from '@/lib/shuffle';
import { displayLetter, gradeAnswer, scoreOn10 } from '@/lib/attempt/pure';
import { assertDeckOwner } from './deck-service';

const uuid = z.string().uuid();
const CHUNK = 200;

export const startAttemptSchema = z.object({
  mode: z.enum(['practice', 'exam', 'wrong_review', 'starred']),
  chapterIds: z.array(uuid).default([]),
  count: z.number().int().min(1).max(5000).nullable().default(null),
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  questionsPerPage: z.number().int().min(0).max(100).default(1),
  timeLimitMinutes: z.number().int().min(1).max(600).nullable().default(null),
  fromSessionId: uuid.optional(),
  title: z.string().max(255).optional(),
});

export type StartAttemptInput = z.infer<typeof startAttemptSchema>;

const studyable = sql`${questions.excluded} = false
  and cardinality(${questions.correctKeys}) > 0
  and jsonb_array_length(${questions.options}) >= 2`;

async function getOwnedSession(userId: string, sessionId: string) {
  if (!uuid.safeParse(sessionId).success) throw new ActionError('Không tìm thấy lượt làm bài.');
  const [s] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)))
    .limit(1);
  if (!s) throw new ActionError('Không tìm thấy lượt làm bài.');
  return s;
}

/** Tự sinh tiêu đề lượt làm bài nếu người dùng không đặt */
function generateAttemptTitle(mode: string, selectedChapters: { title: string }[]): string {
  const modeNames: Record<string, string> = {
    practice: 'Luyện tập',
    exam: 'Thi thử',
    wrong_review: 'Ôn câu sai',
    starred: 'Câu đặt cờ',
  };
  const modeName = modeNames[mode] ?? 'Luyện tập';
  if (selectedChapters.length === 0) return `${modeName} Tất cả các chương`;
  if (selectedChapters.length === 1) return `${modeName} ${selectedChapters[0].title}`;
  return `${modeName} ${selectedChapters.length} chương`;
}

// ---------------------------------------------------------------------------------------
// START ATTEMPT
// ---------------------------------------------------------------------------------------

export async function startAttempt(userId: string, deckId: string, raw: unknown) {
  const cfg = startAttemptSchema.parse(raw);
  const deck = await assertDeckOwner(userId, deckId);
  if (deck.status !== 'ready') {
    throw new ActionError('Hãy hoàn tất việc đối chiếu bộ đề trước khi học.');
  }

  // 1. Kiểm tra lượt in_progress hiện có (Mỗi user chỉ có 1 lượt in_progress / deck)
  const [existingOpen] = await db
    .select({ id: studySessions.id, title: studySessions.title, mode: studySessions.mode })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, userId),
        eq(studySessions.deckId, deck.id),
        eq(studySessions.state, 'in_progress'),
        isNull(studySessions.finishedAt),
      ),
    )
    .orderBy(desc(studySessions.startedAt))
    .limit(1);

  if (existingOpen) {
    return {
      hasExisting: true as const,
      existingSessionId: existingOpen.id,
      existingTitle: existingOpen.title ?? existingOpen.mode,
    };
  }

  // 2. Chọn câu hỏi ứng viên
  let candidates: { id: string }[];
  if (cfg.fromSessionId) {
    const source = await getOwnedSession(userId, cfg.fromSessionId);
    if (source.deckId !== deck.id) throw new ActionError('Lượt cũ không thuộc bộ đề này.');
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

  if (candidates.length === 0) {
    throw new ActionError(
      cfg.mode === 'wrong_review'
        ? 'Hiện chưa có câu nào làm sai để ôn.'
        : cfg.mode === 'starred'
          ? 'Bạn chưa đánh dấu câu nào.'
          : 'Không có câu hỏi nào phù hợp để bắt đầu.',
    );
  }

  // 3. Thứ tự và số lượng
  const rng = seededRandom(randomUUID());
  let ids = candidates.map((c) => c.id);
  if (cfg.shuffleQuestions) ids = shuffle(ids, rng);
  if (cfg.count !== null) ids = ids.slice(0, cfg.count);

  // 4. Trộn phương án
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

  // 5. Tính số lượt (attemptNumber)
  const [{ totalAttempts }] = await db
    .select({ totalAttempts: count() })
    .from(studySessions)
    .where(and(eq(studySessions.userId, userId), eq(studySessions.deckId, deck.id)));
  const attemptNumber = Number(totalAttempts) + 1;

  // 6. Tiêu đề
  let title = cfg.title;
  if (!title) {
    let selectedChapters: { title: string }[] = [];
    if (cfg.chapterIds.length > 0) {
      selectedChapters = await db
        .select({ title: chapters.title })
        .from(chapters)
        .where(inArray(chapters.id, cfg.chapterIds));
    }
    title = generateAttemptTitle(cfg.mode, selectedChapters);
  }

  // 7. Tạo bản ghi study_sessions và khởi tạo sẵn dense session_answers
  const session = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(studySessions)
      .values({
        userId,
        deckId: deck.id,
        mode: cfg.mode,
        chapterIds: cfg.chapterIds,
        questionIds: ids,
        optionOrders,
        timeLimitSec: cfg.mode === 'exam' && cfg.timeLimitMinutes ? cfg.timeLimitMinutes * 60 : null,
        totalCount: ids.length,
        attemptNumber,
        title,
        questionsPerPage: cfg.questionsPerPage,
        currentPage: 0,
        pointsPerQuestion: '1.00',
        state: 'in_progress',
      })
      .returning({ id: studySessions.id });

    // Tạo sẵn đủ N dòng session_answers với slot 1..N
    const answerEntries = ids.map((qid, idx) => ({
      sessionId: row.id,
      questionId: qid,
      slot: idx + 1,
      chosenKey: null,
      flagged: false,
      checked: false,
      isCorrect: null,
    }));

    for (let i = 0; i < answerEntries.length; i += CHUNK) {
      await tx.insert(sessionAnswers).values(answerEntries.slice(i, i + CHUNK));
    }

    return row;
  });

  return { hasExisting: false as const, sessionId: session.id, total: ids.length, attemptNumber };
}

// ---------------------------------------------------------------------------------------
// SAVE ANSWER (Optimistic upsert)
// ---------------------------------------------------------------------------------------

export async function saveAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  chosenKey: string | null,
) {
  const s = await getOwnedSession(userId, sessionId);
  if (s.state !== 'in_progress' || s.finishedAt) {
    throw new ActionError('Lượt làm bài này đã kết thúc.');
  }

  // Kiểm tra thời gian (+ 10 giây ân hạn)
  if (s.timeLimitSec !== null) {
    const elapsedSec = (Date.now() - s.startedAt.getTime()) / 1000;
    if (elapsedSec > s.timeLimitSec + 10) {
      throw new ActionError('Đã hết thời gian làm bài.');
    }
  }

  // Kiểm tra câu hỏi thuộc session
  if (!s.questionIds.includes(questionId)) {
    throw new ActionError('Câu hỏi không thuộc lượt làm bài này.');
  }

  // Kiểm tra câu đã checked (trong practice không cho đổi sau khi checked)
  const [existing] = await db
    .select({ checked: sessionAnswers.checked })
    .from(sessionAnswers)
    .where(and(eq(sessionAnswers.sessionId, s.id), eq(sessionAnswers.questionId, questionId)))
    .limit(1);

  if (existing?.checked) {
    throw new ActionError('Câu hỏi này đã được kiểm tra, không thể đổi đáp án.');
  }

  await db
    .insert(sessionAnswers)
    .values({
      sessionId: s.id,
      questionId,
      chosenKey,
      answeredAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [sessionAnswers.sessionId, sessionAnswers.questionId],
      set: {
        chosenKey,
        answeredAt: new Date(),
      },
    });

  return { ok: true };
}

// ---------------------------------------------------------------------------------------
// TOGGLE FLAG
// ---------------------------------------------------------------------------------------

export async function toggleFlag(userId: string, sessionId: string, questionId: string) {
  const s = await getOwnedSession(userId, sessionId);
  const [row] = await db
    .select({ flagged: sessionAnswers.flagged })
    .from(sessionAnswers)
    .where(and(eq(sessionAnswers.sessionId, s.id), eq(sessionAnswers.questionId, questionId)))
    .limit(1);

  const nextFlag = !(row?.flagged ?? false);

  await db
    .insert(sessionAnswers)
    .values({
      sessionId: s.id,
      questionId,
      flagged: nextFlag,
    })
    .onConflictDoUpdate({
      target: [sessionAnswers.sessionId, sessionAnswers.questionId],
      set: { flagged: nextFlag },
    });

  return { flagged: nextFlag };
}

// ---------------------------------------------------------------------------------------
// CHECK ANSWER (Luyện tập: Chấm 1 câu)
// ---------------------------------------------------------------------------------------

export async function checkAnswer(userId: string, sessionId: string, questionId: string) {
  const s = await getOwnedSession(userId, sessionId);
  if (s.mode === 'exam') {
    throw new ActionError('Chế độ thi thử không cho phép kiểm tra từng câu.');
  }
  if (s.state !== 'in_progress' || s.finishedAt) {
    throw new ActionError('Lượt làm bài đã kết thúc.');
  }

  const [a] = await db
    .select({ chosenKey: sessionAnswers.chosenKey, checked: sessionAnswers.checked })
    .from(sessionAnswers)
    .where(and(eq(sessionAnswers.sessionId, s.id), eq(sessionAnswers.questionId, questionId)))
    .limit(1);

  if (!a || a.chosenKey === null) {
    throw new ActionError('Vui lòng chọn một phương án trước khi kiểm tra.');
  }
  if (a.checked) {
    throw new ActionError('Câu hỏi này đã được kiểm tra.');
  }

  const [q] = await db
    .select({ options: questions.options, correctKeys: questions.correctKeys, originalNumber: questions.originalNumber })
    .from(questions)
    .where(eq(questions.id, questionId))
    .limit(1);
  if (!q) throw new ActionError('Không tìm thấy câu hỏi.');

  const isCorrect = gradeAnswer(q.correctKeys, a.chosenKey);

  // Nhãn hiển thị phương án đúng (theo display letter sau khi trộn)
  const orderedOptions = applyOptionOrder(q.options, s.optionOrders?.[questionId]);
  const correctOptions = orderedOptions.filter((opt) => q.correctKeys.includes(opt.key));
  const correctDisplays = correctOptions.map((opt) => {
    const idx = orderedOptions.findIndex((o) => o.key === opt.key);
    return `${displayLetter(idx)}. ${opt.text}`;
  });
  const correctDisplay = correctDisplays.join('; ');

  await db.transaction(async (tx) => {
    await tx
      .update(sessionAnswers)
      .set({ checked: true, isCorrect })
      .where(and(eq(sessionAnswers.sessionId, s.id), eq(sessionAnswers.questionId, questionId)));

    // Cập nhật thống kê câu hỏi
    await tx
      .insert(userQuestionStats)
      .values({
        userId,
        questionId,
        deckId: s.deckId,
        timesAnswered: 1,
        timesCorrect: isCorrect ? 1 : 0,
        lastResult: isCorrect,
        lastAnsweredAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [userQuestionStats.userId, userQuestionStats.questionId],
        set: {
          timesAnswered: sql`${userQuestionStats.timesAnswered} + 1`,
          timesCorrect: sql`${userQuestionStats.timesCorrect} + ${isCorrect ? 1 : 0}`,
          lastResult: isCorrect,
          lastAnsweredAt: new Date(),
        },
      });
  });

  return { isCorrect, correctKeys: q.correctKeys, correctDisplay };
}

// ---------------------------------------------------------------------------------------
// SAVE POSITION
// ---------------------------------------------------------------------------------------

export async function savePosition(userId: string, sessionId: string, page: number) {
  const s = await getOwnedSession(userId, sessionId);
  await db
    .update(studySessions)
    .set({ currentPage: Math.max(0, page) })
    .where(eq(studySessions.id, s.id));
  return { ok: true };
}

// ---------------------------------------------------------------------------------------
// FINISH ATTEMPT (Chấm điểm toàn bộ & nộp bài — Idempotent)
// ---------------------------------------------------------------------------------------

export async function finishAttempt(userId: string, sessionId: string) {
  const s = await getOwnedSession(userId, sessionId);
  if (s.state === 'finished' && s.finishedAt) {
    return {
      sessionId: s.id,
      correctCount: s.correctCount,
      totalCount: s.totalCount,
      scoreOn10: s.scoreOn10 ? Number(s.scoreOn10) : scoreOn10(s.correctCount, s.totalCount),
    };
  }

  const answers = await db.select().from(sessionAnswers).where(eq(sessionAnswers.sessionId, s.id));

  // Tải correctKeys của toàn bộ câu hỏi trong session
  const keyRows: { id: string; correctKeys: string[] }[] = [];
  for (let i = 0; i < s.questionIds.length; i += CHUNK) {
    keyRows.push(
      ...(await db
        .select({ id: questions.id, correctKeys: questions.correctKeys })
        .from(questions)
        .where(inArray(questions.id, s.questionIds.slice(i, i + CHUNK)))),
    );
  }
  const keyMap = new Map(keyRows.map((k) => [k.id, k.correctKeys]));

  let correctCount = 0;
  const updatesToAnswers: { questionId: string; isCorrect: boolean }[] = [];
  const statsToBump: { questionId: string; correct: boolean }[] = [];

  for (const a of answers) {
    if (a.chosenKey !== null) {
      const correctKeys = keyMap.get(a.questionId) ?? [];
      const ok = gradeAnswer(correctKeys, a.chosenKey);
      if (ok) correctCount++;
      updatesToAnswers.push({ questionId: a.questionId, isCorrect: ok });
      // Chỉ tăng stats cho câu chưa checked
      if (!a.checked) {
        statsToBump.push({ questionId: a.questionId, correct: ok });
      }
    }
  }

  const score10 = scoreOn10(correctCount, s.totalCount);

  await db.transaction(async (tx) => {
    // 1. Cập nhật isCorrect cho answers
    for (const u of updatesToAnswers) {
      await tx
        .update(sessionAnswers)
        .set({ isCorrect: u.isCorrect, checked: true })
        .where(and(eq(sessionAnswers.sessionId, s.id), eq(sessionAnswers.questionId, u.questionId)));
    }

    // 2. Cập nhật stats
    for (let i = 0; i < statsToBump.length; i += CHUNK) {
      const chunk = statsToBump.slice(i, i + CHUNK);
      for (const st of chunk) {
        await tx
          .insert(userQuestionStats)
          .values({
            userId,
            questionId: st.questionId,
            deckId: s.deckId,
            timesAnswered: 1,
            timesCorrect: st.correct ? 1 : 0,
            lastResult: st.correct,
            lastAnsweredAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [userQuestionStats.userId, userQuestionStats.questionId],
            set: {
              timesAnswered: sql`${userQuestionStats.timesAnswered} + 1`,
              timesCorrect: sql`${userQuestionStats.timesCorrect} + ${st.correct ? 1 : 0}`,
              lastResult: st.correct,
              lastAnsweredAt: new Date(),
            },
          });
      }
    }

    // 3. Đánh dấu session finished
    await tx
      .update(studySessions)
      .set({
        finishedAt: new Date(),
        state: 'finished',
        correctCount,
        scoreOn10: score10.toFixed(2),
      })
      .where(eq(studySessions.id, s.id));
  });

  return {
    sessionId: s.id,
    correctCount,
    totalCount: s.totalCount,
    scoreOn10: score10,
  };
}

// ---------------------------------------------------------------------------------------
// ABANDON ATTEMPT
// ---------------------------------------------------------------------------------------

export async function abandonAttempt(userId: string, sessionId: string) {
  const s = await getOwnedSession(userId, sessionId);
  await db
    .update(studySessions)
    .set({ state: 'abandoned', finishedAt: new Date() })
    .where(eq(studySessions.id, s.id));
  return { ok: true };
}
