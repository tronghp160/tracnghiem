import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { chapters, decks, userQuestionStats } from '@/lib/db/schema';

const uuid = z.string().uuid();

export interface DeckListItem {
  id: string;
  title: string;
  subject: string | null;
  status: 'draft' | 'ready';
  questionCount: number;
  createdAt: Date;
  updatedAt: Date;
  answered: number;
  correct: number;
}

/** The user's decks with how many questions they answered / got right (latest result). */
export async function listDecksWithProgress(userId: string): Promise<DeckListItem[]> {
  const rows = await db
    .select({
      id: decks.id,
      title: decks.title,
      subject: decks.subject,
      status: decks.status,
      questionCount: decks.questionCount,
      createdAt: decks.createdAt,
      updatedAt: decks.updatedAt,
      answered: sql<number>`coalesce(count(${userQuestionStats.questionId}), 0)`,
      correct: sql<number>`coalesce(count(*) filter (where ${userQuestionStats.lastResult} = true), 0)`,
    })
    .from(decks)
    .leftJoin(
      userQuestionStats,
      and(eq(userQuestionStats.deckId, decks.id), eq(userQuestionStats.userId, userId)),
    )
    .where(eq(decks.ownerId, userId))
    .groupBy(decks.id)
    .orderBy(desc(decks.updatedAt));
  return rows.map((r) => ({ ...r, answered: Number(r.answered), correct: Number(r.correct) }));
}

/** Deck owned by `userId` (or any deck when `opts.asAdmin` is true), or null (also for malformed ids). */
export async function getOwnedDeck(userId: string, deckId: string, opts: { asAdmin?: boolean } = {}) {
  if (!uuid.safeParse(deckId).success) return null;
  const where = opts.asAdmin ? eq(decks.id, deckId) : and(eq(decks.id, deckId), eq(decks.ownerId, userId));
  const [deck] = await db.select().from(decks).where(where).limit(1);
  return deck ?? null;
}

export async function listChapters(deckId: string) {
  return db.select().from(chapters).where(eq(chapters.deckId, deckId)).orderBy(asc(chapters.orderIndex));
}
