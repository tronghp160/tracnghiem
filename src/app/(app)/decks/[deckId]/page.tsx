import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DeckActions } from '@/components/deck/deck-actions';
import { DraftNotice, LmsDeckLauncher } from '@/components/deck/lms-deck-launcher';
import { Breadcrumb } from '@/components/lms/breadcrumb';
import { Progress } from '@/components/ui/progress';
import { getOwnedDeck } from '@/lib/queries/decks';
import { getDeckAttempts } from '@/lib/queries/attempt';
import { requireUser } from '@/lib/session';
import { getDeckOverview, getDeckPartsOverview } from '@/lib/services/study-service';
import { LMS_I18N } from '@/lib/i18n/vi';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ deckId: string }>;
}): Promise<Metadata> {
  const { deckId } = await params;
  const user = await requireUser(`/decks/${deckId}`);
  const deck = await getOwnedDeck(user.id, deckId);
  return {
    title: deck ? deck.title : 'Bộ đề',
  };
}

export default async function DeckPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  const user = await requireUser(`/decks/${deckId}`);
  const deck = await getOwnedDeck(user.id, deckId);
  if (!deck) notFound();

  const [overview, attemptsData, partsOverview] = await Promise.all([
    getDeckOverview(user.id, deck.id),
    getDeckAttempts(deck.id, user.id, 1, 10),
    deck.status === 'ready' ? getDeckPartsOverview(user.id, deck.id, 25) : Promise.resolve(undefined),
  ]);

  const donePct = overview.total > 0 ? Math.round((overview.answered / overview.total) * 100) : 0;
  const correctPct = overview.answered > 0 ? Math.round((overview.correct / overview.answered) * 100) : 0;

  const breadcrumbItems = [
    { label: LMS_I18N.home, href: '/dashboard' },
    { label: LMS_I18N.myDecks, href: '/dashboard' },
    { label: deck.title },
  ];

  return (
    <div className="lms mx-auto w-full max-w-4xl space-y-6">
      {/* Breadcrumb & Deck Header */}
      <div className="space-y-3">
        <Breadcrumb items={breadcrumbItems} />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight text-[var(--lms-text)]" data-testid="deck-title">
              {deck.title}
            </h1>
            {deck.subject ? (
              <p className="text-sm text-[var(--lms-text-muted)]">{deck.subject}</p>
            ) : null}
          </div>
          <DeckActions deckId={deck.id} title={deck.title} subject={deck.subject} />
        </div>

        {/* Overview Stats Bar */}
        <div className="grid grid-cols-3 gap-3 rounded border border-[var(--lms-border)] bg-white p-4 text-center shadow-xs">
          <div>
            <p className="text-2xl font-bold text-[var(--lms-text)]" data-testid="total-questions">
              {deck.status === 'ready' ? overview.total : deck.questionCount}
            </p>
            <p className="text-xs text-[var(--lms-text-muted)]">câu hỏi</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-[var(--lms-primary)]" data-testid="done-percent">
              {donePct}%
            </p>
            <p className="text-xs text-[var(--lms-text-muted)]">đã làm</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-green-700" data-testid="correct-percent">
              {overview.answered > 0 ? `${correctPct}%` : '—'}
            </p>
            <p className="text-xs text-[var(--lms-text-muted)]">đúng</p>
          </div>
          <Progress value={donePct} className="col-span-3 h-2" aria-label="Tiến độ bộ đề" />
        </div>
      </div>

      {deck.status === 'draft' ? (
        <DraftNotice deckId={deck.id} />
      ) : (
        <LmsDeckLauncher
          deckId={deck.id}
          overview={overview}
          pastAttempts={attemptsData.attempts}
          highestScore={attemptsData.highestScore}
          initialPartsOverview={partsOverview}
        />
      )}
    </div>
  );
}
