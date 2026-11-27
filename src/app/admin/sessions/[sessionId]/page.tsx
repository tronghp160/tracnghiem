import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SessionDetailClient } from '@/components/admin/session-detail-client';
import { getAdminStudySessionDetail } from '@/lib/services/admin-service';

export const metadata: Metadata = { title: 'Quản trị — Soi Chi tiết Bài làm' };
export const dynamic = 'force-dynamic';

export default async function AdminSessionDetailPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const detail = await getAdminStudySessionDetail(sessionId);
  if (!detail) notFound();

  return (
    <>
      <Link href="/admin/sessions" className="inline-block text-sm text-blue-700 hover:underline">
        ← Danh sách lượt làm bài
      </Link>
      <SessionDetailClient
        session={{
          ...detail.session,
          startedAt: detail.session.startedAt.toISOString(),
          finishedAt: detail.session.finishedAt ? detail.session.finishedAt.toISOString() : null,
        }}
        items={detail.items.map((it) => ({
          ...it,
          answeredAt: it.answeredAt ? it.answeredAt.toISOString() : null,
        }))}
      />
    </>
  );
}
