import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ResultsView } from '@/components/study/results-view';
import { ActionError } from '@/lib/action-error';
import { requireUser } from '@/lib/session';
import { getResults } from '@/lib/services/study-service';

export const metadata: Metadata = { title: 'Kết quả' };
export const dynamic = 'force-dynamic';

export default async function ResultsPage({ params }: { params: Promise<{ deckId: string; sessionId: string }> }) {
  const { deckId, sessionId } = await params;
  const user = await requireUser(`/decks/${deckId}/results/${sessionId}`);
  let results;
  try {
    results = await getResults(user.id, sessionId);
  } catch (err) {
    if (err instanceof ActionError) notFound();
    throw err;
  }
  if (results.session.deckId !== deckId) notFound();
  if (!results.session.finishedAt) redirect(`/decks/${deckId}/study?session=${sessionId}`);
  return <ResultsView results={results} />;
}
