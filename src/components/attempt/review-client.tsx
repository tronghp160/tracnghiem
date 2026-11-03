'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Flag, Loader2, Star, Wrench, X } from 'lucide-react';
import { startAttemptAction } from '@/actions/attempt';
import { toggleStar } from '@/actions/study';
import { Block } from '@/components/lms/block';
import { LmsButton } from '@/components/lms/lms-button';
import { NavButton } from './nav-button';
import { QuickFixDialog } from '@/components/study/quick-fix-dialog';
import { LMS_I18N, formatDateTimeVi, formatDurationVi, formatScore } from '@/lib/i18n/vi';
import { cn } from '@/lib/utils';
import type { AttemptNavItem, AttemptQuestionView } from '@/lib/queries/attempt';

export interface ReviewClientProps {
  session: {
    id: string;
    deckId: string;
    title: string;
    mode: 'practice' | 'exam' | 'wrong_review' | 'starred';
    attemptNumber: number;
    startedAt: string;
    finishedAt: string | null;
    durationSec: number | null;
    correctCount: number;
    totalCount: number;
    scoreOn10: string;
    feedbackComment: string;
  };
  deck: {
    id: string;
    title: string;
    subject: string | null;
    isOwner: boolean;
  };
  questions: AttemptQuestionView[];
  navItems: AttemptNavItem[];
}

type FilterType = 'all' | 'wrong' | 'flagged' | 'unanswered';

export function ReviewClient({
  session,
  deck,
  questions: initialQuestions,
  navItems,
}: ReviewClientProps) {
  const router = useRouter();
  const [questions, setQuestions] = useState(initialQuestions);
  const [filter, setFilter] = useState<FilterType>('all');
  const [restartingWrong, setRestartingWrong] = useState(false);
  const [quickFixQ, setQuickFixQ] = useState<AttemptQuestionView | null>(null);

  // Starred state map
  const [stars, setStars] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const q of initialQuestions) {
      init[q.id] = q.starred;
    }
    return init;
  });

  async function handleToggleStar(questionId: string) {
    const nextVal = !stars[questionId];
    setStars((prev) => ({ ...prev, [questionId]: nextVal }));
    try {
      const res = await toggleStar(questionId, nextVal);
      if (res.ok) {
        toast.success(nextVal ? LMS_I18N.savedToStarred : 'Đã bỏ lưu câu hỏi');
      } else {
        setStars((prev) => ({ ...prev, [questionId]: !nextVal }));
        toast.error(res.error || 'Lỗi khi lưu câu hỏi');
      }
    } catch {
      setStars((prev) => ({ ...prev, [questionId]: !nextVal }));
      toast.error('Lỗi kết nối khi lưu câu hỏi');
    }
  }

  async function handleRedoWrong() {
    setRestartingWrong(true);
    try {
      const res = await startAttemptAction(deck.id, {
        mode: 'wrong_review',
        fromSessionId: session.id,
      });
      if (res.ok) {
        if ('hasExisting' in res.data && res.data.hasExisting) {
          toast.info('Bạn đang có lượt thi dở: ' + res.data.existingTitle);
          router.push(`/decks/${deck.id}/attempts/${res.data.existingSessionId}?page=0`);
        } else if ('sessionId' in res.data) {
          router.push(`/decks/${deck.id}/attempts/${res.data.sessionId}?page=0`);
        }
      } else {
        toast.error(res.error || 'Không thể tạo lượt ôn câu sai');
        setRestartingWrong(false);
      }
    } catch {
      toast.error('Lỗi kết nối khi tạo lượt ôn');
      setRestartingWrong(false);
    }
  }

  const wrongCount = questions.filter((q) => q.isCorrect === false).length;
  const flaggedCount = questions.filter((q) => q.flagged).length;
  const unansweredCount = questions.filter((q) => q.chosenKey === null).length;

  const filteredQuestions = questions.filter((q) => {
    if (filter === 'wrong') return q.isCorrect === false;
    if (filter === 'flagged') return q.flagged;
    if (filter === 'unanswered') return q.chosenKey === null;
    return true;
  });

  const percentage = Math.round((session.correctCount / Math.max(1, session.totalCount)) * 100);

  return (
    <div className="space-y-6">
      {/* 2-column layout: Main Review content + Navigation Sidebar */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Main Column */}
        <div className="space-y-6">
          {/* ReviewSummaryTable (Appendix A.4) */}
          <div className="overflow-hidden rounded border border-[var(--lms-border)] bg-white shadow-xs">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-[var(--lms-border)]">
                <tr>
                  <th className="w-44 bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tableStartedAt}
                  </th>
                  <td className="px-4 py-2.5 text-[var(--lms-text)]">
                    {formatDateTimeVi(session.startedAt)}
                  </td>
                </tr>
                <tr>
                  <th className="bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tableState}
                  </th>
                  <td className="px-4 py-2.5 font-medium text-[var(--lms-text)]">
                    {LMS_I18N.stateFinished}
                  </td>
                </tr>
                <tr>
                  <th className="bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tableFinishedAt}
                  </th>
                  <td className="px-4 py-2.5 text-[var(--lms-text)]">
                    {formatDateTimeVi(session.finishedAt)}
                  </td>
                </tr>
                <tr>
                  <th className="bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tableDuration}
                  </th>
                  <td className="px-4 py-2.5 text-[var(--lms-text)]">
                    {formatDurationVi(session.durationSec)}
                  </td>
                </tr>
                <tr>
                  <th className="bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tablePoints}
                  </th>
                  <td className="px-4 py-2.5 text-[var(--lms-text)]">
                    {session.correctCount},00/{session.totalCount},00
                  </td>
                </tr>
                <tr>
                  <th className="bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tableScoreOn10}
                  </th>
                  <td className="px-4 py-2.5 font-bold text-[var(--lms-text)]">
                    {formatScore(Number(session.scoreOn10))} trên 10,00 ({percentage}%)
                  </td>
                </tr>
                <tr>
                  <th className="bg-[#F3F4F6] px-4 py-2.5 text-right font-medium text-[var(--lms-text-muted)]">
                    {LMS_I18N.tableFeedback}
                  </th>
                  <td className="px-4 py-2.5 text-[var(--lms-text)]">
                    {session.feedbackComment}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--lms-border)] pb-2 text-sm font-medium">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={cn(
                'rounded px-3 py-1.5 transition-colors',
                filter === 'all'
                  ? 'bg-[var(--lms-primary)] text-white'
                  : 'bg-white text-[var(--lms-text)] hover:bg-slate-100',
              )}
            >
              {LMS_I18N.filterAll} ({questions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('wrong')}
              className={cn(
                'rounded px-3 py-1.5 transition-colors',
                filter === 'wrong'
                  ? 'bg-[var(--lms-wrong)] text-white'
                  : 'bg-white text-[var(--lms-text)] hover:bg-slate-100',
              )}
            >
              {LMS_I18N.filterWrongOnly} ({wrongCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('flagged')}
              className={cn(
                'rounded px-3 py-1.5 transition-colors',
                filter === 'flagged'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white text-[var(--lms-text)] hover:bg-slate-100',
              )}
            >
              {LMS_I18N.filterFlaggedOnly} ({flaggedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unanswered')}
              className={cn(
                'rounded px-3 py-1.5 transition-colors',
                filter === 'unanswered'
                  ? 'bg-slate-700 text-white'
                  : 'bg-white text-[var(--lms-text)] hover:bg-slate-100',
              )}
            >
              {LMS_I18N.filterUnansweredOnly} ({unansweredCount})
            </button>
          </div>

          {/* List of Questions in Review Mode */}
          <div className="space-y-6">
            {filteredQuestions.map((q) => {
              const isUnanswered = q.chosenKey === null;
              const isCorrect = q.isCorrect === true;
              const isStarred = stars[q.id] ?? false;

              let statusLabel: string = LMS_I18N.correct;
              let statusColor = 'text-[var(--lms-correct)] font-semibold';
              if (isUnanswered) {
                statusLabel = LMS_I18N.statusSkipped;
                statusColor = 'text-[var(--lms-text-muted)]';
              } else if (!isCorrect) {
                statusLabel = LMS_I18N.wrong;
                statusColor = 'text-[var(--lms-wrong)] font-semibold';
              }

              return (
                <article
                  key={q.id}
                  id={`q${q.slot}`}
                  className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4"
                >
                  {/* Left InfoBox */}
                  <aside className="w-full shrink-0 flex-col gap-2 rounded border border-[var(--lms-border)] bg-[var(--lms-info-bg)] p-3 text-[13px] text-[var(--lms-text)] lg:flex lg:w-[150px]">
                    <div>
                      <span className="block text-xs text-[var(--lms-text-muted)]">
                        Câu hỏi
                      </span>
                      <span className="text-xl font-bold text-[var(--lms-text)]">
                        {q.slot}
                      </span>
                    </div>

                    <div className="border-t border-[var(--lms-border)] pt-2">
                      <p className={cn('text-xs', statusColor)}>{statusLabel}</p>
                      <p className="mt-1 text-xs text-[var(--lms-text-muted)]">
                        {LMS_I18N.scoreAchieved(
                          isCorrect ? '1,00' : '0,00',
                          '1,00',
                        )}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-[var(--lms-border)] pt-2">
                      {q.flagged && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--lms-flag)]">
                          <Flag className="size-3.5 fill-current" />
                          <span>{LMS_I18N.flagged}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleStar(q.id)}
                        className={cn(
                          'flex items-center gap-1.5 text-xs font-medium hover:underline',
                          isStarred ? 'text-amber-600' : 'text-[var(--lms-text-muted)]',
                        )}
                      >
                        <Star className={cn('size-3.5', isStarred && 'fill-current text-amber-500')} />
                        <span>{isStarred ? LMS_I18N.savedToStarred : LMS_I18N.saveToStarred}</span>
                      </button>

                      {deck.isOwner && (
                        <button
                          type="button"
                          onClick={() => setQuickFixQ(q)}
                          className="flex items-center gap-1 text-xs text-[var(--lms-primary)] hover:underline"
                        >
                          <Wrench className="size-3" />
                          <span>{LMS_I18N.reportOrEditQuestion}</span>
                        </button>
                      )}
                    </div>
                  </aside>

                  {/* Formulation & Yellow Feedback Box */}
                  <div className="flex-1 space-y-3">
                    <div className="rounded border border-[var(--lms-q-border)] bg-[var(--lms-q-bg)] p-4 text-[var(--lms-text)] shadow-xs sm:p-5">
                      <div className="whitespace-pre-line text-base font-medium leading-relaxed">
                        {q.stem}
                      </div>

                      <div className="mt-4 text-sm font-normal text-[var(--lms-text-muted)]">
                        {LMS_I18N.chooseOne}
                      </div>

                      <fieldset
                        className="mt-3 space-y-1.5"
                        aria-label={`Phương án cho câu hỏi ${q.slot}`}
                      >
                        {q.options.map((opt) => {
                          const isSelected = q.chosenKey === opt.key;
                          const isOptCorrect = q.correctKeys?.includes(opt.key);
                          const isOptWrongSelected = isSelected && !isOptCorrect;

                          return (
                            <label
                              key={opt.key}
                              className={cn(
                                'flex min-h-[48px] items-center gap-3 rounded p-2.5 text-sm sm:px-3 sm:text-base leading-normal select-none',
                                isOptCorrect &&
                                  'border border-[var(--lms-correct-border)] bg-[var(--lms-correct-bg)] text-[var(--lms-correct)]',
                                isOptWrongSelected &&
                                  'border border-[var(--lms-wrong-border)] bg-[var(--lms-wrong-bg)] text-[var(--lms-wrong)]',
                                !isOptCorrect && !isOptWrongSelected && isSelected && 'bg-white shadow-xs',
                              )}
                            >
                              <input
                                type="radio"
                                checked={isSelected}
                                disabled
                                className="size-4 shrink-0 cursor-default accent-[var(--lms-primary)]"
                              />
                              <span className="flex-1 text-[var(--lms-text)]">
                                <span className="font-semibold">{opt.displayLetter}.</span>{' '}
                                {opt.text}
                              </span>

                              {isOptCorrect && (
                                <span className="shrink-0 text-[var(--lms-correct)]" title="Đáp án đúng">
                                  <Check className="size-5 stroke-[2.5]" aria-hidden />
                                </span>
                              )}
                              {isOptWrongSelected && (
                                <span className="shrink-0 text-[var(--lms-wrong)]" title="Đáp án bạn chọn chưa đúng">
                                  <X className="size-5 stroke-[2.5]" aria-hidden />
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </fieldset>
                    </div>

                    {/* LMS Yellow Feedback Box (Appendix A.4: #FCEFDC, #F5D6A8, #7C4A03) */}
                    <div className="rounded border border-[#F5D6A8] bg-[#FCEFDC] p-3.5 text-sm text-[#7C4A03]">
                      <div className="font-semibold">
                        {LMS_I18N.correctAnswerIs(q.correctDisplay || '')}
                      </div>
                      {(q.originalNumber !== null || q.chapterTitle) && (
                        <div className="mt-1 text-xs opacity-90">
                          {q.originalNumber !== null && (
                            <span>{LMS_I18N.originalQuestionNumber(q.originalNumber)}</span>
                          )}
                          {q.originalNumber !== null && q.chapterTitle && <span> · </span>}
                          {q.chapterTitle && <span>{q.chapterTitle}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Footer Action Buttons (Appendix A.4) */}
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--lms-border)] pt-6">
            {wrongCount > 0 && (
              <LmsButton
                variant="primary"
                onClick={handleRedoWrong}
                disabled={restartingWrong}
                className="h-11 px-6 text-sm font-semibold"
              >
                {restartingWrong ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Đang tạo...
                  </>
                ) : (
                  LMS_I18N.redoWrong
                )}
              </LmsButton>
            )}

            <LmsButton
              variant="secondary"
              onClick={() => router.push(`/decks/${deck.id}`)}
              className="h-11 px-6 text-sm font-semibold"
            >
              {LMS_I18N.newAttempt}
            </LmsButton>

            <Link
              href={`/decks/${deck.id}`}
              className="text-sm font-medium text-[var(--lms-primary)] underline hover:text-[var(--lms-primary-hover)]"
            >
              {LMS_I18N.backToDeck}
            </Link>
          </div>
        </div>

        {/* Right Column: Navigation Sidebar (sticky) */}
        <aside className="hidden space-y-4 lg:sticky lg:top-4 lg:block" aria-label="Bảng điều hướng xem lại">
          <Block title={LMS_I18N.quizNavigation} className="space-y-4">
            <div className="grid grid-cols-7 gap-1.5">
              {navItems.map((item) => (
                <NavButton
                  key={item.slot}
                  slot={item.slot}
                  answered={item.answered}
                  flagged={item.flagged}
                  checked={true}
                  isCorrect={item.isCorrect}
                  onClick={() => {
                    const el = document.getElementById(`q${item.slot}`);
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                />
              ))}
            </div>

            <div className="border-t border-[var(--lms-border)] pt-3 text-xs">
              <Link
                href={`/decks/${deck.id}`}
                className="text-sm font-medium text-[var(--lms-primary)] hover:underline"
              >
                {LMS_I18N.finishReview}
              </Link>
            </div>
          </Block>
        </aside>
      </div>

      {/* Quick fix dialog for deck owner */}
      {quickFixQ && (
        <QuickFixDialog
          questionId={quickFixQ.id}
          stem={quickFixQ.stem}
          options={quickFixQ.options}
          currentKeys={quickFixQ.correctKeys ?? []}
          onSaved={(newKeys) => {
            const isNowCorrect =
              quickFixQ.chosenKey !== null &&
              newKeys.length === 1 &&
              newKeys.includes(quickFixQ.chosenKey);
            setQuestions((prev) =>
              prev.map((q) =>
                q.id === quickFixQ.id
                  ? { ...q, correctKeys: newKeys, isCorrect: isNowCorrect }
                  : q,
              ),
            );
            setQuickFixQ(null);
            router.refresh();
          }}
          onClose={() => setQuickFixQ(null)}
        />
      )}
    </div>
  );
}
