import { Check } from 'lucide-react';
import type { ReviewData } from '@/lib/review/types';
import { cn } from '@/lib/utils';

/** Read-only view of a deck (admin): chapters with their questions and the stored answers. */
export function QuestionsPreview({ data }: { data: ReviewData }) {
  return (
    <div className="space-y-3">
      {data.chapters.map((c) => {
        const list = data.questions[c.id] ?? [];
        return (
          <details key={c.id} className="rounded-2xl border bg-white">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 py-2 font-semibold">
              {c.title}
              <span className="text-sm font-normal text-slate-600">({list.length} câu)</span>
            </summary>
            <ol className="space-y-3 border-t p-4">
              {list.map((q) => (
                <li key={q.id} className={cn('space-y-1', q.excluded && 'opacity-50')}>
                  <p className="text-sm font-medium">
                    Câu {q.originalNumber ?? '?'}. {q.stem}
                  </p>
                  <ul className="space-y-0.5 pl-3 text-sm">
                    {q.options.map((o, i) => {
                      const correct = q.correctKeys.includes(o.key);
                      return (
                        <li key={i} className={cn('flex gap-1.5', correct && 'font-semibold text-green-700')}>
                          {correct ? <Check className="mt-0.5 size-4 shrink-0" aria-label="Đáp án đúng" /> : <span className="w-4 shrink-0" />}
                          <span>
                            {o.key}. {o.text}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {q.issues.length > 0 ? (
                    <p className="pl-3 text-xs text-amber-700">{q.issues.map((i) => i.message).join(' · ')}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </details>
        );
      })}
    </div>
  );
}
