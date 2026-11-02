import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { QuestionsPreview } from '@/components/admin/questions-preview';
import { getDeckDetail } from '@/lib/services/admin-service';
import { loadReviewData } from '@/lib/services/review-service';
import { markingLabel } from '@/lib/parser';

export const metadata: Metadata = { title: 'Quản trị — Chi tiết bộ đề' };
export const dynamic = 'force-dynamic';

export default async function AdminDeckDetailPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  let detail;
  try {
    detail = await getDeckDetail(deckId);
  } catch {
    notFound();
  }
  if (!detail) notFound();
  const { deck, chapters } = detail;
  const data = await loadReviewData(deck.id);
  const summary = deck.parseSummary;

  return (
    <>
      <Link href="/admin/decks" className="text-sm text-blue-700 hover:underline">
        ← Danh sách bộ đề
      </Link>
      <h1 className="text-2xl font-bold">{deck.title}</h1>
      <p className="text-slate-600">
        Của {deck.ownerName} ({deck.ownerEmail}) · {deck.questionCount} câu · {chapters.length} chương ·{' '}
        {deck.status === 'ready' ? 'sẵn sàng' : 'nháp'} · tạo {deck.createdAt.toLocaleDateString('vi-VN')}
      </p>

      <section className="rounded-2xl border bg-white p-4" aria-labelledby="summary-title">
        <h2 id="summary-title" className="mb-2 font-semibold">
          Kết quả đọc file (parseSummary)
        </h2>
        {summary ? (
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <dt className="text-slate-600">Cách đánh dấu đáp án</dt>
            <dd>{summary.markingMethod.label ?? markingLabel(summary.markingMethod.feature, summary.markingMethod.value)}</dd>
            <dt className="text-slate-600">Độ phủ nhận diện</dt>
            <dd>{Math.round(summary.markingMethod.coverage * 100)}%</dd>
            <dt className="text-slate-600">Thời gian đọc</dt>
            <dd>{summary.durationMs} ms</dd>
            <dt className="text-slate-600">Cảnh báo / lỗi theo loại</dt>
            <dd>
              {Object.entries(summary.issueCounts).length === 0
                ? 'Không có'
                : Object.entries(summary.issueCounts)
                    .map(([k, v]) => `${k}×${v}`)
                    .join(', ')}
            </dd>
            <dt className="text-slate-600">File nguồn</dt>
            <dd>{deck.sourceFiles.map((f) => f.name).join(', ') || '—'}</dd>
          </dl>
        ) : (
          <p className="text-sm text-slate-600">Không có thông tin.</p>
        )}
        {summary && summary.warnings.length > 0 ? (
          <ul className="mt-2 list-disc pl-5 text-sm text-amber-800">
            {summary.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </section>

      <QuestionsPreview data={data} />
    </>
  );
}
