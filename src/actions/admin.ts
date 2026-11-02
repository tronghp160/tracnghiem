'use server';

import { revalidatePath } from 'next/cache';
import { getActionAdmin, runAction } from '@/lib/action';
import {
  adminDeleteDeck as adminDeleteDeckService,
  banUser,
  deleteUser,
  resetUserPassword,
  setUserRole,
  unbanUser,
  updateSettings,
} from '@/lib/services/admin-service';
import { quickFixAnswer, resolveReport as resolveReportService } from '@/lib/services/question-service';

// Every admin action starts with getActionAdmin(): non-admins get a plain error, nothing is executed.

export async function adminSetRole(userId: string, role: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await setUserRole(admin.id, userId, role);
    revalidatePath('/admin/users');
    return res;
  });
}

export async function adminBanUser(userId: string, reason: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await banUser(admin.id, userId, reason);
    revalidatePath('/admin/users');
    return {};
  });
}

export async function adminUnbanUser(userId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await unbanUser(admin.id, userId);
    revalidatePath('/admin/users');
    return {};
  });
}

export async function adminResetPassword(userId: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    return resetUserPassword(admin.id, userId);
  });
}

export async function adminDeleteUser(userId: string, confirmEmail: string) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    await deleteUser(admin.id, userId, confirmEmail);
    revalidatePath('/admin/users');
    return {};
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

export async function adminUpdateSettings(input: unknown) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const saved = await updateSettings(admin.id, input);
    revalidatePath('/admin/settings');
    return saved;
  });
}

export async function adminResolveReport(reportId: string, status: 'resolved' | 'dismissed') {
  return runAction(async () => {
    const admin = await getActionAdmin();
    const res = await resolveReportService({ id: admin.id, isAdmin: true }, reportId, status);
    revalidatePath('/admin/reports');
    return res;
  });
}

export async function adminFixAnswer(questionId: string, correctKeys: string[]) {
  return runAction(async () => {
    const admin = await getActionAdmin();
    return quickFixAnswer(admin.id, questionId, correctKeys, { asAdmin: true });
  });
}
