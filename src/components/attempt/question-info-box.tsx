'use client';

import { Flag, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LMS_I18N, formatScore } from '@/lib/i18n/vi';

export interface QuestionInfoBoxProps {
  slot: number;
  mode: 'exam' | 'practice' | 'wrong_review' | 'starred';
  answered: boolean;
  flagged: boolean;
  checked?: boolean;
  isCorrect?: boolean | null;
  points?: number;
  isOwner?: boolean;
  saveState?: 'idle' | 'saving' | 'saved';
  onToggleFlag?: () => void;
  onQuickFix?: () => void;
  className?: string;
}

export function QuestionInfoBox({
  slot,
  mode,
  answered,
  flagged,
  checked = false,
  isCorrect = null,
  points = 1,
  isOwner = false,
  saveState = 'idle',
  onToggleFlag,
  onQuickFix,
  className,
}: QuestionInfoBoxProps) {
  const isPractice = mode !== 'exam';

  let statusText: string = answered ? LMS_I18N.answered : LMS_I18N.notAnswered;
  let statusColor = 'text-[var(--lms-text-muted)]';

  if (isPractice && checked) {
    if (isCorrect) {
      statusText = LMS_I18N.correct;
      statusColor = 'text-[var(--lms-correct)] font-semibold';
    } else {
      statusText = LMS_I18N.wrong;
      statusColor = 'text-[var(--lms-wrong)] font-semibold';
    }
  }

  const scoreText =
    isPractice && checked
      ? LMS_I18N.scoreAchieved(isCorrect ? formatScore(points) : '0,00', formatScore(points))
      : LMS_I18N.pointsPerQuestion(formatScore(points));

  return (
    <>
      {/* Mobile horizontal compact bar (< lg) */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-[var(--lms-border)] bg-[var(--lms-info-bg)] px-3 py-2 text-xs text-[var(--lms-text)] lg:hidden',
          className,
        )}
      >
        <span className="font-bold">Câu hỏi {slot}</span>
        <span>·</span>
        <span className={statusColor}>{statusText}</span>
        <span>·</span>
        <span>{scoreText}</span>
        <span>·</span>
        <button
          type="button"
          onClick={onToggleFlag}
          className={cn(
            'inline-flex items-center gap-1 font-medium hover:underline',
            flagged ? 'text-[var(--lms-flag)] font-semibold' : 'text-[var(--lms-text-muted)]',
          )}
        >
          <Flag className={cn('size-3.5', flagged && 'fill-current')} />
          {flagged ? LMS_I18N.flagged : LMS_I18N.flag}
        </button>
        {isOwner && onQuickFix && (
          <>
            <span>·</span>
            <button
              type="button"
              onClick={onQuickFix}
              className="inline-flex items-center gap-1 text-[var(--lms-primary)] hover:underline"
            >
              <Wrench className="size-3" />
              Sửa câu này
            </button>
          </>
        )}
        {saveState === 'saving' && (
          <span className="ml-auto text-[11px] text-[var(--lms-text-muted)]">Đang lưu...</span>
        )}
        {saveState === 'saved' && (
          <span className="ml-auto text-[11px] text-[var(--lms-correct)] font-medium">
            {LMS_I18N.answerSaved}
          </span>
        )}
      </div>

      {/* Desktop box (150px) */}
      <aside
        className={cn(
          'hidden w-[150px] shrink-0 flex-col gap-2 rounded border border-[var(--lms-border)] bg-[var(--lms-info-bg)] p-3 text-[13px] text-[var(--lms-text)] lg:flex',
          className,
        )}
      >
        <div>
          <span className="block text-xs text-[var(--lms-text-muted)]">{LMS_I18N.questionSlot(slot).split(' ')[0]}</span>
          <span className="text-xl font-bold text-[var(--lms-text)]">{slot}</span>
        </div>

        <div className="border-t border-[var(--lms-border)] pt-2">
          <p className={cn('text-xs', statusColor)}>{statusText}</p>
          <p className="mt-1 text-xs text-[var(--lms-text-muted)]">{scoreText}</p>
        </div>

        <div className="border-t border-[var(--lms-border)] pt-2 space-y-1.5">
          <button
            type="button"
            onClick={onToggleFlag}
            className={cn(
              'flex items-center gap-1.5 text-xs font-medium transition-colors hover:underline',
              flagged ? 'text-[var(--lms-flag)] font-semibold' : 'text-[var(--lms-text-muted)] hover:text-[var(--lms-text)]',
            )}
          >
            <Flag className={cn('size-3.5', flagged && 'fill-current text-[var(--lms-flag)]')} />
            {flagged ? LMS_I18N.unflag : LMS_I18N.flag}
          </button>

          {isOwner && onQuickFix && (
            <button
              type="button"
              onClick={onQuickFix}
              className="flex items-center gap-1 text-xs text-[var(--lms-primary)] hover:underline"
            >
              <Wrench className="size-3" />
              Sửa câu này
            </button>
          )}

          {saveState === 'saving' && (
            <p className="text-[11px] text-[var(--lms-text-muted)]">Đang lưu...</p>
          )}
          {saveState === 'saved' && (
            <p className="text-[11px] font-medium text-[var(--lms-correct)]">
              {LMS_I18N.answerSaved}
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
