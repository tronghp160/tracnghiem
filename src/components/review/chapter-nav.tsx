'use client';

import { useMemo } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CheckCircle2, GripVertical, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { chapterStats } from '@/lib/review/model';
import type { RChapter, ReviewData } from '@/lib/review/types';
import { cn } from '@/lib/utils';
import { useReview } from './review-store';
import { useReviewActions } from './use-review-actions';

function rangeText(first: number | null, last: number | null): string {
  if (first === null || last === null) return '';
  return first === last ? ` · Câu ${first}` : ` · Câu ${first}–${last}`;
}

function SortableItem({
  chapter,
  data,
  active,
  onSelect,
}: {
  chapter: RChapter;
  data: ReviewData;
  active: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: chapter.id });
  const stats = useMemo(() => chapterStats(data.questions[chapter.id] ?? []), [data.questions, chapter.id]);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('flex items-stretch gap-1 rounded-xl', isDragging && 'z-10 opacity-80 shadow-lg')}
    >
      <button
        type="button"
        className="flex w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        aria-label={`Kéo để sắp xếp chương ${chapter.title}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        data-testid={`chapter-item-${chapter.orderIndex}`}
        className={cn(
          'flex min-w-0 flex-1 items-start gap-2 rounded-xl border px-3 py-2 text-left transition-colors',
          active ? 'border-blue-500 bg-blue-50' : 'border-transparent hover:bg-slate-100',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-semibold">{chapter.title}</span>
          <span className="block text-xs text-slate-600">
            {stats.count} câu{rangeText(stats.firstNumber, stats.lastNumber)}
          </span>
        </span>
        {stats.errorQuestions > 0 ? (
          <span className="mt-1 size-2.5 shrink-0 rounded-full bg-red-500" title={`${stats.errorQuestions} câu lỗi`} aria-label={`${stats.errorQuestions} câu lỗi`} />
        ) : stats.warningQuestions > 0 ? (
          <span className="mt-1 size-2.5 shrink-0 rounded-full bg-amber-400" title={`${stats.warningQuestions} cảnh báo`} aria-label={`${stats.warningQuestions} cảnh báo`} />
        ) : null}
        {chapter.verified ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" aria-label="Đã kiểm tra" /> : null}
      </button>
    </li>
  );
}

export function ChapterSidebar({ onAddChapter }: { onAddChapter: () => void }) {
  const data = useReview((s) => s.data);
  const selectedId = useReview((s) => s.selectedChapterId);
  const selectChapter = useReview((s) => s.selectChapter);
  const actions = useReviewActions();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = data.chapters.map((c) => c.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    actions.reorderChapters(ids);
  }

  return (
    <nav aria-label="Danh sách chương" className="space-y-2">
      <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-slate-600">Chương</h2>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={data.chapters.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1">
            {data.chapters.map((c) => (
              <SortableItem key={c.id} chapter={c} data={data} active={c.id === selectedId} onSelect={() => selectChapter(c.id)} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <Button variant="outline" className="h-10 w-full" onClick={onAddChapter}>
        <Plus aria-hidden /> Thêm chương
      </Button>
    </nav>
  );
}

/** Mobile: a dropdown instead of the sidebar. */
export function ChapterPicker({ onAddChapter }: { onAddChapter: () => void }) {
  const data = useReview((s) => s.data);
  const selectedId = useReview((s) => s.selectedChapterId);
  const selectChapter = useReview((s) => s.selectChapter);
  return (
    <div className="flex items-center gap-2">
      <Select value={selectedId} onValueChange={selectChapter}>
        <SelectTrigger className="h-11 min-w-0 flex-1 text-base" aria-label="Chọn chương" data-testid="chapter-picker">
          <SelectValue placeholder="Chọn chương" />
        </SelectTrigger>
        <SelectContent>
          {data.chapters.map((c) => {
            const s = chapterStats(data.questions[c.id] ?? []);
            return (
              <SelectItem key={c.id} value={c.id}>
                {c.verified ? '✓ ' : ''}
                {c.title} ({s.count} câu{s.errorQuestions > 0 ? ' · có lỗi' : ''})
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      <Button variant="outline" size="icon" className="size-11" onClick={onAddChapter} aria-label="Thêm chương">
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
