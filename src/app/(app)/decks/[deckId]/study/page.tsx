import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Làm bài' };
export const dynamic = 'force-dynamic';

export default async function StudyPage({
  params,
  searchParams,
}: {
  params: Promise<{ deckId: string }>;
  searchParams: Promise<{ session?: string }>;
}) {
  const { deckId } = await params;
  const { session: sessionId } = await searchParams;
  await requireUser(`/decks/${deckId}/study?session=${sessionId ?? ''}`);

  if (sessionId) {
    redirect(`/decks/${deckId}/attempts/${sessionId}?page=0`);
  }
  redirect(`/decks/${deckId}`);
}
