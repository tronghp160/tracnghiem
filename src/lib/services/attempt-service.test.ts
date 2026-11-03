// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(),
  isAdminUser: () => false,
  isBanned: () => false,
}));

import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { chapters, questions, sessionAnswers, studySessions } from '@/lib/db/schema';
import { getAttemptPage, getAttemptReview, getAttemptSummary, getDeckAttempts } from '@/lib/queries/attempt';
import { createDraft } from './deck-service';
import { finalize } from './review-service';
import {
  abandonAttempt,
  checkAnswer,
  finishAttempt,
  saveAnswer,
  savePosition,
  startAttempt,
  toggleFlag,
} from './attempt-service';
import { draftInput, fakeChapter, makeUser, setupTestDb } from './test-utils';

beforeAll(async () => {
  await setupTestDb();
});

async function readyDeck(userId: string) {
  const { deckId } = await createDraft(
    userId,
    draftInput({ chapters: [fakeChapter(0, 5), fakeChapter(1, 3)] }),
  );
  await finalize(userId, deckId, {});
  const rows = await db
    .select({
      id: questions.id,
      stem: questions.stem,
      options: questions.options,
      chapterId: questions.chapterId,
      orderIndex: questions.orderIndex,
    })
    .from(questions)
    .innerJoin(chapters, eq(chapters.id, questions.chapterId))
    .where(eq(questions.deckId, deckId))
    .orderBy(asc(chapters.orderIndex), asc(questions.orderIndex));
  return { deckId, rows };
}

describe('attemptService & attemptQueries', () => {
  it('starts an attempt with pre-populated dense slots and attemptNumber', async () => {
    const user = await makeUser();
    const { deckId, rows } = await readyDeck(user);

    const res = await startAttempt(user, deckId, {
      mode: 'practice',
      questionsPerPage: 1,
    });

    expect(res.hasExisting).toBe(false);
    if (res.hasExisting) return;

    expect(res.attemptNumber).toBe(1);
    expect(res.total).toBe(rows.length);

    // Verify dense rows in session_answers
    const answers = await db
      .select()
      .from(sessionAnswers)
      .where(eq(sessionAnswers.sessionId, res.sessionId))
      .orderBy(sessionAnswers.slot);

    expect(answers.length).toBe(rows.length);
    expect(answers[0].slot).toBe(1);
    expect(answers[rows.length - 1].slot).toBe(rows.length);
    expect(answers[0].chosenKey).toBeNull();
    expect(answers[0].flagged).toBe(false);
  });

  it('detects existing in_progress session on the same deck', async () => {
    const user = await makeUser();
    const { deckId } = await readyDeck(user);

    const first = await startAttempt(user, deckId, { mode: 'practice' });
    expect(first.hasExisting).toBe(false);

    // Attempting to start another session while first is in_progress
    const second = await startAttempt(user, deckId, { mode: 'exam' });
    expect(second.hasExisting).toBe(true);
    if (!first.hasExisting && second.hasExisting) {
      expect(second.existingSessionId).toBe(first.sessionId);
    }
  });

  it('saves answers, toggles flags, checks answer in practice mode', async () => {
    const user = await makeUser();
    const { deckId, rows } = await readyDeck(user);

    const res = await startAttempt(user, deckId, { mode: 'practice' });
    if (res.hasExisting) throw new Error('Unexpected existing session');

    const q1 = rows[0];

    // Toggle flag
    const flagRes = await toggleFlag(user, res.sessionId, q1.id);
    expect(flagRes.flagged).toBe(true);

    // Save answer
    await saveAnswer(user, res.sessionId, q1.id, 'B'); // Fake questions have correct answer B
    const [saved] = await db
      .select()
      .from(sessionAnswers)
      .where(and(eq(sessionAnswers.sessionId, res.sessionId), eq(sessionAnswers.questionId, q1.id)))
      .limit(1);
    expect(saved.chosenKey).toBe('B');

    // Check answer in practice mode
    const checkRes = await checkAnswer(user, res.sessionId, q1.id);
    expect(checkRes.isCorrect).toBe(true);
    expect(checkRes.correctDisplay).toContain('B');

    // Cannot modify answer after checked
    await expect(saveAnswer(user, res.sessionId, q1.id, 'A')).rejects.toThrow(
      'đã được kiểm tra',
    );
  });

  it('does NOT expose correctKeys in getAttemptPage while taking exam', async () => {
    const user = await makeUser();
    const { deckId, rows } = await readyDeck(user);

    const res = await startAttempt(user, deckId, { mode: 'exam' });
    if (res.hasExisting) throw new Error('Unexpected existing session');

    // Query attempt page
    const pageData = await getAttemptPage(user, res.sessionId, 0);
    expect(pageData.session.state).toBe('in_progress');
    expect(pageData.questionsOfPage.length).toBe(1); // questionsPerPage = 1

    const firstQ = pageData.questionsOfPage[0];
    expect(firstQ.id).toBe(rows[0].id);
    // Security check: correctKeys MUST NOT be present
    expect(firstQ.correctKeys).toBeUndefined();
    expect(firstQ.correctDisplay).toBeUndefined();

    // Finish the exam
    await finishAttempt(user, res.sessionId);

    // Query again: now finished, correctKeys should be present
    const pageDataAfter = await getAttemptPage(user, res.sessionId, 0);
    expect(pageDataAfter.session.state).toBe('finished');
    expect(pageDataAfter.questionsOfPage[0].correctKeys).toBeDefined();
  });

  it('finishes an attempt idempotently and calculates scoreOn10', async () => {
    const user = await makeUser();
    const { deckId, rows } = await readyDeck(user);

    const res = await startAttempt(user, deckId, { mode: 'exam' });
    if (res.hasExisting) throw new Error('Unexpected existing session');

    // Answer 4 correctly (B), 1 wrongly (A), leave 3 unanswered
    for (let i = 0; i < 4; i++) {
      await saveAnswer(user, res.sessionId, rows[i].id, 'B');
    }
    await saveAnswer(user, res.sessionId, rows[4].id, 'A');

    const finish1 = await finishAttempt(user, res.sessionId);
    expect(finish1.correctCount).toBe(4);
    expect(finish1.totalCount).toBe(8);
    expect(finish1.scoreOn10).toBe(5); // 4/8 * 10 = 5.00

    // Calling again returns the exact same result (idempotent)
    const finish2 = await finishAttempt(user, res.sessionId);
    expect(finish2.correctCount).toBe(4);
    expect(finish2.scoreOn10).toBe(5);

    // Verify getAttemptSummary
    const summary = await getAttemptSummary(user, res.sessionId);
    expect(summary.items.length).toBe(8);
    expect(summary.unansweredCount).toBe(3);

    // Verify getAttemptReview
    const review = await getAttemptReview(user, res.sessionId);
    expect(review.session.correctCount).toBe(4);
    expect(review.session.scoreOn10).toBe('5.00');
    expect(review.questions.length).toBe(8);

    // Verify getDeckAttempts
    const attempts = await getDeckAttempts(deckId, user);
    expect(attempts.total).toBe(1);
    expect(attempts.attempts[0].id).toBe(res.sessionId);
    expect(attempts.highestScore).toBe('5.00');
  });

  it('saves position and abandons an attempt', async () => {
    const user = await makeUser();
    const { deckId } = await readyDeck(user);

    const res = await startAttempt(user, deckId, { mode: 'practice' });
    if (res.hasExisting) throw new Error('Unexpected existing session');

    await savePosition(user, res.sessionId, 3);
    const [s] = await db
      .select({ currentPage: studySessions.currentPage })
      .from(studySessions)
      .where(eq(studySessions.id, res.sessionId));
    expect(s.currentPage).toBe(3);

    // Abandon
    await abandonAttempt(user, res.sessionId);
    const [ab] = await db
      .select({ state: studySessions.state })
      .from(studySessions)
      .where(eq(studySessions.id, res.sessionId));
    expect(ab.state).toBe('abandoned');

    // User can now start a new attempt since the previous one is no longer in_progress
    const next = await startAttempt(user, deckId, { mode: 'practice' });
    expect(next.hasExisting).toBe(false);
  });
});
