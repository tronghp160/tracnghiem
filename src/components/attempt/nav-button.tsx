'use client';

import { cn } from '@/lib/utils';

export interface NavButtonProps {
  slot: number;
  answered: boolean;
  flagged: boolean;
  checked?: boolean;
  isCorrect?: boolean | null;
  isCurrent?: boolean;
  onClick?: () => void;
  className?: string;
}

export function NavButton({
  slot,
  answered,
  flagged,
  checked = false,
  isCorrect = null,
  isCurrent = false,
  onClick,
  className,
}: NavButtonProps) {
  // Trạng thái nửa dưới
  let bottomFill = '';
  let statusText = 'chưa trả lời';

  if (checked) {
    if (isCorrect) {
      bottomFill = 'bg-[#16A34A]';
      statusText = 'đúng';
    } else {
      bottomFill = 'bg-[#DC2626]';
      statusText = 'sai';
    }
  } else if (answered) {
    bottomFill = 'bg-[var(--lms-answered)]';
    statusText = 'đã trả lời';
  }

  const ariaLabel = `Câu ${slot}, ${statusText}${flagged ? ', đã đặt cờ' : ''}${isCurrent ? ', đang xem' : ''}`;

  const dataState = checked
    ? (isCorrect ? 'correct' : 'wrong')
    : (answered ? 'answered' : 'unanswered');

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      data-state={dataState}
      data-slot={slot}
      className={cn(
        'group relative flex h-[34px] w-full flex-col overflow-hidden rounded-[3px] border bg-white transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lms-primary)]',
        isCurrent ? 'border-2 border-[#111827] shadow-xs' : 'border-[var(--lms-border-strong)] hover:border-[#4B5563]',
        className,
      )}
    >
      {/* Top half: Slot number */}
      <div
        className={cn(
          'flex h-[55%] w-full items-center justify-center text-[11px] font-semibold leading-none',
          isCurrent ? 'font-bold text-[#111827]' : 'text-[var(--lms-text)]',
        )}
      >
        {slot}
      </div>

      {/* Bottom half: Status strip */}
      <div
        className={cn(
          'h-[45%] w-full border-t border-[var(--lms-border)] transition-colors',
          bottomFill,
        )}
      />

      {/* Red flag corner triangle */}
      {flagged && (
        <span
          className="pointer-events-none absolute top-0 right-0 h-0 w-0 border-t-[9px] border-t-[var(--lms-flag)] border-l-[9px] border-l-transparent"
          aria-hidden
        />
      )}
    </button>
  );
}
