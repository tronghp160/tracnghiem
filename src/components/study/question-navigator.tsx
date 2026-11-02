'use client';

import { Star } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

export type NavStatus = 'unanswered' | 'correct' | 'wrong' | 'answered';

const STYLES: Record<NavStatus, string> = {
  unanswered: 'border-slate-300 bg-slate-100 text-slate-600',
  correct: 'border-green-600 bg-green-100 text-green-900',
  wrong: 'border-red-600 bg-red-100 text-red-900',
  answered: 'border-blue-600 bg-blue-100 text-blue-900',
};

export interface NavItem {
  status: NavStatus;
  starred: boolean;
}

/** Grid of question numbers: grey = not done, green/red (practice) or blue (exam) = done, ★ = starred. */
export function QuestionNavigator({
  open,
  onOpenChange,
  items,
  current,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavItem[];
  current: number;
  onSelect: (index: number) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto sm:mx-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Danh sách câu hỏi</SheetTitle>
          <SheetDescription>Bấm vào số câu để nhảy tới câu đó.</SheetDescription>
        </SheetHeader>
        <ul className="grid grid-cols-6 gap-2 px-4 pb-6 sm:grid-cols-8" data-testid="navigator">
          {items.map((item, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  onSelect(i);
                  onOpenChange(false);
                }}
                aria-label={`Câu ${i + 1}${item.starred ? ', đã đánh dấu sao' : ''}`}
                aria-current={i === current ? 'true' : undefined}
                className={cn(
                  'relative flex h-11 w-full items-center justify-center rounded-lg border-2 text-sm font-semibold',
                  STYLES[item.status],
                  i === current && 'ring-2 ring-blue-500 ring-offset-1',
                )}
              >
                {i + 1}
                {item.starred ? (
                  <Star className="absolute -top-1.5 -right-1.5 size-4 fill-amber-400 text-amber-500" aria-hidden />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
