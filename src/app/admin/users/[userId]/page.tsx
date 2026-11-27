import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { User360Client } from '@/components/admin/user-360-client';
import { getUser360Detail } from '@/lib/services/admin-service';
import { requireAdmin } from '@/lib/session';

export const metadata: Metadata = { title: 'Quản trị — Hồ sơ Giám sát Người dùng 360°' };
export const dynamic = 'force-dynamic';

export default async function AdminUser360Page({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const admin = await requireAdmin();
  const { userId } = await params;
  const detail = await getUser360Detail(userId).catch(() => null);
  if (!detail) notFound();

  return (
    <>
      <Link href="/admin/users" className="inline-block text-sm text-blue-700 hover:underline">
        ← Danh sách người dùng
      </Link>
      <User360Client
        currentAdminId={admin.id}
        data={{
          profile: {
            id: detail.profile.id,
            name: detail.profile.name,
            email: detail.profile.email,
            emailVerified: detail.profile.emailVerified,
            role: detail.profile.role,
            banned: detail.profile.banned,
            banReason: detail.profile.banReason,
            banExpires: detail.profile.banExpires ? detail.profile.banExpires.toISOString() : null,
            createdAt: detail.profile.createdAt.toISOString(),
            updatedAt: detail.profile.updatedAt.toISOString(),
          },
          accounts: detail.accounts.map((a) => ({
            id: a.id,
            providerId: a.providerId,
            hasPassword: a.hasPassword,
            createdAt: a.createdAt.toISOString(),
          })),
          sessions: detail.sessions.map((s) => ({
            id: s.id,
            ipAddress: s.ipAddress,
            userAgent: s.userAgent,
            deviceLabel: s.device.label,
            deviceType: s.device.deviceType,
            impersonatedBy: s.impersonatedBy,
            isActive: s.isActive,
            createdAt: s.createdAt.toISOString(),
            expiresAt: s.expiresAt.toISOString(),
          })),
          ownedDecks: detail.ownedDecks.map((d) => ({
            ...d,
            createdAt: d.createdAt.toISOString(),
            updatedAt: d.updatedAt.toISOString(),
          })),
          attempts: detail.attempts.map((a) => ({
            ...a,
            startedAt: a.startedAt.toISOString(),
            finishedAt: a.finishedAt ? a.finishedAt.toISOString() : null,
          })),
          learningStats: detail.learningStats,
          weakQuestions: detail.weakQuestions,
          starredQuestions: detail.starredQuestions,
          imports: detail.imports.map((imp) => ({
            id: imp.id,
            deckId: imp.deckId,
            fileNames: imp.fileNames,
            success: imp.success,
            durationMs: imp.durationMs,
            stats: imp.stats,
            errorMessage: imp.errorMessage,
            createdAt: imp.createdAt.toISOString(),
          })),
          reports: detail.reports.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          })),
          audits: detail.audits.map((al) => ({
            id: al.id,
            actorEmail: al.actorEmail,
            action: al.action,
            targetType: al.targetType,
            targetId: al.targetId,
            metadata: al.metadata,
            createdAt: al.createdAt.toISOString(),
          })),
        }}
      />
    </>
  );
}
