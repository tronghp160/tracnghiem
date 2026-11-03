import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import {
  chapters,
  decks,
  questions,
  sessionAnswers,
  studySessions,
  userQuestionStats,
} from '@/lib/db/schema';
import { applyOptionOrder } from '@/lib/shuffle';
import { displayLetter, pageCount as calcPageCount, slotsOfPage } from '@/lib/attempt/pure';
import { LMS_I18N } from '@/lib/i18n/vi';

const CHUNK = 200;

export interface AttemptQuestionView {
  id: string;
  slot: number;
  originalNumber: number | null;
  chapterTitle: string;
  stem: string;
  options: { key: string; text: string; displayLetter: string }[];
  chosenKey: string | null;
  flagged: boolean;
  checked: boolean;
  starred: boolean;
  /** Chỉ trả về khi câu đã checked hoặc session đã finished */
  correctKeys?: string[];
  isCorrect?: boolean | null;
  correctDisplay?: string;
}

export interface AttemptNavItem {
  slot: number;
  questionId: string;
  answered: boolean;
  flagged: boolean;
  checked: boolean;
  isCorrect: boolean | null;
}

export async function getAttemptPage(userId: string, sessionId: string, pageParam: number) {
  const [s] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)))
    .limit(1);
  if (!s) notFound();

  const [deck] = await db
    .select({ id: decks.id, title: decks.title, subject: decks.subject, ownerId: decks.ownerId })
    .from(decks)
    .where(eq(decks.id, s.deckId))
    .limit(1);
  if (!deck) notFound();

  // Đọc danh sách câu hỏi và câu trả lời trong session
  const answerRows = await db
    .select()
    .from(sessionAnswers)
    .where(eq(sessionAnswers.sessionId, s.id))
    .orderBy(asc(sessionAnswers.slot));

  const answersByQ = new Map(answerRows.map((a) => [a.questionId, a]));

  // Lấy các câu hỏi được gắn dấu sao của user
  const starRows = await db
    .select({ questionId: userQuestionStats.questionId })
    .from(userQuestionStats)
    .where(
      and(
        eq(userQuestionStats.userId, userId),
        eq(userQuestionStats.deckId, s.deckId),
        eq(userQuestionStats.starred, true),
      ),
    );
  const starredSet = new Set(starRows.map((r) => r.questionId));

  const totalQuestions = s.questionIds.length;
  const questionsPerPage = s.questionsPerPage;
  const totalPages = calcPageCount(totalQuestions, questionsPerPage);
  const currentPage = Math.min(Math.max(0, pageParam), totalPages - 1);

  // Xác định các slot cần tải cho trang hiện tại
  const targetSlots = slotsOfPage(currentPage, questionsPerPage, totalQuestions);
  const targetQuestionIds = targetSlots
    .map((slot) => s.questionIds[slot - 1])
    .filter(Boolean);

  // Tải chi tiết các câu hỏi trên trang này
  const qRows: {
    id: string;
    originalNumber: number | null;
    stem: string;
    options: { key: string; text: string }[];
    correctKeys: string[];
    chapterTitle: string;
  }[] = [];

  if (targetQuestionIds.length > 0) {
    for (let i = 0; i < targetQuestionIds.length; i += CHUNK) {
      qRows.push(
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
          .where(inArray(questions.id, targetQuestionIds.slice(i, i + CHUNK)))),
      );
    }
  }
  const qMap = new Map(qRows.map((q) => [q.id, q]));

  const isSessionFinished = s.state === 'finished' || s.finishedAt !== null;

  // Xây dựng questionsOfPage
  const questionsOfPage: AttemptQuestionView[] = [];
  for (const slot of targetSlots) {
    const qid = s.questionIds[slot - 1];
    if (!qid) continue;
    const q = qMap.get(qid);
    if (!q) continue;

    const a = answersByQ.get(qid);
    const checked = a?.checked ?? false;
    const canSeeAnswer = isSessionFinished || (s.mode !== 'exam' && checked);

    // Trộn phương án
    const orderedOptions = applyOptionOrder(q.options, s.optionOrders?.[qid]);
    const optionsWithLetters = orderedOptions.map((opt, idx) => ({
      ...opt,
      displayLetter: displayLetter(idx),
    }));

    let correctDisplay: string | undefined;
    if (canSeeAnswer) {
      const correctOpts = optionsWithLetters.filter((opt) => q.correctKeys.includes(opt.key));
      correctDisplay = correctOpts.map((opt) => `${opt.displayLetter}. ${opt.text}`).join('; ');
    }

    questionsOfPage.push({
      id: qid,
      slot,
      originalNumber: q.originalNumber,
      chapterTitle: q.chapterTitle,
      stem: q.stem,
      options: optionsWithLetters,
      chosenKey: a?.chosenKey ?? null,
      flagged: a?.flagged ?? false,
      checked,
      starred: starredSet.has(qid),
      isCorrect: a?.isCorrect ?? null,
      ...(canSeeAnswer ? { correctKeys: q.correctKeys, correctDisplay } : {}),
    });
  }

  // Xây dựng navItems cho sidebar điều hướng
  const navItems: AttemptNavItem[] = s.questionIds.map((qid, idx) => {
    const a = answersByQ.get(qid);
    return {
      slot: idx + 1,
      questionId: qid,
      answered: (a?.chosenKey ?? null) !== null,
      flagged: a?.flagged ?? false,
      checked: a?.checked ?? false,
      isCorrect: isSessionFinished || s.mode !== 'exam' ? (a?.isCorrect ?? null) : null,
    };
  });

  return {
    session: {
      id: s.id,
      deckId: s.deckId,
      title: s.title ?? s.mode,
      mode: s.mode,
      attemptNumber: s.attemptNumber ?? 1,
      questionsPerPage: s.questionsPerPage,
      currentPage,
      timeLimitSec: s.timeLimitSec,
      startedAt: s.startedAt.toISOString(),
      finishedAt: s.finishedAt ? s.finishedAt.toISOString() : null,
      state: s.state,
      totalCount: totalQuestions,
    },
    deck: {
      id: deck.id,
      title: deck.title,
      subject: deck.subject,
      isOwner: deck.ownerId === userId,
    },
    questionsOfPage,
    navItems,
    serverNow: Date.now(),
    pageCount: totalPages,
  };
}

export async function getAttemptSummary(userId: string, sessionId: string) {
  const [s] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)))
    .limit(1);
  if (!s) notFound();

  const [deck] = await db
    .select({ id: decks.id, title: decks.title, subject: decks.subject, ownerId: decks.ownerId })
    .from(decks)
    .where(eq(decks.id, s.deckId))
    .limit(1);
  if (!deck) notFound();

  const answerRows = await db
    .select()
    .from(sessionAnswers)
    .where(eq(sessionAnswers.sessionId, s.id))
    .orderBy(asc(sessionAnswers.slot));

  const answersByQ = new Map(answerRows.map((a) => [a.questionId, a]));

  const items = s.questionIds.map((qid, idx) => {
    const a = answersByQ.get(qid);
    const answered = (a?.chosenKey ?? null) !== null;
    return {
      slot: idx + 1,
      questionId: qid,
      answered,
      flagged: a?.flagged ?? false,
      checked: a?.checked ?? false,
      isCorrect: s.mode !== 'exam' && a?.checked ? a.isCorrect : null,
    };
  });

  const unansweredCount = items.filter((i) => !i.answered).length;
  const flaggedCount = items.filter((i) => i.flagged).length;

  return {
    session: {
      id: s.id,
      deckId: s.deckId,
      title: s.title ?? s.mode,
      mode: s.mode,
      attemptNumber: s.attemptNumber ?? 1,
      timeLimitSec: s.timeLimitSec,
      startedAt: s.startedAt.toISOString(),
      currentPage: s.currentPage,
      questionsPerPage: s.questionsPerPage,
      state: s.state,
    },
    deck: {
      id: deck.id,
      title: deck.title,
      subject: deck.subject,
      isOwner: deck.ownerId === userId,
    },
    items,
    unansweredCount,
    flaggedCount,
    serverNow: Date.now(),
  };
}

export async function getAttemptReview(userId: string, sessionId: string) {
  const [s] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, userId)))
    .limit(1);
  if (!s) notFound();

  const [deck] = await db
    .select({ id: decks.id, title: decks.title, subject: decks.subject, ownerId: decks.ownerId })
    .from(decks)
    .where(eq(decks.id, s.deckId))
    .limit(1);
  if (!deck) notFound();

  const answerRows = await db
    .select()
    .from(sessionAnswers)
    .where(eq(sessionAnswers.sessionId, s.id))
    .orderBy(asc(sessionAnswers.slot));
  const answersByQ = new Map(answerRows.map((a) => [a.questionId, a]));

  // Lấy các câu sao
  const starRows = await db
    .select({ questionId: userQuestionStats.questionId })
    .from(userQuestionStats)
    .where(
      and(
        eq(userQuestionStats.userId, userId),
        eq(userQuestionStats.deckId, s.deckId),
        eq(userQuestionStats.starred, true),
      ),
    );
  const starredSet = new Set(starRows.map((r) => r.questionId));

  // Tải chi tiết tất cả câu hỏi
  const allQuestions: {
    id: string;
    originalNumber: number | null;
    stem: string;
    options: { key: string; text: string }[];
    correctKeys: string[];
    chapterTitle: string;
  }[] = [];

  for (let i = 0; i < s.questionIds.length; i += CHUNK) {
    allQuestions.push(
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
  const qMap = new Map(allQuestions.map((q) => [q.id, q]));

  const questionViews: AttemptQuestionView[] = [];
  const navItems: AttemptNavItem[] = [];

  for (let idx = 0; idx < s.questionIds.length; idx++) {
    const qid = s.questionIds[idx];
    const q = qMap.get(qid);
    if (!q) continue;
    const a = answersByQ.get(qid);
    const slot = idx + 1;

    const orderedOptions = applyOptionOrder(q.options, s.optionOrders?.[qid]);
    const optionsWithLetters = orderedOptions.map((opt, optIdx) => ({
      ...opt,
      displayLetter: displayLetter(optIdx),
    }));

    const correctOpts = optionsWithLetters.filter((opt) => q.correctKeys.includes(opt.key));
    const correctDisplay = correctOpts.map((opt) => `${opt.displayLetter}. ${opt.text}`).join('; ');

    const view: AttemptQuestionView = {
      id: qid,
      slot,
      originalNumber: q.originalNumber,
      chapterTitle: q.chapterTitle,
      stem: q.stem,
      options: optionsWithLetters,
      chosenKey: a?.chosenKey ?? null,
      flagged: a?.flagged ?? false,
      checked: true,
      starred: starredSet.has(qid),
      isCorrect: a?.isCorrect ?? false,
      correctKeys: q.correctKeys,
      correctDisplay,
    };
    questionViews.push(view);

    navItems.push({
      slot,
      questionId: qid,
      answered: (a?.chosenKey ?? null) !== null,
      flagged: a?.flagged ?? false,
      checked: true,
      isCorrect: a?.isCorrect ?? false,
    });
  }

  const durationSec = s.finishedAt
    ? Math.max(0, Math.round((s.finishedAt.getTime() - s.startedAt.getTime()) / 1000))
    : null;

  const score10Num = s.scoreOn10 ? Number(s.scoreOn10) : 0;
  let feedbackComment: string = LMS_I18N.feedbackNeedImprovement;
  if (score10Num >= 8) feedbackComment = LMS_I18N.feedbackGreat;
  else if (score10Num >= 5) feedbackComment = LMS_I18N.feedbackFair;

  return {
    session: {
      id: s.id,
      deckId: s.deckId,
      title: s.title ?? s.mode,
      mode: s.mode,
      attemptNumber: s.attemptNumber ?? 1,
      startedAt: s.startedAt.toISOString(),
      finishedAt: s.finishedAt ? s.finishedAt.toISOString() : null,
      durationSec,
      correctCount: s.correctCount,
      totalCount: s.totalCount,
      scoreOn10: s.scoreOn10 ?? '0.00',
      feedbackComment,
    },
    deck: {
      id: deck.id,
      title: deck.title,
      subject: deck.subject,
      isOwner: deck.ownerId === userId,
    },
    questions: questionViews,
    navItems,
  };
}

export async function getDeckAttempts(deckId: string, userId: string, page = 1, pageSize = 10) {
  const offset = Math.max(0, (page - 1) * pageSize);

  const rows = await db
    .select({
      id: studySessions.id,
      attemptNumber: studySessions.attemptNumber,
      mode: studySessions.mode,
      title: studySessions.title,
      state: studySessions.state,
      startedAt: studySessions.startedAt,
      finishedAt: studySessions.finishedAt,
      correctCount: studySessions.correctCount,
      totalCount: studySessions.totalCount,
      scoreOn10: studySessions.scoreOn10,
    })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.deckId, deckId),
        eq(studySessions.userId, userId),
        eq(studySessions.state, 'finished'),
      ),
    )
    .orderBy(desc(studySessions.finishedAt))
    .limit(pageSize)
    .offset(offset);

  const [{ total }] = await db
    .select({ total: count() })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.deckId, deckId),
        eq(studySessions.userId, userId),
        eq(studySessions.state, 'finished'),
      ),
    );

  const [highest] = await db
    .select({
      maxScore: sql<string>`MAX(${studySessions.scoreOn10})`,
    })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.deckId, deckId),
        eq(studySessions.userId, userId),
        eq(studySessions.state, 'finished'),
      ),
    );

  return {
    attempts: rows,
    total: Number(total),
    page,
    pageSize,
    highestScore: highest?.maxScore ?? null,
  };
}
