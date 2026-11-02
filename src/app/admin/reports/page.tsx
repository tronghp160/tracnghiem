import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager } from '@/components/admin/pager';
import { ReportsAdmin, type AdminReportRow } from '@/components/admin/reports-admin';
import { listAllReports } from '@/lib/services/admin-service';
import { REASON_LABEL } from '@/lib/services/question-service';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Báo lỗi' };
export const dynamic = 'force-dynamic';

const FILTERS = [
  { value: undefined, label: 'Tất cả' },
  { value: 'open', label: 'Đang chờ' },
  { value: 'resolved', label: 'Đã xử lý' },
  { value: 'dismissed', label: 'Đã bỏ qua' },
] as const;

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status === 'open' || sp.status === 'resolved' || sp.status === 'dismissed' ? sp.status : undefined;
  const data = await listAllReports({ status, page: sp.page });
  const rows: AdminReportRow[] = data.rows.map((r) => ({
    id: r.id,
    reasonLabel: REASON_LABEL[r.reason],
    note: r.note,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    reporterEmail: r.reporterEmail,
    deckId: r.deckId,
    deckTitle: r.deckTitle,
    questionId: r.questionId,
    originalNumber: r.originalNumber,
    stem: r.stem,
    options: r.options,
    correctKeys: r.correctKeys,
  }));
  return (
    <>
      <h1 className="text-2xl font-bold">Báo lỗi</h1>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo trạng thái">
        {FILTERS.map((f) => (
          <Link
            key={f.label}
            href={f.value ? `/admin/reports?status=${f.value}` : '/admin/reports'}
            aria-current={status === f.value ? 'true' : undefined}
            className={cn(
              'inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-medium',
              status === f.value ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white hover:border-slate-400',
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>
      <ReportsAdmin rows={rows} />
      <Pager basePath="/admin/reports" params={{ status }} page={data.page} pageCount={data.pageCount} total={data.total} />
    </>
  );
}
