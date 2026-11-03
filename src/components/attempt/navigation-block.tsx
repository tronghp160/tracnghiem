'use client';

import { Block } from '@/components/lms/block';
import { NavButton } from './nav-button';
import { LMS_I18N } from '@/lib/i18n/vi';
import { cn } from '@/lib/utils';

export interface NavItemState {
  slot: number;
  questionId: string;
  answered: boolean;
  flagged: boolean;
  checked?: boolean;
  isCorrect?: boolean | null;
}

export interface NavigationBlockProps {
  items: NavItemState[];
  currentSlots: number[];
  onSelectSlot: (slot: number) => void;
  onFinishAttempt: () => void;
  columns?: 6 | 7;
  className?: string;
}

export function NavigationBlock({
  items,
  currentSlots,
  onSelectSlot,
  onFinishAttempt,
  columns = 7,
  className,
}: NavigationBlockProps) {
  const answeredCount = items.filter((i) => i.answered).length;
  const totalCount = items.length;

  return (
    <Block title={LMS_I18N.quizNavigation} className={cn('space-y-4', className)}>
      {/* Grid of buttons */}
      <div
        className={cn(
          'grid gap-1.5',
          columns === 6 ? 'grid-cols-6' : 'grid-cols-7',
        )}
      >
        {items.map((item) => (
          <NavButton
            key={item.slot}
            slot={item.slot}
            answered={item.answered}
            flagged={item.flagged}
            checked={item.checked}
            isCorrect={item.isCorrect}
            isCurrent={currentSlots.includes(item.slot)}
            onClick={() => onSelectSlot(item.slot)}
            className={columns === 6 ? 'h-11' : 'h-10'}
          />
        ))}
      </div>

      {/* Answer count & Finish link */}
      <div className="border-t border-[var(--lms-border)] pt-3 text-xs text-[var(--lms-text-muted)] space-y-2">
        <p>
          {LMS_I18N.answeredCount(answeredCount, totalCount)}
        </p>

        <div>
          <button
            type="button"
            onClick={onFinishAttempt}
            className="text-sm font-medium text-[var(--lms-primary)] hover:underline"
          >
            {LMS_I18N.finishAttempt}
          </button>
        </div>
      </div>
    </Block>
  );
}
