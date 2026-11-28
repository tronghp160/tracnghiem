'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, Clock, Loader2, Play, RotateCcw, Shuffle, Timer } from 'lucide-react';
import { Block } from '@/components/lms/block';
import { LmsButton } from '@/components/lms/lms-button';
import {
  LmsTable,
  LmsTableBody,
  LmsTableCell,
  LmsTableHead,
  LmsTableHeaderCell,
  LmsTableRow,
} from '@/components/lms/lms-table';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { getDeckParts, startSession } from '@/actions/study';
import type { DeckPartItem, DeckPartsOverview } from '@/lib/services/study-service';
import { cn } from '@/lib/utils';

const PRESET_BATCH_SIZES = [5, 10, 20, 25, 30, 50];

interface DeckPartsSectionProps {
  deckId: string;
  initialPartsOverview?: DeckPartsOverview;
}

export function DeckPartsSection({ deckId, initialPartsOverview }: DeckPartsSectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [batchSize, setBatchSize] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved =
        window.localStorage.getItem(`onnhanh:batch-size:${deckId}`) ||
        window.localStorage.getItem('onnhanh:preferred-batch-size');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= 500) {
          return parsed;
        }
      }
    }
    return initialPartsOverview?.batchSize ?? 25;
  });

  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.localStorage.getItem('onnhanh:parts-shuffle-questions') === '1';
      } catch {
        return false;
      }
    }
    return false;
  });

  const [shuffleOptions, setShuffleOptions] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.localStorage.getItem('onnhanh:parts-shuffle-options') === '1';
      } catch {
        return false;
      }
    }
    return false;
  });

  const [customInput, setCustomInput] = useState<string>('');
  const [isCustomMode, setIsCustomMode] = useState<boolean>(
    !PRESET_BATCH_SIZES.includes(initialPartsOverview?.batchSize ?? 25),
  );

  const [fetchedOverview, setFetchedOverview] = useState<DeckPartsOverview | null>(null);
  const [startingPart, setStartingPart] = useState<{ partIndex: number; mode: string } | null>(null);

  const overview =
    fetchedOverview && fetchedOverview.batchSize === batchSize
      ? fetchedOverview
      : initialPartsOverview && initialPartsOverview.batchSize === batchSize
        ? initialPartsOverview
        : fetchedOverview ?? initialPartsOverview;

  function toggleShuffleQuestions(checked: boolean) {
    setShuffleQuestions(checked);
    try {
      window.localStorage.setItem('onnhanh:parts-shuffle-questions', checked ? '1' : '0');
    } catch {
      // Private mode fallback
    }
  }

  function toggleShuffleOptions(checked: boolean) {
    setShuffleOptions(checked);
    try {
      window.localStorage.setItem('onnhanh:parts-shuffle-options', checked ? '1' : '0');
    } catch {
      // Private mode fallback
    }
  }

  function changeBatchSize(newSize: number) {
    setBatchSize(newSize);
    if (initialPartsOverview && initialPartsOverview.batchSize === newSize) {
      return;
    }
    startTransition(async () => {
      try {
        const res = await getDeckParts(deckId, newSize);
        if (res.ok && res.data) {
          setFetchedOverview(res.data);
        }
      } catch (err) {
        console.error('Lỗi tải danh sách phần học:', err);
      }
    });
  }

  function handleSelectBatchSize(size: number) {
    setIsCustomMode(false);
    changeBatchSize(size);
    try {
      window.localStorage.setItem(`onnhanh:batch-size:${deckId}`, size.toString());
      window.localStorage.setItem('onnhanh:preferred-batch-size', size.toString());
    } catch {
      // Private mode fallback
    }
  }

  function handleApplyCustom() {
    const parsed = parseInt(customInput.trim(), 10);
    if (isNaN(parsed) || parsed < 1 || parsed > 500) {
      toast.error('Vui lòng nhập số câu từ 1 đến 500');
      return;
    }
    changeBatchSize(parsed);
    try {
      window.localStorage.setItem(`onnhanh:batch-size:${deckId}`, parsed.toString());
      window.localStorage.setItem('onnhanh:preferred-batch-size', parsed.toString());
    } catch {
      // Private mode fallback
    }
  }

  async function handleStartPart(part: DeckPartItem, mode: 'practice' | 'exam') {
    setStartingPart({ partIndex: part.partIndex, mode });
    try {
      const modeName = mode === 'exam' ? 'Thi thử' : 'Luyện tập';
      const title = `${part.title} · ${modeName}`;

      const res = await startSession(deckId, {
        mode,
        questionIds: part.questionIds,
        title,
        shuffleQuestions,
        shuffleOptions,
        timeLimitMinutes: mode === 'exam' ? Math.max(1, Math.round(part.totalQuestions * 1.5)) : null,
      });

      if (!res.ok) {
        toast.error(res.error || 'Không thể bắt đầu phần học');
        setStartingPart(null);
        return;
      }

      router.push(`/decks/${deckId}/attempts/${res.data.sessionId}?page=0`);
    } catch {
      toast.error('Lỗi kết nối khi bắt đầu');
      setStartingPart(null);
    }
  }

  if (!overview || overview.totalQuestions === 0) {
    return null;
  }

  return (
    <Block
      title={`Lộ trình học theo phần (Chia nhỏ ${overview.totalQuestions} câu)`}
      className="space-y-4"
    >
      {/* Sub-header & batch size selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lms-border)] pb-3 text-xs">
        <div className="text-[var(--lms-text-muted)]">
          Chia nhỏ bộ đề thành các mục vừa sức (5, 10, 20, 25, 30 câu...) và kết hợp trộn câu / trộn đáp án để tránh học vẹt vị trí.
        </div>

        {/* Batch size selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-[var(--lms-text)]">Mỗi phần:</span>
          {PRESET_BATCH_SIZES.map((size) => {
            const isSelected = !isCustomMode && batchSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => handleSelectBatchSize(size)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                  isSelected
                    ? 'bg-[var(--lms-primary)] text-white shadow-xs'
                    : 'border border-[var(--lms-border)] bg-white text-[var(--lms-text)] hover:bg-slate-50',
                )}
              >
                {size} câu
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsCustomMode(true)}
            className={cn(
              'rounded px-2.5 py-1 text-xs font-medium transition-colors',
              isCustomMode
                ? 'bg-[var(--lms-primary)] text-white shadow-xs'
                : 'border border-[var(--lms-border)] bg-white text-[var(--lms-text)] hover:bg-slate-50',
            )}
          >
            Tùy chỉnh
          </button>

          {isCustomMode && (
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="1"
                max="500"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Số câu..."
                aria-label="Số câu mỗi phần tuỳ chỉnh"
                className="h-8 w-20 rounded border border-[var(--lms-border)] px-2 text-xs focus:border-[var(--lms-primary)] focus:outline-none"
                onKeyDown={(e) => e.key === 'Enter' && handleApplyCustom()}
              />
              <LmsButton
                variant="secondary"
                size="sm"
                onClick={handleApplyCustom}
                className="h-8 px-2.5 text-xs"
              >
                Áp dụng
              </LmsButton>
            </div>
          )}
        </div>
      </div>

      {/* Shuffle Questions & Shuffle Options box (áp dụng trực tiếp cho từng phần bên dưới) */}
      <div
        className="rounded-lg border border-[var(--lms-border)] bg-slate-50/90 px-3.5 py-3"
        data-testid="parts-shuffle-options"
      >
        <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--lms-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Shuffle className="size-3.5 text-[var(--lms-primary)]" aria-hidden />
            Chế độ trộn cho các phần bên dưới (áp dụng cho cả Luyện tập &amp; Thi):
          </span>
          {(shuffleQuestions || shuffleOptions) && (
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
              Đang bật {[shuffleQuestions && 'Trộn câu', shuffleOptions && 'Trộn đáp án'].filter(Boolean).join(' + ')}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-8">
          <label className="flex min-h-9 cursor-pointer items-center gap-3 text-sm font-medium text-[var(--lms-text)] select-none">
            <Checkbox
              checked={shuffleQuestions}
              onCheckedChange={(v) => toggleShuffleQuestions(v === true)}
              className="size-5 bg-white"
              data-testid="parts-shuffle-questions-checkbox"
            />
            <span>Trộn thứ tự câu hỏi</span>
          </label>

          <label className="flex min-h-9 cursor-pointer items-start gap-3 text-sm text-[var(--lms-text)] select-none">
            <Checkbox
              checked={shuffleOptions}
              onCheckedChange={(v) => toggleShuffleOptions(v === true)}
              className="mt-0.5 size-5 bg-white"
              data-testid="parts-shuffle-options-checkbox"
            />
            <span>
              <span className="font-medium">Trộn phương án</span>
              <span className="block text-xs text-slate-600">
                Nhãn A/B/C/D hiển thị theo vị trí mới. Câu có &quot;Cả A và B…&quot; không bao giờ bị trộn.
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* Mobile Stacked Cards (< md) */}
      <div className="relative space-y-2.5 md:hidden">
        {isPending && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-white/70 backdrop-blur-xs">
            <Loader2 className="size-6 animate-spin text-[var(--lms-primary)]" />
          </div>
        )}
        {overview.parts.map((part) => {
          const donePct =
            part.totalQuestions > 0 ? Math.round((part.answeredCount / part.totalQuestions) * 100) : 0;
          const correctPct =
            part.answeredCount > 0 ? Math.round((part.correctCount / part.answeredCount) * 100) : 0;
          const isStartingThis = startingPart?.partIndex === part.partIndex;

          return (
            <div
              key={part.partIndex}
              className="space-y-2.5 rounded-lg border border-[var(--lms-border)] bg-white p-3.5 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[var(--lms-primary)]">{part.title}</p>
                  <p className="text-xs text-[var(--lms-text-muted)]">
                    {part.answeredCount}/{part.totalQuestions} câu ({donePct}%)
                    {part.answeredCount > 0 ? ` · Đúng ${correctPct}%` : ''}
                  </p>
                </div>
                {part.status === 'completed' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                    <CheckCircle2 className="size-3" /> Đã xong
                  </span>
                ) : part.status === 'in_progress' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                    <Clock className="size-3" /> Đang học
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    Chưa học
                  </span>
                )}
              </div>

              <Progress value={donePct} aria-label={`Tiến độ ${part.title}`} className="h-2 w-full" />

              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 pt-0.5">
                <LmsButton
                  variant={part.status === 'completed' ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => handleStartPart(part, 'practice')}
                  disabled={isStartingThis}
                  className="h-10 w-full gap-1.5 text-xs font-semibold"
                >
                  {isStartingThis && startingPart?.mode === 'practice' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : part.status === 'completed' ? (
                    <>
                      <RotateCcw className="size-3.5" />
                      <span>Làm lại</span>
                    </>
                  ) : part.status === 'in_progress' ? (
                    <>
                      <Play className="size-3.5 fill-current" />
                      <span>Tiếp tục học</span>
                    </>
                  ) : (
                    <>
                      <Play className="size-3.5 fill-current" />
                      <span>Luyện tập</span>
                    </>
                  )}
                </LmsButton>

                <LmsButton
                  variant="secondary"
                  size="sm"
                  onClick={() => handleStartPart(part, 'exam')}
                  disabled={isStartingThis}
                  className="h-10 gap-1 px-3.5 text-xs font-semibold text-indigo-700"
                >
                  {isStartingThis && startingPart?.mode === 'exam' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <>
                      <Timer className="size-3.5 text-indigo-600" />
                      <span>Thi</span>
                    </>
                  )}
                </LmsButton>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Parts Table (>= md) */}
      <div className="relative hidden overflow-x-auto rounded border border-[var(--lms-border)] md:block">
        {isPending && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-xs">
            <Loader2 className="size-6 animate-spin text-[var(--lms-primary)]" />
          </div>
        )}

        <LmsTable>
          <LmsTableHead>
            <LmsTableRow>
              <LmsTableHeaderCell className="text-left">Phần học</LmsTableHeaderCell>
              <LmsTableHeaderCell className="w-24 text-center">Số câu</LmsTableHeaderCell>
              <LmsTableHeaderCell className="w-40 text-center">Tiến độ</LmsTableHeaderCell>
              <LmsTableHeaderCell className="w-28 text-center">Tỉ lệ đúng</LmsTableHeaderCell>
              <LmsTableHeaderCell className="w-32 text-center">Trạng thái</LmsTableHeaderCell>
              <LmsTableHeaderCell className="w-44 text-right">Hành động</LmsTableHeaderCell>
            </LmsTableRow>
          </LmsTableHead>
          <LmsTableBody>
            {overview.parts.map((part) => {
              const donePct =
                part.totalQuestions > 0
                  ? Math.round((part.answeredCount / part.totalQuestions) * 100)
                  : 0;
              const correctPct =
                part.answeredCount > 0
                  ? Math.round((part.correctCount / part.answeredCount) * 100)
                  : 0;

              const isStartingThis = startingPart?.partIndex === part.partIndex;

              return (
                <LmsTableRow key={part.partIndex}>
                  {/* Title */}
                  <LmsTableCell className="font-medium text-[var(--lms-text)]">
                    <span className="font-semibold text-[var(--lms-primary)]">{part.title}</span>
                  </LmsTableCell>

                  {/* Question count */}
                  <LmsTableCell className="text-center text-[var(--lms-text-muted)]">
                    {part.totalQuestions}
                  </LmsTableCell>

                  {/* Progress */}
                  <LmsTableCell className="text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-xs text-[var(--lms-text-muted)]">
                        {part.answeredCount}/{part.totalQuestions} ({donePct}%)
                      </span>
                      <Progress value={donePct} aria-label={`Tiến độ ${part.title}`} className="h-1.5 w-28" />
                    </div>
                  </LmsTableCell>

                  {/* Accuracy */}
                  <LmsTableCell className="text-center">
                    {part.answeredCount > 0 ? (
                      <span
                        className={cn(
                          'font-semibold',
                          correctPct >= 80 ? 'text-green-700' : 'text-[var(--lms-text)]',
                        )}
                      >
                        {correctPct}%
                      </span>
                    ) : (
                      <span className="text-[var(--lms-text-muted)]">—</span>
                    )}
                  </LmsTableCell>

                  {/* Status Badge */}
                  <LmsTableCell className="text-center">
                    {part.status === 'completed' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                        <CheckCircle2 className="size-3" />
                        Đã xong
                      </span>
                    ) : part.status === 'in_progress' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                        <Clock className="size-3" />
                        Đang học
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                        Chưa học
                      </span>
                    )}
                  </LmsTableCell>

                  {/* Action buttons */}
                  <LmsTableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <LmsButton
                        variant={
                          part.status === 'in_progress'
                            ? 'primary'
                            : part.status === 'completed'
                              ? 'secondary'
                              : 'primary'
                        }
                        size="sm"
                        onClick={() => handleStartPart(part, 'practice')}
                        disabled={isStartingThis}
                        className="h-8 gap-1 px-3 text-xs font-semibold"
                        title="Học luyện tập có chấm câu tức thì"
                      >
                        {isStartingThis && startingPart?.mode === 'practice' ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : part.status === 'completed' ? (
                          <>
                            <RotateCcw className="size-3" />
                            <span>Làm lại</span>
                          </>
                        ) : part.status === 'in_progress' ? (
                          <>
                            <Play className="size-3 fill-current" />
                            <span>Tiếp tục</span>
                          </>
                        ) : (
                          <>
                            <Play className="size-3 fill-current" />
                            <span>Luyện tập</span>
                          </>
                        )}
                      </LmsButton>

                      <LmsButton
                        variant="secondary"
                        size="sm"
                        onClick={() => handleStartPart(part, 'exam')}
                        disabled={isStartingThis}
                        className="h-8 gap-1 px-2.5 text-xs text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50"
                        title="Thi thử tính giờ riêng cho phần này"
                      >
                        {isStartingThis && startingPart?.mode === 'exam' ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <>
                            <Timer className="size-3 text-indigo-600" />
                            <span>Thi</span>
                          </>
                        )}
                      </LmsButton>
                    </div>
                  </LmsTableCell>
                </LmsTableRow>
              );
            })}
          </LmsTableBody>
        </LmsTable>
      </div>
    </Block>
  );
}
