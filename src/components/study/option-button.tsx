'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'missed' | 'dimmed';

const STYLES: Record<OptionState, string> = {
  idle: 'border-slate-300 bg-white hover:border-blue-500 hover:bg-blue-50 active:bg-blue-100',
  selected: 'border-blue-600 bg-blue-50 ring-2 ring-blue-300',
  correct: 'border-green-600 bg-green-50 text-green-900',
  wrong: 'border-red-600 bg-red-50 text-red-900',
  // the right answer revealed after a wrong pick
  missed: 'border-green-600 bg-green-50 text-green-900',
  dimmed: 'border-slate-200 bg-white text-slate-600',
};

const LETTER_STYLES: Record<OptionState, string> = {
  idle: 'border-slate-400 text-slate-700',
  selected: 'border-blue-600 bg-blue-600 text-white',
  correct: 'border-green-600 bg-green-700 text-white',
  wrong: 'border-red-600 bg-red-600 text-white',
  missed: 'border-green-600 bg-green-700 text-white',
  dimmed: 'border-slate-300 text-slate-500',
};

/** Full-width answer button (≥ 52 px high). Correct / wrong is never shown by colour alone (✓ / ✗ icons). */
export function OptionButton({
  letter,
  text,
  state,
  disabled,
  onClick,
  testId,
}: {
  letter: string;
  text: string;
  state: OptionState;
  disabled?: boolean;
  onClick: () => void;
  testId?: string;
}) {
  const pressed = state === 'selected' || state === 'correct' || state === 'wrong';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      data-state={state}
      data-testid={testId}
      className={cn(
        'flex min-h-[52px] w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left text-[17px] leading-snug transition-colors',
        'focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:outline-none disabled:cursor-default',
        STYLES[state],
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full border-2 text-base font-bold',
          LETTER_STYLES[state],
        )}
        aria-hidden
      >
        {state === 'correct' || state === 'missed' ? (
          <Check className="size-5" />
        ) : state === 'wrong' ? (
          <X className="size-5" />
        ) : (
          letter
        )}
      </span>
      <span className="min-w-0 flex-1 whitespace-pre-line break-words">{text}</span>
      {state === 'correct' ? <span className="sr-only">Đúng</span> : null}
      {state === 'wrong' ? <span className="sr-only">Sai</span> : null}
      {state === 'missed' ? <span className="sr-only">Đáp án đúng</span> : null}
    </button>
  );
}
