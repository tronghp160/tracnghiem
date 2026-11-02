import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getOwnedDeck, listChapters } from '@/lib/queries/decks';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Đối chiếu bộ đề' };
export const dynamic = 'force-dynamic';

export default async function ReviewPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  const user = await requireUser(`/decks/${deckId}/review`);
  const deck = await getOwnedDeck(user.id, deckId);
  if (!deck) notFound();
  const chapters = await listChapters(deck.id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{deck.title}</h1>
      <p className="text-slate-600">
        {deck.questionCount} câu · {chapters.length} chương — màn hình đối chiếu sẽ có ở Phase 4.
      </p>
    </div>
  );
}
