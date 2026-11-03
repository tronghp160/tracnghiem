import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Breadcrumb } from '@/components/lms/breadcrumb';
import { AttemptClient } from '@/components/attempt/attempt-client';
import { getAttemptPage } from '@/lib/queries/attempt';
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
  const user = await requireUser(`/decks/${deckId}/attempts/${sessionId}`);
  try {
    const data = await getAttemptPage(user.id, sessionId, 0);
    const sessionTitle = formatSessionTitle(data.session.title, data.session.mode);
    return {
      title: `${sessionTitle} · ${data.deck.title}`,
    };
  } catch {
    return {
      title: 'Làm bài thi',
    };
  }
}

export default async function AttemptPage({
  params,
  searchParams,
}: {
  params: Promise<{ deckId: string; sessionId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { deckId, sessionId } = await params;
  const { page } = await searchParams;
  const user = await requireUser(`/decks/${deckId}/attempts/${sessionId}`);

  const pageNum = Math.max(0, parseInt(page ?? '0', 10) || 0);
  const data = await getAttemptPage(user.id, sessionId, pageNum);

  if (data.session.deckId !== deckId) {
    notFound();
  }

  // Nếu lượt đã nộp/kết thúc thì chuyển sang trang xem lại
  if (data.session.state === 'finished' || data.session.finishedAt) {
    redirect(`/decks/${deckId}/attempts/${sessionId}/review`);
  }

  const breadcrumbItems = [
    { label: LMS_I18N.home, href: '/dashboard' },
    { label: LMS_I18N.myDecks, href: '/dashboard' },
    { label: data.deck.title, href: `/decks/${deckId}` },
    { label: LMS_I18N.attempt(data.session.attemptNumber) },
  ];

  return (
    <div className="space-y-4">
      {/* Breadcrumb & H1 Heading */}
      <div className="space-y-1">
        <div className="hidden sm:block">
          <Breadcrumb items={breadcrumbItems} />
        </div>
        <h1 className="text-base font-semibold tracking-tight text-[var(--lms-text)] sm:text-xl lg:text-2xl">
          {formatSessionTitle(data.session.title, data.session.mode)} · {data.deck.title}
        </h1>
      </div>

      {/* Main Attempt UI */}
      <AttemptClient
        key={`${sessionId}_page_${data.session.currentPage}`}
        session={data.session}
        deck={data.deck}
        questions={data.questionsOfPage}
        navItems={data.navItems}
        serverNow={data.serverNow}
        pageCount={data.pageCount}
      />
    </div>
  );
}
