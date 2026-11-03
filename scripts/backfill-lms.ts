import './_env';
import { asc, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '../src/lib/db';
import { sessionAnswers, studySessions } from '../src/lib/db/schema';

async function backfill() {
  console.log('--- Starting LMS Additive Backfill ---');

  // 1. Backfill study_sessions: state and scoreOn10
  console.log('1. Backfilling study_sessions state & scoreOn10...');
  const finishedSessions = await db
    .select({
      id: studySessions.id,
      correctCount: studySessions.correctCount,
      totalCount: studySessions.totalCount,
      finishedAt: studySessions.finishedAt,
    })
    .from(studySessions)
    .where(isNotNull(studySessions.finishedAt));

  for (const s of finishedSessions) {
    const score = s.totalCount > 0 ? (s.correctCount / s.totalCount) * 10 : 0;
    const scoreFormatted = (Math.round(score * 100) / 100).toFixed(2);
    await db
      .update(studySessions)
      .set({
        state: 'finished',
        scoreOn10: scoreFormatted,
      })
      .where(eq(studySessions.id, s.id));
  }
  console.log(`Updated ${finishedSessions.length} finished sessions.`);

  // 2. Backfill attemptNumber per (userId, deckId) by startedAt
  console.log('2. Backfilling attemptNumber...');
  const allSessions = await db
    .select({
      id: studySessions.id,
      userId: studySessions.userId,
      deckId: studySessions.deckId,
      startedAt: studySessions.startedAt,
    })
    .from(studySessions)
    .orderBy(asc(studySessions.startedAt));

  // Group by userId:deckId
  const groups = new Map<string, typeof allSessions>();
  for (const s of allSessions) {
    const key = `${s.userId}:${s.deckId}`;
    const list = groups.get(key) ?? [];
    list.push(s);
    groups.set(key, list);
  }

  let attemptCount = 0;
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i++) {
      await db
        .update(studySessions)
        .set({ attemptNumber: i + 1 })
        .where(eq(studySessions.id, list[i].id));
      attemptCount++;
    }
  }
  console.log(`Updated attemptNumber for ${attemptCount} sessions.`);

  // 3. Backfill session_answers slot from questionIds
  console.log('3. Backfilling session_answers slots...');
  const sessionsWithQuestions = await db
    .select({
      id: studySessions.id,
      questionIds: studySessions.questionIds,
    })
    .from(studySessions);

  let slotUpdates = 0;
  for (const s of sessionsWithQuestions) {
    const qIndexMap = new Map(s.questionIds.map((qid, idx) => [qid, idx + 1]));
    const answers = await db
      .select({
        sessionId: sessionAnswers.sessionId,
        questionId: sessionAnswers.questionId,
        slot: sessionAnswers.slot,
      })
      .from(sessionAnswers)
      .where(eq(sessionAnswers.sessionId, s.id));

    for (const a of answers) {
      if (a.slot === null) {
        const slot = qIndexMap.get(a.questionId);
        if (slot !== undefined) {
          await db
            .update(sessionAnswers)
            .set({ slot })
            .where(
              sql`${sessionAnswers.sessionId} = ${a.sessionId} AND ${sessionAnswers.questionId} = ${a.questionId}`,
            );
          slotUpdates++;
        }
      }
    }
  }
  console.log(`Updated ${slotUpdates} session_answers slots.`);

  console.log('--- LMS Backfill completed successfully ---');
  process.exit(0);
}

backfill().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
