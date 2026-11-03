import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Breadcrumb } from '@/components/lms/breadcrumb';
import { SummaryClient } from '@/components/attempt/summary-client';
import { getAttemptSummary } from '@/lib/queries/attempt';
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
  const user = await requireUser(`/decks/${deckId}/attempts/${sessionId}/summary`);
  try {
    const data = await getAttemptSummary(user.id, sessionId);
    const sessionTitle = formatSessionTitle(data.session.title, data.session.mode);
    return {
      title: `${LMS_I18N.summaryTitle} · ${sessionTitle} · ${data.deck.title}`,
    };
  } catch {
    return {
      title: LMS_I18N.summaryTitle,
    };
  }
}

export default async function AttemptSummaryPage({
  params,
}: {
  params: Promise<{ deckId: string; sessionId: string }>;
}) {
  const { deckId, sessionId } = await params;
  const user = await requireUser(`/decks/${deckId}/attempts/${sessionId}/summary`);

  const data = await getAttemptSummary(user.id, sessionId);

  if (data.session.deckId !== deckId) {
    notFound();
  }

  // Nếu lượt đã nộp/kết thúc thì chuyển sang trang xem lại
  if (data.session.state === 'finished') {
    redirect(`/decks/${deckId}/attempts/${sessionId}/review`);
  }

  const breadcrumbItems = [
    { label: LMS_I18N.home, href: '/dashboard' },
    { label: LMS_I18N.myDecks, href: '/dashboard' },
    { label: data.deck.title, href: `/decks/${deckId}` },
    {
      label: LMS_I18N.attempt(data.session.attemptNumber),
      href: `/decks/${deckId}/attempts/${sessionId}?page=${data.session.currentPage}`,
    },
    { label: LMS_I18N.summaryTitle },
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
          {sessionTitle} · {data.deck.title}
        </h1>
      </div>

      <SummaryClient
        session={data.session}
        deck={data.deck}
        items={data.items}
        unansweredCount={data.unansweredCount}
        flaggedCount={data.flaggedCount}
        serverNow={data.serverNow}
      />
    </div>
  );
}
