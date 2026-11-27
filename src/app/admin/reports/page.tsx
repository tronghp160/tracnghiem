import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager, SearchForm } from '@/components/admin/pager';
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
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status === 'open' || sp.status === 'resolved' || sp.status === 'dismissed' ? sp.status : undefined;
  const data = await listAllReports({ status, q: sp.q, page: sp.page });
  const rows: AdminReportRow[] = data.rows.map((r) => ({
    id: r.id,
    reasonLabel: REASON_LABEL[r.reason],
    note: r.note,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    reporterId: r.reporterId,
    reporterEmail: r.reporterEmail,
    ownerEmail: r.ownerEmail,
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
      <div>
        <h1 className="text-2xl font-bold">Báo lỗi</h1>
        <p className="text-sm text-slate-600">
          Kiểm tra các câu hỏi bị người dùng báo sai đáp án hoặc lỗi chính tả, sửa trực tiếp nội dung và tự động chấm lại điểm.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SearchForm action="/admin/reports" q={sp.q} placeholder="Tìm theo nội dung câu hỏi, bộ đề hoặc ghi chú" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo trạng thái">
          {FILTERS.map((f) => {
            const next = new URLSearchParams();
            if (f.value) next.set('status', f.value);
            if (sp.q) next.set('q', sp.q);
            const qs = next.toString();
            return (
              <Link
                key={f.label}
                href={qs ? `/admin/reports?${qs}` : '/admin/reports'}
                aria-current={status === f.value ? 'true' : undefined}
                className={cn(
                  'inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-medium',
                  status === f.value ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white hover:border-slate-400',
                )}
              >
                {f.label}
              </Link>
            );
          })}
        </div>
      </div>

      <ReportsAdmin rows={rows} />
      <Pager
        basePath="/admin/reports"
        params={{ status, q: sp.q }}
        page={data.page}
        pageCount={data.pageCount}
        total={data.total}
      />
    </>
  );
}
