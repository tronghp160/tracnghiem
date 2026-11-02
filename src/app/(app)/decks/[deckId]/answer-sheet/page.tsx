import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PrintButton } from '@/components/print-button';
import { getOwnedDeck } from '@/lib/queries/decks';
import { loadReviewData } from '@/lib/services/review-service';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Bảng đáp án' };
export const dynamic = 'force-dynamic';

export default async function AnswerSheetPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  const user = await requireUser(`/decks/${deckId}/answer-sheet`);
  const deck = await getOwnedDeck(user.id, deckId);
  if (!deck) notFound();
  const data = await loadReviewData(deck.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Bảng đáp án — {deck.title}</h1>
          <p className="text-slate-600">So sánh nhanh với file gốc. Bấm &quot;In&quot; để in hoặc lưu thành PDF.</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/decks/${deck.id}/review`} className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium hover:bg-slate-50">
            Về màn đối chiếu
          </Link>
          <PrintButton />
        </div>
      </div>

      <h1 className="hidden text-xl font-bold print:block">Bảng đáp án — {deck.title}</h1>

      {data.chapters.map((c) => (
        <section key={c.id} className="break-inside-avoid">
          <h2 className="mb-2 text-lg font-semibold">{c.title}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5 print:grid-cols-8">
            {(data.questions[c.id] ?? []).map((q) => (
              <li
                key={q.id}
                className={`rounded border px-2 py-1.5 text-center text-sm font-semibold ${q.excluded ? 'text-slate-400 line-through' : ''} ${q.correctKeys.length === 0 ? 'border-red-300 text-red-700' : 'border-slate-300'}`}
              >
                {q.originalNumber ?? '?'}-{q.correctKeys.join('') || '?'}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
