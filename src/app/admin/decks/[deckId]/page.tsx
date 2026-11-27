import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeckAdminControls } from '@/components/admin/deck-admin-client';
import { QuestionsPreview } from '@/components/admin/questions-preview';
import { getDeckDetail } from '@/lib/services/admin-service';
import { loadReviewData } from '@/lib/services/review-service';
import { markingLabel } from '@/lib/parser';

export const metadata: Metadata = { title: 'Quản trị — Chi tiết & Chỉnh sửa Bộ đề' };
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
  const { deck, chapters, analytics } = detail;
  const data = await loadReviewData(deck.id);
  const summary = deck.parseSummary;

  return (
    <>
      <Link href="/admin/decks" className="inline-block text-sm text-blue-700 hover:underline">
        ← Danh sách bộ đề
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{deck.title}</h1>
        <p className="text-slate-600">
          Của{' '}
          <Link href={`/admin/users/${deck.ownerId}`} className="font-medium text-blue-700 hover:underline">
            {deck.ownerName} ({deck.ownerEmail})
          </Link>{' '}
          · {deck.questionCount} câu · {chapters.length} chương ·{' '}
          {deck.status === 'ready' ? 'sẵn sàng' : 'nháp'} · tạo {deck.createdAt.toLocaleDateString('vi-VN')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Tổng câu hợp lệ</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{deck.questionCount}</p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Tổng lượt làm bài</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{analytics.totalAttempts}</p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Số học viên tham gia</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{analytics.uniqueStudents}</p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Điểm trung bình</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {analytics.avgScoreOn10 !== null ? `${analytics.avgScoreOn10.toFixed(2)}/10` : '—'}
          </p>
        </div>
      </div>

      <DeckAdminControls
        deck={{
          id: deck.id,
          title: deck.title,
          subject: deck.subject,
          status: deck.status,
          visibility: deck.visibility,
          ownerEmail: deck.ownerEmail,
        }}
      />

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

      {analytics.hardestQuestions.length > 0 ? (
        <section className="rounded-2xl border bg-white p-4">
          <h2 className="mb-2 font-semibold">Các câu hỏi nhiều người làm sai nhất trong bộ đề này</h2>
          <ul className="divide-y text-sm">
            {analytics.hardestQuestions.map((hq) => (
              <li key={hq.questionId} className="flex items-start justify-between gap-3 py-2">
                <span className="text-slate-800">
                  <b>Câu {hq.originalNumber ?? '?'}.</b> {hq.stem}
                </span>
                <span className="shrink-0 text-xs font-semibold text-red-600">
                  Sai {hq.answered - hq.correct}/{hq.answered} lần
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <QuestionsPreview deckId={deck.id} data={data} />
    </>
  );
}
