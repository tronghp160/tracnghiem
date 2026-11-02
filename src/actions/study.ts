'use server';

import { getActionUser, runAction } from '@/lib/action';
import {
  finishSession as finishSessionService,
  startSession as startSessionService,
  submitAnswer as submitAnswerService,
  toggleStar as toggleStarService,
} from '@/lib/services/study-service';

export async function startSession(deckId: string, config: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    return startSessionService(user.id, deckId, config);
  });
}

export async function submitAnswer(sessionId: string, questionId: string, chosenKey: string | null) {
  return runAction(async () => {
    const user = await getActionUser();
    return submitAnswerService(user.id, { sessionId, questionId, chosenKey });
  });
}

export async function finishSession(sessionId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    return finishSessionService(user.id, sessionId);
  });
}

export async function toggleStar(questionId: string, value?: boolean) {
  return runAction(async () => {
    const user = await getActionUser();
    return toggleStarService(user.id, questionId, value);
  });
}
