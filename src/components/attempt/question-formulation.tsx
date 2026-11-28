'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LMS_I18N } from '@/lib/i18n/vi';
import { LmsButton } from '@/components/lms/lms-button';

export interface FormulationOption {
  key: string;
  text: string;
  displayLetter: string;
}

export interface QuestionFormulationProps {
  slot: number;
  questionId: string;
  stem: string;
  options: FormulationOption[];
  chosenKey: string | null;
  mode: 'exam' | 'practice' | 'wrong_review' | 'starred';
  checked?: boolean;
  isCorrect?: boolean | null;
  correctKeys?: string[];
  correctDisplay?: string;
  originalNumber?: number | null;
  chapterTitle?: string;
  isChecking?: boolean;
  onSelectOption: (key: string) => void;
  onClearOption: () => void;
  onCheckAnswer?: () => void;
  className?: string;
}

export function QuestionFormulation({
  slot,
  questionId,
  stem,
  options,
  chosenKey,
  mode,
  checked = false,
  isCorrect = null,
  correctKeys = [],
  correctDisplay,
  originalNumber,
  chapterTitle,
  isChecking = false,
  onSelectOption,
  onClearOption,
  onCheckAnswer,
  className,
}: QuestionFormulationProps) {
  const isPractice = mode !== 'exam';
  const isLocked = isPractice && checked;
  const isMulti = correctKeys.length > 1;

  return (
    <div
      className={cn(
        'flex-1 rounded border border-[var(--lms-q-border)] bg-[var(--lms-q-bg)] p-4 sm:p-5 text-[var(--lms-text)] shadow-xs',
        className,
      )}
    >
      {/* Question stem */}
      <div className="text-base leading-relaxed text-[var(--lms-text)] whitespace-pre-line font-medium">
        {stem}
      </div>

      {/* Instruction */}
      <div className="mt-4 text-sm font-normal text-[var(--lms-text-muted)]">
        {isMulti ? 'Chọn một hoặc nhiều:' : LMS_I18N.chooseOne}
      </div>

      {/* Options */}
      <fieldset className="mt-3 space-y-1.5" aria-label={`Phương án cho câu hỏi ${slot}`}>
        {options.map((opt) => {
          const isSelected = chosenKey === opt.key;
          const isKnownCorrect = isLocked && correctKeys.includes(opt.key);
          const isKnownWrong = isLocked && isSelected && !correctKeys.includes(opt.key);

          return (
            <label
              key={opt.key}
              className={cn(
                'group flex min-h-[52px] cursor-pointer items-start gap-3 rounded-lg border border-transparent p-3 text-[15px] sm:items-center sm:text-base leading-snug transition-all select-none active:scale-[0.99]',
                isSelected
                  ? 'border-[var(--lms-primary)] bg-white shadow-xs font-medium'
                  : 'bg-white/45 hover:bg-white/80',
                isLocked && 'cursor-default active:scale-100',
                isKnownCorrect && 'bg-[var(--lms-correct-bg)] border-[var(--lms-correct-border)] text-[var(--lms-correct)]',
                isKnownWrong && 'bg-[var(--lms-wrong-bg)] border-[var(--lms-wrong-border)] text-[var(--lms-wrong)]',
              )}
            >
              <input
                type={isMulti ? 'checkbox' : 'radio'}
                name={`question_${questionId}`}
                value={opt.key}
                checked={isSelected}
                disabled={isLocked}
                onChange={() => !isLocked && onSelectOption(opt.key)}
                className="mt-1 size-4 shrink-0 accent-[var(--lms-primary)] cursor-pointer disabled:cursor-default"
                aria-label={`${opt.displayLetter}. ${opt.text}`}
              />
              <span className="flex-1 text-[var(--lms-text)]">
                <span className="font-semibold">{opt.displayLetter}.</span> {opt.text}
              </span>

              {/* Status indicator icons when locked/checked */}
              {isKnownCorrect && (
                <span className="shrink-0 text-[var(--lms-correct)]" title="Đáp án đúng">
                  <Check className="size-5 stroke-[2.5]" aria-hidden />
                </span>
              )}
              {isKnownWrong && (
                <span className="shrink-0 text-[var(--lms-wrong)]" title="Đáp án bạn chọn chưa đúng">
                  <X className="size-5 stroke-[2.5]" aria-hidden />
                </span>
              )}
            </label>
          );
        })}
      </fieldset>

      {/* Clear selection link */}
      {chosenKey !== null && !isLocked && (
        <div className="mt-3">
          <button
            type="button"
            onClick={onClearOption}
            className="text-xs text-[var(--lms-primary)] underline hover:text-[var(--lms-primary-hover)] transition-colors"
          >
            {LMS_I18N.clearChoice}
          </button>
        </div>
      )}

      {/* Practice mode: "Kiểm tra" button */}
      {isPractice && !checked && onCheckAnswer && (
        <div className="mt-4 pt-2">
          <LmsButton
            variant="secondary"
            size="sm"
            onClick={onCheckAnswer}
            disabled={chosenKey === null || isChecking}
            className="h-11 w-full px-5 text-sm font-semibold sm:h-9 sm:w-auto sm:font-medium"
          >
            {isChecking ? 'Đang kiểm tra...' : LMS_I18N.checkAnswer}
          </LmsButton>
        </div>
      )}

      {/* Practice mode: Feedback box after check */}
      {isPractice && checked && (
        <div className="mt-4 space-y-2">
          <div
            className={cn(
              'rounded border p-3.5 text-sm',
              isCorrect
                ? 'border-[var(--lms-correct-border)] bg-[var(--lms-correct-bg)] text-[var(--lms-correct)]'
                : 'border-[var(--lms-wrong-border)] bg-[var(--lms-wrong-bg)] text-[var(--lms-wrong)]',
            )}
          >
            <div className="font-semibold">
              {isCorrect ? '✓ ' + LMS_I18N.answerCorrect : '✗ ' + LMS_I18N.answerIncorrect}
            </div>
            {!isCorrect && correctDisplay && (
              <div className="mt-1.5 text-xs text-[var(--lms-text)]">
                <span className="font-semibold text-[var(--lms-wrong)]">
                  {LMS_I18N.correctAnswerIs(correctDisplay)}
                </span>
              </div>
            )}
          </div>

          {/* Original question and chapter reference */}
          {(originalNumber != null || chapterTitle) && (
            <div className="text-xs text-[var(--lms-text-muted)]">
              {originalNumber != null && (
                <span>{LMS_I18N.originalQuestionNumber(originalNumber)}</span>
              )}
              {originalNumber != null && chapterTitle && <span> · </span>}
              {chapterTitle && <span>{chapterTitle}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
