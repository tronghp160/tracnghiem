import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/lms/breadcrumb';
import { ReviewClient } from '@/components/attempt/review-client';
import { getAttemptReview } from '@/lib/queries/attempt';
import { requireUser } from '@/lib/session';
import { LMS_I18N } from '@/lib/i18n/vi';

export const dynamic = 'force-dynamic';

function formatSessionTitle(title: string, mode: string): string {
  if (title === 'exam' || (mode === 'exam' && title === mode)) return 'Thi thử';
  if (title === 'practice' || (mode === 'practice' && title === mode)) return 'Luyện tập';
  if (title === 'wrong_review' || (mode === 'wrong_review' && title === mode)) return 'Ôn câu sai';
  if (title === 'starred' || (mode === 'starred' && title === mode)) return 'Câu đặt cờ';
  return title;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ deckId: string; sessionId: string }>;
}): Promise<Metadata> {
  const { deckId, sessionId } = await params;
  const user = await requireUser(`/decks/${deckId}/attempts/${sessionId}/review`);
  try {
    const data = await getAttemptReview(user.id, sessionId);
    const sessionTitle = formatSessionTitle(data.session.title, data.session.mode);
    return {
      title: `${LMS_I18N.reviewTitle} · ${sessionTitle} · ${data.deck.title}`,
    };
  } catch {
    return {
      title: LMS_I18N.reviewTitle,
    };
  }
}

export default async function AttemptReviewPage({
  params,
}: {
  params: Promise<{ deckId: string; sessionId: string }>;
}) {
  const { deckId, sessionId } = await params;
  const user = await requireUser(`/decks/${deckId}/attempts/${sessionId}/review`);

  const data = await getAttemptReview(user.id, sessionId);

  if (data.session.deckId !== deckId) {
    notFound();
  }

  const breadcrumbItems = [
    { label: LMS_I18N.home, href: '/dashboard' },
    { label: LMS_I18N.myDecks, href: '/dashboard' },
    { label: data.deck.title, href: `/decks/${deckId}` },
    {
      label: LMS_I18N.attempt(data.session.attemptNumber),
      href: `/decks/${deckId}/attempts/${sessionId}/summary`,
    },
    { label: LMS_I18N.reviewTitle },
  ];

  const sessionTitle = formatSessionTitle(data.session.title, data.session.mode);

  return (
    <div className="space-y-4">
      {/* Breadcrumb & H1 Heading */}
      <div className="space-y-1">
        <div className="hidden sm:block">
          <Breadcrumb items={breadcrumbItems} />
        </div>
        <h1 className="text-base font-semibold tracking-tight text-[var(--lms-text)] sm:text-xl lg:text-2xl">
          {LMS_I18N.reviewTitle}: {sessionTitle} · {data.deck.title}
        </h1>
      </div>

      <ReviewClient
        session={data.session}
        deck={data.deck}
        questions={data.questions}
        navItems={data.navItems}
      />
    </div>
  );
}
