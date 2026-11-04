'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { Block } from '@/components/lms/block';
import { NavButton } from './nav-button';
import { LMS_I18N } from '@/lib/i18n/vi';
import { buildNavChunks } from '@/lib/attempt/pure';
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
  onFinishAttempt?: () => void;
  footer?: React.ReactNode;
  columns?: 6 | 7;
  className?: string;
}

export function NavigationBlock({
  items,
  currentSlots,
  onSelectSlot,
  onFinishAttempt,
  footer,
  columns = 7,
  className,
}: NavigationBlockProps) {
  const answeredCount = items.filter((i) => i.answered).length;
  const totalCount = items.length;

  const chunks = useMemo(() => buildNavChunks(totalCount, 50), [totalCount]);

  // Nhóm phân đoạn được chọn (-1 = Tất cả)
  const [selectedChunk, setSelectedChunk] = useState<number>(() => {
    if (chunks.length === 0) return -1;
    const initialSlot = currentSlots[0] ?? 1;
    const idx = chunks.findIndex((c) => initialSlot >= c.start && initialSlot <= c.end);
    return idx !== -1 ? idx : 0;
  });

  const [jumpInput, setJumpInput] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Tự động chuyển nhóm phù hợp khi đổi câu hiện tại (điều chỉnh state trong lúc render)
  const currentSlot = currentSlots[0];
  const [prevSlot, setPrevSlot] = useState(currentSlot);
  if (currentSlot !== prevSlot) {
    setPrevSlot(currentSlot);
    if (selectedChunk !== -1 && typeof currentSlot === 'number' && chunks.length > 0) {
      const matchingChunkIdx = chunks.findIndex(
        (c) => currentSlot >= c.start && currentSlot <= c.end,
      );
      if (matchingChunkIdx !== -1 && matchingChunkIdx !== selectedChunk) {
        setSelectedChunk(matchingChunkIdx);
      }
    }
  }

  // Tự động cuộn ô câu hỏi đang chọn vào vùng nhìn thấy
  useEffect(() => {
    const activeSlot = currentSlots[0];
    if (typeof activeSlot === 'number') {
      const activeBtn = scrollContainerRef.current?.querySelector(
        `[data-slot="${activeSlot}"]`,
      );
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [currentSlots, selectedChunk]);

  // Lọc danh sách câu hỏi theo nhóm đã chọn
  const displayedItems = useMemo(() => {
    if (selectedChunk === -1 || !chunks[selectedChunk]) {
      return items;
    }
    const chunk = chunks[selectedChunk];
    return items.filter((i) => i.slot >= chunk.start && i.slot <= chunk.end);
  }, [items, chunks, selectedChunk]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(jumpInput, 10);
    if (!isNaN(val) && val >= 1 && val <= totalCount) {
      onSelectSlot(val);
      setJumpInput('');
    }
  };

  const headerAction =
    totalCount > 40 ? (
      <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
        <input
          type="number"
          min={1}
          max={totalCount}
          placeholder="Đến câu..."
          value={jumpInput}
          onChange={(e) => setJumpInput(e.target.value)}
          className="h-6 w-18 rounded border border-[var(--lms-border)] bg-white px-1.5 text-[11px] text-[var(--lms-text)] placeholder:text-gray-400 focus:border-[var(--lms-primary)] focus:outline-none"
          title="Nhập số câu rồi nhấn Enter để chuyển nhanh"
        />
      </form>
    ) : undefined;

  return (
    <Block
      title={LMS_I18N.quizNavigation}
      headerAction={headerAction}
      className={cn('space-y-3', className)}
    >
      {/* Phân đoạn câu hỏi khi bộ đề dài (> 60 câu) */}
      {chunks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--lms-border)] pb-2.5">
          {chunks.map((chunk, idx) => {
            const isSelected = selectedChunk === idx;
            const chunkItems = items.filter(
              (i) => i.slot >= chunk.start && i.slot <= chunk.end,
            );
            const hasFlagged = chunkItems.some((i) => i.flagged);
            const chunkAnswered = chunkItems.filter((i) => i.answered).length;

            return (
              <button
                key={chunk.label}
                type="button"
                onClick={() => setSelectedChunk(idx)}
                className={cn(
                  'relative rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                  isSelected
                    ? 'bg-[var(--lms-primary)] text-white shadow-xs'
                    : 'bg-[#F3F4F6] text-[var(--lms-text)] hover:bg-[#E5E7EB]',
                )}
                title={`Câu ${chunk.label} (${chunkAnswered}/${chunkItems.length} đã làm)`}
              >
                {chunk.label}
                {hasFlagged && (
                  <span
                    className={cn(
                      'ml-1 inline-block size-1.5 rounded-full align-middle',
                      isSelected ? 'bg-amber-300' : 'bg-[var(--lms-flag)]',
                    )}
                    title="Có câu đặt cờ"
                  />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setSelectedChunk(-1)}
            className={cn(
              'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
              selectedChunk === -1
                ? 'bg-[var(--lms-primary)] text-white shadow-xs'
                : 'bg-[#F3F4F6] text-[var(--lms-text)] hover:bg-[#E5E7EB]',
            )}
            title="Hiển thị toàn bộ câu hỏi"
          >
            Tất cả
          </button>
        </div>
      )}

      {/* Lưới ô câu hỏi có giới hạn chiều cao và thanh cuộn mượt */}
      <div
        ref={scrollContainerRef}
        className={cn(
          'grid gap-1.5 overflow-y-auto pr-1',
          'max-h-[300px] sm:max-h-[340px]',
          '[scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300',
          columns === 6 ? 'grid-cols-6' : 'grid-cols-7',
        )}
      >
        {displayedItems.map((item) => (
          <NavButton
            key={item.slot}
            slot={item.slot}
            answered={item.answered}
            flagged={item.flagged}
            checked={item.checked}
            isCorrect={item.isCorrect}
            isCurrent={currentSlots.includes(item.slot)}
            onClick={() => onSelectSlot(item.slot)}
            className={columns === 6 ? 'h-9' : 'h-[34px]'}
          />
        ))}
      </div>

      {/* Footer tuỳ biến hoặc mặc định Đã trả lời & Kết thúc bài làm */}
      {footer ? (
        footer
      ) : (
        <div className="border-t border-[var(--lms-border)] pt-3 text-xs text-[var(--lms-text-muted)] space-y-2">
          <p>{LMS_I18N.answeredCount(answeredCount, totalCount)}</p>

          {onFinishAttempt && (
            <div>
              <button
                type="button"
                onClick={onFinishAttempt}
                className="text-sm font-medium text-[var(--lms-primary)] hover:underline"
              >
                {LMS_I18N.finishAttempt}
              </button>
            </div>
          )}
        </div>
      )}
    </Block>
  );
}
