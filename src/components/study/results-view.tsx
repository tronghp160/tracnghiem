'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Check, Clock, Flag, Loader2, Minus, RotateCcw, Star, Trophy, X } from 'lucide-react';
import { startSession, toggleStar } from '@/actions/study';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { ResultsView as Results } from '@/lib/services/study-service';
import { formatDuration } from '@/lib/study/grading';
import { cn } from '@/lib/utils';
import { QuickFixDialog } from './quick-fix-dialog';

const MODE_LABEL: Record<Results['session']['mode'], string> = {
  practice: 'Luyện tập',
  exam: 'Thi thử',
  wrong_review: 'Ôn câu sai',
  starred: 'Câu đánh dấu ★',
};

function Compare({ now, before }: { now: number; before: number | null }) {
  if (before === null) return <span className="text-slate-600">Đây là lần đầu bạn làm kiểu này.</span>;
  const diff = now - before;
  const Icon = diff > 0 ? ArrowUp : diff < 0 ? ArrowDown : Minus;
  return (
    <span className={cn('inline-flex items-center gap-1 font-medium', diff > 0 ? 'text-green-700' : diff < 0 ? 'text-red-700' : 'text-slate-600')}>
      <Icon className="size-4" aria-hidden />
      {diff === 0 ? 'Bằng lần trước' : `${diff > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(diff)}% so với lần trước (${before}%)`}
    </span>
  );
}

export function ResultsView({ results }: { results: Results }) {
  const router = useRouter();
  const { session, wrong } = results;
  const [starred, setStarred] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(wrong.map((w) => [w.questionId, w.starred])),
  );
  const [redoing, setRedoing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [fixing, setFixing] = useState<string | null>(null);

  async function redoWrong() {
    setRedoing(true);
    const res = await startSession(session.deckId, { mode: 'practice', fromSessionId: session.id });
    if (!res.ok) {
      toast.error(res.error);
      setRedoing(false);
      return;
    }
    router.push(`/decks/${session.deckId}/study?session=${res.data.sessionId}`);
  }

  async function star(questionId: string) {
    const next = !starred[questionId];
    setStarred((s) => ({ ...s, [questionId]: next }));
    const res = await toggleStar(questionId, next);
    if (!res.ok) {
      setStarred((s) => ({ ...s, [questionId]: !next }));
      toast.error(res.error);
    }
  }

  const good = session.percent >= 80;
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-5" data-testid="results">
      <section className="rounded-2xl border bg-white p-5 text-center shadow-sm">
        <p className="text-sm text-slate-600">
          {MODE_LABEL[session.mode]} · {results.deckTitle}
        </p>
        <Trophy className={cn('mx-auto mt-2 size-10', good ? 'text-amber-500' : 'text-slate-500')} aria-hidden />
        <p className="mt-1 text-4xl font-bold" data-testid="score">
          {session.correct}/{session.total} đúng
        </p>
        <p className={cn('text-2xl font-semibold', good ? 'text-green-600' : 'text-blue-600')} data-testid="percent">
          {session.percent}%
        </p>
        <Progress value={session.percent} className="mx-auto mt-3 h-3 max-w-xs" aria-label="Tỉ lệ đúng" />
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-slate-600">
          {session.durationSec !== null ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" aria-hidden /> {formatDuration(session.durationSec)}
            </span>
          ) : null}
          {session.answered < session.total ? <span>Đã làm {session.answered}/{session.total} câu</span> : null}
        </div>
        <p className="mt-2 text-sm">
          <Compare now={session.percent} before={results.previousPercent} />
        </p>
      </section>

      {results.byChapter.length > 1 ? (
        <section className="space-y-2 rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">Kết quả theo chương</h2>
          <ul className="space-y-2">
            {results.byChapter.map((c) => (
              <li key={c.title} className="space-y-1">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">{c.title}</span>
                  <span className="shrink-0 font-medium">
                    {c.correct}/{c.total}
                  </span>
                </div>
                <Progress value={c.total > 0 ? (c.correct / c.total) * 100 : 0} className="h-2" aria-label={`Kết quả ${c.title}`} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {wrong.length > 0 ? (
          <Button className="h-12 flex-1 text-base" onClick={redoWrong} disabled={redoing} data-testid="redo-wrong">
            {redoing ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
            Làm lại các câu sai ({wrong.length})
          </Button>
        ) : null}
        <Button asChild variant="outline" className="h-12 flex-1 text-base">
          <Link href={`/decks/${session.deckId}`}>Làm phiên mới</Link>
        </Button>
        <Button asChild variant="ghost" className="h-12 flex-1 text-base">
          <Link href={`/decks/${session.deckId}`}>Về bộ đề</Link>
        </Button>
      </div>

      {wrong.length > 0 ? (
        <section className="space-y-2" aria-label="Các câu sai">
          <h2 className="text-lg font-semibold">Các câu cần xem lại ({wrong.length})</h2>
          <ul className="space-y-2">
            {wrong.map((w) => {
              const expanded = open === w.questionId;
              return (
                <li key={w.questionId} className="rounded-xl border bg-white">
                  <button
                    type="button"
                    className="flex min-h-12 w-full items-start gap-2 p-3 text-left"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : w.questionId)}
                  >
                    <span className="mt-0.5 shrink-0 rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">
                      Câu {w.originalNumber ?? '?'}
                    </span>
                    <span className={cn('flex-1 text-sm', !expanded && 'line-clamp-2')}>{w.stem}</span>
                  </button>
                  {expanded ? (
                    <div className="space-y-2 border-t p-3">
                      <p className="text-xs text-slate-600">{w.chapterTitle}</p>
                      <ul className="space-y-1.5">
                        {w.options.map((o, i) => {
                          const correct = w.correctKeys.includes(o.key);
                          const picked = w.chosenKey === o.key;
                          return (
                            <li
                              key={o.key}
                              className={cn(
                                'flex items-start gap-2 rounded-lg border p-2 text-sm',
                                correct && 'border-green-500 bg-green-50',
                                picked && !correct && 'border-red-500 bg-red-50',
                              )}
                            >
                              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
                                {correct ? <Check className="size-4 text-green-700" aria-label="Đáp án đúng" /> : picked ? <X className="size-4 text-red-700" aria-label="Bạn đã chọn" /> : null}
                              </span>
                              <span>
                                <b>{'ABCDEFGH'[i]}.</b> {o.text}
                                {picked ? <em className="ml-1 text-xs text-red-700">(bạn chọn)</em> : null}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {w.chosenKey === null ? <p className="text-sm text-slate-600">Bạn chưa trả lời câu này.</p> : null}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9"
                        aria-pressed={!!starred[w.questionId]}
                        onClick={() => star(w.questionId)}
                      >
                        <Star className={cn(starred[w.questionId] && 'fill-amber-400 text-amber-500')} aria-hidden />
                        {starred[w.questionId] ? 'Đã đánh dấu' : 'Đánh dấu sao'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="ml-2 h-9"
                        onClick={() => setFixing(w.questionId)}
                        data-testid="fix-answer"
                      >
                        <Flag aria-hidden /> Sửa đáp án đúng
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p className="rounded-2xl border border-green-200 bg-green-50 p-4 text-center font-medium text-green-800">
          Tuyệt vời! Bạn không sai câu nào.
        </p>
      )}
      {fixing ? (
        (() => {
          const w = wrong.find((x) => x.questionId === fixing)!;
          return (
            <QuickFixDialog
              questionId={w.questionId}
              stem={w.stem}
              options={w.options}
              currentKeys={w.correctKeys}
              onSaved={() => router.refresh()}
              onClose={() => setFixing(null)}
            />
          );
        })()
      ) : null}
    </div>
  );
}
