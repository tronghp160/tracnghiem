import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { getOwnedDeck, listChapters } from '@/lib/queries/decks';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Bộ đề' };
export const dynamic = 'force-dynamic';

export default async function DeckPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  const user = await requireUser(`/decks/${deckId}`);
  const deck = await getOwnedDeck(user.id, deckId);
  if (!deck) notFound();
  const chapters = await listChapters(deck.id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold" data-testid="deck-title">{deck.title}</h1>
      <p className="text-slate-600">
        {deck.questionCount} câu · {chapters.length} chương
      </p>
      <Button asChild variant="outline">
        <Link href={`/decks/${deck.id}/review`}>Sửa đề</Link>
      </Button>
    </div>
  );
}
