import type { Metadata } from 'next';
import { ReportsList, type ReportRow } from '@/components/reports-list';
import { listReportsForOwner, REASON_LABEL } from '@/lib/services/question-service';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Báo lỗi nhận được' };
export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const user = await requireUser('/reports');
  const list = await listReportsForOwner(user.id);
  const rows: ReportRow[] = list.map((r) => ({
    id: r.id,
    reasonLabel: REASON_LABEL[r.reason],
    note: r.note,
    status: r.status,
    deckId: r.deckId,
    deckTitle: r.deckTitle,
    originalNumber: r.originalNumber,
    chapterTitle: r.chapterTitle,
    stem: r.stem,
    createdAt: r.createdAt.toISOString(),
  }));
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Báo lỗi nhận được</h1>
        <p className="text-slate-600">Những câu hỏi trong bộ đề của bạn mà người khác báo là có vấn đề.</p>
      </div>
      <ReportsList rows={rows} />
    </div>
  );
}
