import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Xem lại bài làm' };
export const dynamic = 'force-dynamic';

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ deckId: string; sessionId: string }>;
}) {
  const { deckId, sessionId } = await params;
  await requireUser(`/decks/${deckId}/results/${sessionId}`);
  redirect(`/decks/${deckId}/attempts/${sessionId}/review`);
}
