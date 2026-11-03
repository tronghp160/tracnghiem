'use server';

import { getActionUser, runAction } from '@/lib/action';
import {
  abandonAttempt,
  checkAnswer,
  finishAttempt,
  saveAnswer,
  savePosition,
  startAttempt,
  toggleFlag,
} from '@/lib/services/attempt-service';
import { quickFixAnswer } from '@/lib/services/question-service';

export async function startAttemptAction(deckId: string, config: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    return startAttempt(user.id, deckId, config);
  });
}

export async function saveAnswerAction(
  sessionId: string,
  questionId: string,
  chosenKey: string | null,
) {
  return runAction(async () => {
    const user = await getActionUser();
    return saveAnswer(user.id, sessionId, questionId, chosenKey);
  });
}

export async function toggleFlagAction(sessionId: string, questionId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    return toggleFlag(user.id, sessionId, questionId);
  });
}

export async function checkAnswerAction(sessionId: string, questionId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    return checkAnswer(user.id, sessionId, questionId);
  });
}

export async function savePositionAction(sessionId: string, page: number) {
  return runAction(async () => {
    const user = await getActionUser();
    return savePosition(user.id, sessionId, page);
  });
}

export async function finishAttemptAction(sessionId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    return finishAttempt(user.id, sessionId);
  });
}

export async function abandonAttemptAction(sessionId: string) {
  return runAction(async () => {
    const user = await getActionUser();
    return abandonAttempt(user.id, sessionId);
  });
}

export async function quickFixAnswerAction(questionId: string, correctKeys: string[]) {
  return runAction(async () => {
    const user = await getActionUser();
    return quickFixAnswer(user.id, questionId, correctKeys);
  });
}
