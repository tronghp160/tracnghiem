'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Flag, Loader2 } from 'lucide-react';
import { finishAttemptAction } from '@/actions/attempt';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  LmsTable,
  LmsTableBody,
  LmsTableCell,
  LmsTableHead,
  LmsTableHeaderCell,
  LmsTableRow,
} from '@/components/lms/lms-table';
import { LmsButton } from '@/components/lms/lms-button';
import { NavigationBlock } from './navigation-block';
import { TimerBlock } from './timer-block';
import { LMS_I18N } from '@/lib/i18n/vi';
import { pageOfSlot } from '@/lib/attempt/pure';

export interface SummaryItem {
  slot: number;
  questionId: string;
  answered: boolean;
  flagged: boolean;
  checked: boolean;
  isCorrect: boolean | null;
}

export interface SummaryClientProps {
  session: {
    id: string;
    deckId: string;
    title: string;
    mode: 'practice' | 'exam' | 'wrong_review' | 'starred';
    attemptNumber: number;
    timeLimitSec: number | null;
    startedAt: string;
    currentPage: number;
    questionsPerPage: number;
    state: string;
  };
  deck: {
    id: string;
    title: string;
    isOwner: boolean;
  };
  items: SummaryItem[];
  unansweredCount: number;
  flaggedCount: number;
  serverNow: number;
}

export function SummaryClient({
  session,
  deck,
  items,
  unansweredCount,
  flaggedCount,
  serverNow,
}: SummaryClientProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isPractice = session.mode !== 'exam';

  async function handleConfirmSubmit() {
    setSubmitting(true);
    try {
      const res = await finishAttemptAction(session.id);
      if (res.ok) {
        toast.success('Đã nộp bài thành công');
        router.push(`/decks/${deck.id}/attempts/${session.id}/review`);
      } else {
        toast.error(res.error || 'Lỗi khi nộp bài');
        setSubmitting(false);
      }
    } catch {
      toast.error('Lỗi mạng khi nộp bài');
      setSubmitting(false);
    }
  }

  function handleTimerExpire() {
    toast.info('Đã hết thời gian. Bài làm được nộp tự động.');
    void handleConfirmSubmit();
  }

  function handleSelectSlot(slot: number) {
    const page = pageOfSlot(slot, session.questionsPerPage);
    router.push(`/decks/${deck.id}/attempts/${session.id}?page=${page}#q${slot}`);
  }

  return (
    <div className="space-y-6">
      {/* 2-column layout: Table on left + Sidebar on right */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Left Column: Summary Table & Submit Actions */}
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-[var(--lms-text)] sm:text-xl">
            {LMS_I18N.summaryTitle}
          </h2>

          <div className="overflow-hidden rounded border border-[var(--lms-border)] bg-white shadow-xs">
            <LmsTable>
              <LmsTableHead>
                <LmsTableRow>
                  <LmsTableHeaderCell className="w-28 text-left">Câu hỏi</LmsTableHeaderCell>
                  <LmsTableHeaderCell className="text-left">Trạng thái</LmsTableHeaderCell>
                  {isPractice && (
                    <LmsTableHeaderCell className="w-32 text-left">Kết quả</LmsTableHeaderCell>
                  )}
                </LmsTableRow>
              </LmsTableHead>
              <LmsTableBody>
                {items.map((item) => {
                  const targetPage = pageOfSlot(item.slot, session.questionsPerPage);
                  const returnUrl = `/decks/${deck.id}/attempts/${session.id}?page=${targetPage}#q${item.slot}`;

                  return (
                    <LmsTableRow key={item.slot}>
                      <LmsTableCell className="font-medium">
                        <Link
                          href={returnUrl}
                          className="inline-flex items-center gap-1.5 text-[var(--lms-primary)] hover:underline"
                        >
                          <span>{item.slot}</span>
                          {item.flagged && (
                            <span title="Đã đặt cờ">
                              <Flag className="size-3.5 fill-current text-[var(--lms-flag)]" />
                            </span>
                          )}
                        </Link>
                      </LmsTableCell>

                      <LmsTableCell>
                        {item.answered ? (
                          <span className="text-[var(--lms-text)]">{LMS_I18N.answered}</span>
                        ) : (
                          <span className="font-semibold text-[var(--lms-wrong)]">
                            {LMS_I18N.notAnswered}
                          </span>
                        )}
                      </LmsTableCell>

                      {isPractice && (
                        <LmsTableCell>
                          {item.checked ? (
                            item.isCorrect ? (
                              <span className="font-semibold text-[var(--lms-correct)]">
                                {LMS_I18N.correct}
                              </span>
                            ) : (
                              <span className="font-semibold text-[var(--lms-wrong)]">
                                {LMS_I18N.wrong}
                              </span>
                            )
                          ) : (
                            <span className="text-[var(--lms-text-muted)]">—</span>
                          )}
                        </LmsTableCell>
                      )}
                    </LmsTableRow>
                  );
                })}
              </LmsTableBody>
            </LmsTable>
          </div>

          {/* Action buttons below table */}
          <div className="flex flex-col items-center justify-center space-y-4 pt-2 text-center">
            <LmsButton
              variant="secondary"
              onClick={() =>
                router.push(
                  `/decks/${deck.id}/attempts/${session.id}?page=${session.currentPage}`,
                )
              }
              className="h-10 px-6 text-sm"
            >
              {LMS_I18N.backToAttempt}
            </LmsButton>

            {session.timeLimitSec && (
              <div className="text-xs text-[var(--lms-text-muted)] space-y-1">
                <div>
                  <TimerBlock
                    startedAt={session.startedAt}
                    timeLimitSec={session.timeLimitSec}
                    serverNow={serverNow}
                    onExpire={handleTimerExpire}
                    compact
                    className="text-base"
                  />
                </div>
                <p>{LMS_I18N.autoSubmitWarning}</p>
              </div>
            )}

            <LmsButton
              variant="primary"
              onClick={() => setConfirmOpen(true)}
              className="h-11 px-8 text-base font-semibold"
            >
              {LMS_I18N.submitAndFinish}
            </LmsButton>
          </div>
        </div>

        {/* Right Column: Navigation Sidebar */}
        <aside className="hidden space-y-4 lg:sticky lg:top-4 lg:block" aria-label="Bảng điều hướng">
          <NavigationBlock
            items={items}
            currentSlots={[]}
            onSelectSlot={handleSelectSlot}
            onFinishAttempt={() => setConfirmOpen(true)}
            columns={7}
          />
        </aside>
      </div>

      {/* Confirmation AlertDialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="lms sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-[var(--lms-text)]">
              {LMS_I18N.confirmSubmitTitle}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-[var(--lms-text-muted)]">
                <p>{LMS_I18N.confirmSubmitWarning}</p>
                {unansweredCount > 0 && (
                  <p className="font-medium text-[var(--lms-wrong)]">
                    {LMS_I18N.unansweredWarning(unansweredCount)}
                  </p>
                )}
                {flaggedCount > 0 && (
                  <p className="text-[var(--lms-text)]">
                    {LMS_I18N.flaggedWarning(flaggedCount)}
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-3">
            <AlertDialogCancel disabled={submitting}>
              {LMS_I18N.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmSubmit();
              }}
              disabled={submitting}
              className="bg-[var(--lms-primary)] text-white hover:bg-[var(--lms-primary-hover)]"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Đang nộp...
                </>
              ) : (
                LMS_I18N.submitAndFinish
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
