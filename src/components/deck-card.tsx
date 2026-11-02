import Link from 'next/link';
import { ClipboardCheck, FileQuestion } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import type { DeckListItem } from '@/lib/queries/decks';

export function DeckCard({ deck }: { deck: DeckListItem }) {
  const href = deck.status === 'draft' ? `/decks/${deck.id}/review` : `/decks/${deck.id}`;
  const donePct = deck.questionCount > 0 ? Math.round((deck.answered / deck.questionCount) * 100) : 0;
  const correctPct = deck.answered > 0 ? Math.round((deck.correct / deck.answered) * 100) : 0;

  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-sm transition hover:border-blue-400 hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-lg font-semibold leading-snug group-hover:text-blue-700">
            {deck.title}
          </h2>
          {deck.subject ? <p className="truncate text-sm text-slate-500">{deck.subject}</p> : null}
        </div>
        {deck.status === 'draft' ? (
          <Badge className="shrink-0 bg-amber-100 text-amber-800 hover:bg-amber-100">
            <ClipboardCheck aria-hidden /> Cần kiểm tra
          </Badge>
        ) : (
          <Badge className="shrink-0 bg-green-100 text-green-800 hover:bg-green-100">Sẵn sàng</Badge>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-sm text-slate-600">
        <FileQuestion className="size-4" aria-hidden /> {deck.questionCount} câu hỏi
      </div>

      {deck.status === 'ready' ? (
        <div className="space-y-1">
          <Progress value={donePct} className="h-2" aria-label="Tiến độ đã làm" />
          <p className="text-xs text-slate-500">
            Đã làm {deck.answered}/{deck.questionCount} câu
            {deck.answered > 0 ? ` · đúng ${correctPct}%` : ''}
          </p>
        </div>
      ) : (
        <p className="text-xs text-slate-500">Bấm để đối chiếu từng câu với file gốc.</p>
      )}
    </Link>
  );
}
