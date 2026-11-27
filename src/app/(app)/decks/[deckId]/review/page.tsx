import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReviewApp } from '@/components/review/review-app';
import { getOwnedDeck } from '@/lib/queries/decks';
import { isAdminUser, requireUser } from '@/lib/session';
import { loadReviewData } from '@/lib/services/review-service';

export const metadata: Metadata = { title: 'Đối chiếu bộ đề' };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function ReviewPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  const user = await requireUser(`/decks/${deckId}/review`);
  const deck = await getOwnedDeck(user.id, deckId, { asAdmin: isAdminUser(user) });
  if (!deck) notFound();
  const data = await loadReviewData(deck.id);

  return <ReviewApp deckId={deck.id} title={deck.title} status={deck.status} data={data} />;
}
