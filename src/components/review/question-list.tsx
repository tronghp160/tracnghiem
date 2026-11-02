'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import type { RChapter, RQuestion } from '@/lib/review/types';
import { QuestionCard } from './question-card';
import { useReview, useReviewStoreApi } from './review-store';

export interface ListItem {
  q: RQuestion;
  chapterTitle?: string;
}

const VIRTUALIZE_ABOVE = 150;

function useFocusScroll(items: ListItem[], scrollToIndex: ((index: number) => void) | null) {
  const store = useReviewStoreApi();
  const focusId = useReview((s) => s.focusQuestionId);
  useEffect(() => {
    if (!focusId) return;
    const index = items.findIndex((i) => i.q.id === focusId);
    if (index >= 0) {
      if (scrollToIndex) scrollToIndex(index);
      else document.getElementById(`q-${focusId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    const t = setTimeout(() => store.getState().focusQuestion(null), 2500);
    return () => clearTimeout(t);
  }, [focusId, items, scrollToIndex, store]);
  return focusId;
}

function PlainList({ items, chapters, selectable }: { items: ListItem[]; chapters: RChapter[]; selectable: boolean }) {
  const selection = useReview((s) => s.selection);
  const store = useReviewStoreApi();
  const focusId = useFocusScroll(items, null);
  return (
    <div className="space-y-3">
      {items.map(({ q, chapterTitle }) => (
        <QuestionCard
          key={q.id}
          q={q}
          chapters={chapters}
          chapterTitle={chapterTitle}
          highlighted={focusId === q.id}
          selectable={selectable}
          selected={selection.includes(q.id)}
          onToggleSelect={(id) => store.getState().toggleSelected(id)}
        />
      ))}
    </div>
  );
}

function VirtualList({ items, chapters, selectable }: { items: ListItem[]; chapters: RChapter[]; selectable: boolean }) {
  const selection = useReview((s) => s.selection);
  const store = useReviewStoreApi();
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    setScrollMargin(listRef.current?.offsetTop ?? 0);
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => 380,
    overscan: 6,
    scrollMargin,
    getItemKey: (i) => items[i].q.id,
  });
  const focusId = useFocusScroll(items, (index) => virtualizer.scrollToIndex(index, { align: 'center' }));

  return (
    <div ref={listRef} style={{ height: virtualizer.getTotalSize(), position: 'relative' }} data-testid="virtual-list">
      {virtualizer.getVirtualItems().map((v) => {
        const { q, chapterTitle } = items[v.index];
        return (
          <div
            key={v.key}
            data-index={v.index}
            ref={virtualizer.measureElement}
            style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${v.start - scrollMargin}px)`, paddingBottom: 12 }}
          >
            <QuestionCard
              q={q}
              chapters={chapters}
              chapterTitle={chapterTitle}
              highlighted={focusId === q.id}
              selectable={selectable}
              selected={selection.includes(q.id)}
              onToggleSelect={(id) => store.getState().toggleSelected(id)}
            />
          </div>
        );
      })}
    </div>
  );
}

/** Cards of the current chapter (or of the filtered questions of all chapters); virtualised for big lists. */
export function QuestionList({
  items,
  chapters,
  selectable = false,
}: {
  items: ListItem[];
  chapters: RChapter[];
  selectable?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed bg-white p-8 text-center text-slate-600">
        Không có câu nào để hiển thị.
      </div>
    );
  }
  return items.length > VIRTUALIZE_ABOVE ? (
    <VirtualList items={items} chapters={chapters} selectable={selectable} />
  ) : (
    <PlainList items={items} chapters={chapters} selectable={selectable} />
  );
}
