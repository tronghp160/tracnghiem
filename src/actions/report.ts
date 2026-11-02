'use server';

import { getActionUser, runAction } from '@/lib/action';
import { isAdminUser } from '@/lib/session';
import {
  createReport as createReportService,
  quickFixAnswer,
  resolveReport as resolveReportService,
} from '@/lib/services/question-service';

/** Owner fixes the answer key of a question directly (from the study / results screen). */
export async function quickFixQuestion(questionId: string, correctKeys: string[]) {
  return runAction(async () => {
    const user = await getActionUser();
    return quickFixAnswer(user.id, questionId, correctKeys);
  });
}

export async function createReport(input: unknown) {
  return runAction(async () => {
    const user = await getActionUser();
    return createReportService(user.id, input);
  });
}

export async function resolveReport(reportId: string, status: 'resolved' | 'dismissed') {
  return runAction(async () => {
    const user = await getActionUser();
    return resolveReportService({ id: user.id, isAdmin: isAdminUser(user) }, reportId, status);
  });
}
