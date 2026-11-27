'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { ActionError, getActionAdmin, runAction } from '@/lib/action';
import { getAuth } from '@/lib/auth';
import { getSession } from '@/lib/session';
import {
  adminBulkResolveReports as adminBulkResolveReportsService,
  adminCloneDeck as adminCloneDeckService,
  adminCreateQuestion as adminCreateQuestionService,
  adminDeleteDeck as adminDeleteDeckService,
  adminDeleteQuestion as adminDeleteQuestionService,
  adminDeleteStudySession as adminDeleteStudySessionService,
  adminExtendSessionTime as adminExtendSessionTimeService,
  adminForceSubmitSession as adminForceSubmitSessionService,
  adminRenameChapter as adminRenameChapterService,
  adminTransferDeck as adminTransferDeckService,
  adminUpdateDeck as adminUpdateDeckService,
  adminUpdateQuestion as adminUpdateQuestionService,
  banUser,
  createUserByAdmin,
  deleteUser,
  recordAuditLog,
  resetUserPassword,
  revokeAllUserSessions,
  revokeUserSession,
  setUserRole,
  unbanUser,
  updateSettings,
  updateUserByAdmin,
} from '@/lib/services/admin-service';
import { quickFixAnswer, resolveReport as resolveReportService } from '@/lib/services/question-service';

// Every admin action starts with getActionAdmin(): non-admins get a plain error, nothing is executed.

export async function adminCreateUser(input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await createUserByAdmin(admin.id, input);
    revalidatePath('/admin/users');
    revalidatePath('/admin');
    return res;
  });
}

export async function adminUpdateUser(userId: string, input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await updateUserByAdmin(admin.id, userId, input);
    revalidatePath('/admin/users');
    revalidatePath(`/admin/users/${userId}`);
    return res;
  });
}

export async function adminSetRole(userId: string, role: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await setUserRole(admin.id, userId, role);
    revalidatePath('/admin/users');
    revalidatePath(`/admin/users/${userId}`);
    return res;
  });
}

export async function adminBanUser(userId: string, reason: string, durationHours?: number | null) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await banUser(admin.id, userId, reason, durationHours);
    revalidatePath('/admin/users');
    revalidatePath(`/admin/users/${userId}`);
    return {};
  });
}

export async function adminUnbanUser(userId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await unbanUser(admin.id, userId);
    revalidatePath('/admin/users');
    revalidatePath(`/admin/users/${userId}`);
    return {};
  });
}

export async function adminResetPassword(userId: string, customPassword?: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await resetUserPassword(admin.id, userId, customPassword);
    revalidatePath(`/admin/users/${userId}`);
    return res;
  });
}

export async function adminDeleteUser(userId: string, confirmEmail: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await deleteUser(admin.id, userId, confirmEmail);
    revalidatePath('/admin/users');
    revalidatePath('/admin');
    return {};
  });
}

export async function adminRevokeSession(sessionId: string, userId?: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await revokeUserSession(admin.id, sessionId);
    if (userId) revalidatePath(`/admin/users/${userId}`);
    return {};
  });
}

export async function adminRevokeAllSessions(userId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await revokeAllUserSessions(admin.id, userId);
    revalidatePath(`/admin/users/${userId}`);
    return res;
  });
}

export async function adminImpersonateUser(userId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    if (admin.id === userId) {
      throw new ActionError('Bạn đang đăng nhập chính tài khoản của mình.');
    }
    const hdrs = await headers();
    await getAuth().api.impersonateUser({
      headers: hdrs,
      body: { userId },
    });
    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'impersonate_user',
      targetType: 'user',
      targetId: userId,
    });
    revalidatePath('/');
    return {};
  });
}

export async function adminStopImpersonating() {
  return runAction(async () => {
    const current = await getSession();
    const impersonatorId = (current?.session as { impersonatedBy?: string | null } | undefined)?.impersonatedBy;
    if (!current || !impersonatorId) {
      throw new ActionError('Hiện không ở trong phiên đóng vai người dùng.');
    }
    const hdrs = await headers();
    await getAuth().api.stopImpersonating({ headers: hdrs });
    await recordAuditLog({
      actorId: impersonatorId,
      action: 'stop_impersonating',
      targetType: 'user',
      targetId: current.user.id,
    });
    revalidatePath('/');
    return {};
  });
}

export async function adminUpdateDeck(deckId: string, input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await adminUpdateDeckService(admin.id, deckId, input);
    revalidatePath('/admin/decks');
    revalidatePath(`/admin/decks/${deckId}`);
    return {};
  });
}

export async function adminTransferDeck(deckId: string, newOwnerEmail: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await adminTransferDeckService(admin.id, deckId, newOwnerEmail);
    revalidatePath('/admin/decks');
    revalidatePath(`/admin/decks/${deckId}`);
    return res;
  });
}

export async function adminCloneDeck(deckId: string, targetOwnerEmail?: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await adminCloneDeckService(admin.id, deckId, targetOwnerEmail);
    revalidatePath('/admin/decks');
    return res;
  });
}

export async function adminDeleteDeck(deckId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await adminDeleteDeckService(admin.id, deckId);
    revalidatePath('/admin/decks');
    return {};
  });
}

export async function adminUpdateQuestion(deckId: string, questionId: string, input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await adminUpdateQuestionService(admin.id, questionId, input);
    revalidatePath(`/admin/decks/${deckId}`);
    revalidatePath('/admin/reports');
    return {};
  });
}

export async function adminCreateQuestion(deckId: string, chapterId: string, input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await adminCreateQuestionService(admin.id, deckId, chapterId, input);
    revalidatePath(`/admin/decks/${deckId}`);
    return res;
  });
}

export async function adminDeleteQuestion(deckId: string, questionId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await adminDeleteQuestionService(admin.id, questionId);
    revalidatePath(`/admin/decks/${deckId}`);
    return {};
  });
}

export async function adminRenameChapter(deckId: string, chapterId: string, title: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await adminRenameChapterService(admin.id, chapterId, title);
    revalidatePath(`/admin/decks/${deckId}`);
    return {};
  });
}

export async function adminForceSubmitSession(sessionId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await adminForceSubmitSessionService(admin.id, sessionId);
    revalidatePath('/admin/sessions');
    revalidatePath(`/admin/sessions/${sessionId}`);
    return res;
  });
}

export async function adminExtendSessionTime(sessionId: string, extraMinutes: number) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await adminExtendSessionTimeService(admin.id, sessionId, extraMinutes);
    revalidatePath('/admin/sessions');
    revalidatePath(`/admin/sessions/${sessionId}`);
    return res;
  });
}

export async function adminDeleteStudySession(sessionId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await adminDeleteStudySessionService(admin.id, sessionId);
    revalidatePath('/admin/sessions');
    return {};
  });
}

export async function adminUpdateSettings(input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const saved = await updateSettings(admin.id, input);
    revalidatePath('/admin/settings');
    revalidatePath('/');
    return saved;
  });
}

export async function adminResolveReport(reportId: string, status: 'resolved' | 'dismissed') {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await resolveReportService({ id: admin.id, isAdmin: true }, reportId, status);
    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: `report_${status}`,
      targetType: 'report',
      targetId: reportId,
    });
    revalidatePath('/admin/reports');
    return res;
  });
}

export async function adminBulkResolveReports(reportIds: string[], status: 'resolved' | 'dismissed') {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await adminBulkResolveReportsService(admin.id, reportIds, status);
    revalidatePath('/admin/reports');
    return res;
  });
}

export async function adminFixAnswer(questionId: string, correctKeys: string[]) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await quickFixAnswer(admin.id, questionId, correctKeys, { asAdmin: true });
    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'quick_fix_answer',
      targetType: 'question',
      targetId: questionId,
      metadata: { correctKeys },
    });
    return res;
  });
}
