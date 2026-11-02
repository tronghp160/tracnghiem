import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { StudyClient } from '@/components/study/study-client';
import { ActionError } from '@/lib/action-error';
import { requireUser } from '@/lib/session';
import { getSessionView } from '@/lib/services/study-service';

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
  const user = await requireUser(`/decks/${deckId}/study?session=${sessionId ?? ''}`);
  if (!sessionId) redirect(`/decks/${deckId}`);

  let view;
  try {
    view = await getSessionView(user.id, sessionId);
  } catch (err) {
    if (err instanceof ActionError) notFound();
    throw err;
  }
  if (view.session.deckId !== deckId) notFound();
  if (view.session.finishedAt) redirect(`/decks/${deckId}/results/${sessionId}`);

  return <StudyClient key={sessionId} view={view} />;
}
