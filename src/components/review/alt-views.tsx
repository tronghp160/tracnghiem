'use client';

import { useState } from 'react';
import { AlertTriangle, CircleAlert, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { hasSeverity } from '@/lib/review/model';
import type { RChapter } from '@/lib/review/types';
import { cn } from '@/lib/utils';
import { MoveToChapterDialog } from './review-dialogs';
import { useReview, useReviewStoreApi } from './review-store';
import type { ListItem } from './question-list';
import { useReviewActions } from './use-review-actions';

function useJump() {
  const store = useReviewStoreApi();
  return (id: string) => {
    store.getState().setViewMode('detail');
    // wait for the detail view to mount before asking it to scroll
    setTimeout(() => store.getState().focusQuestion(id), 50);
  };
}

/** "Bảng đáp án rút gọn": 1-A 2-C 3-B… to compare with the original file at a glance. */
export function AnswerSheetView({ items }: { items: ListItem[] }) {
  const jump = useJump();
  return (
    <div className="rounded-2xl border bg-white p-3 sm:p-4">
      <p className="mb-3 text-sm text-slate-600">
        Bấm vào một ô để xem chi tiết câu đó. Ô <span className="font-semibold text-red-700">đỏ</span> là câu lỗi,{' '}
        <span className="font-semibold text-amber-700">vàng</span> là câu có cảnh báo.
      </p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2" data-testid="answer-sheet">
        {items.map(({ q }) => {
          const error = !q.excluded && hasSeverity(q, 'error');
          const warning = !q.excluded && !error && hasSeverity(q, 'warning');
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => jump(q.id)}
                className={cn(
                  'flex h-12 w-full items-center justify-center rounded-lg border-2 text-base font-semibold transition-colors',
                  error && 'border-red-400 bg-red-50 text-red-800',
                  warning && 'border-amber-400 bg-amber-50 text-amber-800',
                  !error && !warning && 'border-slate-200 bg-white hover:border-blue-400',
                  q.excluded && 'opacity-50 line-through',
                )}
                aria-label={`Câu ${q.originalNumber ?? '?'}: đáp án ${q.correctKeys.join(', ') || 'chưa có'}`}
              >
                {q.originalNumber ?? '?'}-{q.correctKeys.join('') || '?'}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** One line per question; checkboxes allow moving / skipping many at once. */
export function CompactListView({ items, chapters }: { items: ListItem[]; chapters: RChapter[] }) {
  const selection = useReview((s) => s.selection);
  const store = useReviewStoreApi();
  const actions = useReviewActions();
  const jump = useJump();
  const [moving, setMoving] = useState(false);
  const allSelected = items.length > 0 && items.every((i) => selection.includes(i.q.id));

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex items-center gap-3 border-b bg-slate-50 px-3 py-2 text-sm font-medium">
          <Checkbox
            checked={allSelected}
            onCheckedChange={(v) => store.getState().setSelection(v === true ? items.map((i) => i.q.id) : [])}
            aria-label="Chọn tất cả câu đang hiển thị"
            className="size-5"
          />
          <span>Câu</span>
          <span className="ml-auto">Đáp án</span>
        </div>
        <ul className="divide-y">
          {items.map(({ q, chapterTitle }) => {
            const error = !q.excluded && hasSeverity(q, 'error');
            const warning = !q.excluded && !error && hasSeverity(q, 'warning');
            return (
              <li key={q.id} className={cn('flex items-center gap-3 px-3 py-1.5', q.excluded && 'opacity-50')}>
                <Checkbox
                  checked={selection.includes(q.id)}
                  onCheckedChange={() => store.getState().toggleSelected(q.id)}
                  aria-label={`Chọn Câu ${q.originalNumber ?? '?'}`}
                  className="size-5"
                />
                <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left" onClick={() => jump(q.id)}>
                  <span className="w-12 shrink-0 font-semibold">{q.originalNumber ?? '?'}</span>
                  <span className="min-w-0 truncate text-sm text-slate-700">
                    {q.stem.slice(0, 60) || '(không có nội dung)'}
                    {chapterTitle ? <span className="ml-1 text-xs text-slate-500">· {chapterTitle}</span> : null}
                  </span>
                </button>
                {error ? <CircleAlert className="size-4 shrink-0 text-red-600" aria-label="Có lỗi" /> : null}
                {warning ? <AlertTriangle className="size-4 shrink-0 text-amber-600" aria-label="Có cảnh báo" /> : null}
                {q.excluded ? <EyeOff className="size-4 shrink-0 text-slate-600" aria-label="Đã bỏ qua" /> : null}
                <span className="w-10 shrink-0 text-right font-bold text-green-700">{q.correctKeys.join('') || '?'}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {selection.length > 0 ? (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-2xl border bg-slate-900 p-3 text-white shadow-lg">
          <span className="text-sm font-medium">Đã chọn {selection.length} câu</span>
          <span className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" className="h-9" onClick={() => setMoving(true)}>
              Chuyển sang chương…
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="h-9"
              onClick={() => {
                actions.excludeMany(selection);
                store.getState().setSelection([]);
              }}
            >
              Bỏ qua các câu này
            </Button>
            <Button size="sm" variant="ghost" className="h-9 text-white hover:bg-white/10 hover:text-white" onClick={() => store.getState().setSelection([])}>
              Bỏ chọn
            </Button>
          </span>
        </div>
      ) : null}

      {moving ? (
        <MoveToChapterDialog
          open
          onOpenChange={(o) => !o && setMoving(false)}
          chapters={chapters}
          count={selection.length}
          onConfirm={(id) => {
            actions.moveQuestions(selection, id);
            store.getState().setSelection([]);
          }}
        />
      ) : null}
    </div>
  );
}
