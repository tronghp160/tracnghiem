'use server';

import { z } from 'zod';
import { getActionUser, runAction } from '@/lib/action';
import { isAdminUser } from '@/lib/session';
import { applyReviewPatch, finalize, setChapterVerifiedFor } from '@/lib/services/review-service';

export async function saveReviewPatch(deckId: string, patch: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    return applyReviewPatch(user.id, deckId, patch, { asAdmin: isAdminUser(user) });
  });
}

export async function setChapterVerified(deckId: string, chapterId: string, verified: boolean) {
  return runAction(async () => {
    const user = await getActionUser();
    const parsed = z.object({ chapterId: z.string().uuid(), verified: z.boolean() }).parse({ chapterId, verified });
    await setChapterVerifiedFor(user.id, deckId, parsed.chapterId, parsed.verified, { asAdmin: isAdminUser(user) });
    return {};
  });
}

export async function finalizeDeck(deckId: string, options: { excludeErrored: boolean }) {
  return runAction(async () => {
    const user = await getActionUser();
    return finalize(user.id, deckId, options, { asAdmin: isAdminUser(user) });
  });
}
