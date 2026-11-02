'use server';

import { getActionUser, runAction } from '@/lib/action';
import {
  abortDraft,
  appendBatch,
  assertDeckOwner,
  createDraft,
  logImportFailure,
  parseDeckId,
  replaceDeckContent,
} from '@/lib/services/deck-service';
import { db } from '@/lib/db';
import { decks } from '@/lib/db/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

export async function createDraftDeck(input: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    return createDraft(user.id, input);
  });
}

export async function appendDraftBatch(deckId: string, input: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    return appendBatch(user.id, deckId, input);
  });
}

export async function abortDraftDeck(deckId: string, errorMessage: string) {
  return runAction(async () => {
    const user = await getActionUser();
    await abortDraft(user.id, deckId, String(errorMessage));
    return {};
  });
}

export async function reportImportFailure(input: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    await logImportFailure(user.id, input);
    return {};
  });
}

export async function renameDeck(deckId: string, title: string, subject?: string | null) {
  return runAction(async () => {
    const user = await getActionUser();
    const parsed = z
      .object({ title: z.string().trim().min(1, 'Tên bộ đề không được để trống').max(200), subject: z.string().trim().max(120).nullish() })
      .parse({ title, subject });
    const deck = await assertDeckOwner(user.id, deckId);
    await db
      .update(decks)
      .set({ title: parsed.title, subject: parsed.subject || null })
      .where(and(eq(decks.id, deck.id), eq(decks.ownerId, user.id)));
    return {};
  });
}

export async function deleteDeck(deckId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    const id = parseDeckId(deckId);
    await db.delete(decks).where(and(eq(decks.id, id), eq(decks.ownerId, user.id)));
    return {};
  });
}

export async function replaceDeck(targetDeckId: string, sourceDraftDeckId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    return replaceDeckContent(user.id, targetDeckId, sourceDraftDeckId);
  });
}
