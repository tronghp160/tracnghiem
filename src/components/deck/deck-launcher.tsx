'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, ClipboardCheck, Play, RotateCcw, Star, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { DeckOverview } from '@/lib/services/study-service';
import type { SessionMode } from '@/lib/validation/study';
import { cn } from '@/lib/utils';
import { SessionSetupDialog } from './session-setup-dialog';

const MODE_NAME: Record<SessionMode, string> = {
  practice: 'luyện tập',
  exam: 'thi thử',
  wrong_review: 'ôn câu sai',
  starred: 'câu đánh dấu ★',
};

export function DeckLauncher({ deckId, overview }: { deckId: string; overview: DeckOverview }) {
  const [setup, setSetup] = useState<{ mode: SessionMode; chapterIds: string[] } | null>(null);
  const { unfinished } = overview;
  const chapters = overview.chapters.filter((c) => c.total > 0);

  return (
    <div className="space-y-5">
      {unfinished ? (
        <Link
          href={`/decks/${deckId}/attempts/${unfinished.id}?page=0`}
          className="flex items-center gap-3 rounded-2xl border-2 border-blue-500 bg-blue-50 p-4 hover:bg-blue-100"
          data-testid="resume"
        >
          <Play className="size-8 shrink-0 text-blue-600" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">
              Tiếp tục phiên dở ({unfinished.answered}/{unfinished.total})
            </span>
            <span className="block text-sm text-slate-600">Phiên {MODE_NAME[unfinished.mode]} bạn chưa làm xong.</span>
          </span>
        </Link>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2" data-testid="mode-buttons">
        <Button className="h-16 justify-start gap-3 text-lg" onClick={() => setSetup({ mode: 'practice', chapterIds: [] })} data-testid="mode-practice">
          <BookOpen className="size-6" aria-hidden /> Luyện tập
        </Button>
        <Button className="h-16 justify-start gap-3 bg-indigo-600 text-lg hover:bg-indigo-700" onClick={() => setSetup({ mode: 'exam', chapterIds: [] })} data-testid="mode-exam">
          <Timer className="size-6" aria-hidden /> Thi thử
        </Button>
        <Button
          variant="outline"
          className="h-16 justify-start gap-3 text-lg"
          disabled={overview.wrongCount === 0}
          onClick={() => setSetup({ mode: 'wrong_review', chapterIds: [] })}
          data-testid="mode-wrong"
        >
          <RotateCcw className="size-6 text-red-600" aria-hidden /> Ôn câu sai
          <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-sm font-semibold text-red-700">{overview.wrongCount}</span>
        </Button>
        <Button
          variant="outline"
          className="h-16 justify-start gap-3 text-lg"
          disabled={overview.starredCount === 0}
          onClick={() => setSetup({ mode: 'starred', chapterIds: [] })}
          data-testid="mode-starred"
        >
          <Star className="size-6 text-amber-500" aria-hidden /> Câu đánh dấu ★
          <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-amber-700">{overview.starredCount}</span>
        </Button>
      </div>

      <section aria-label="Các chương" className="space-y-2">
        <h2 className="text-lg font-semibold">Các chương</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {chapters.map((c) => {
            const pct = c.total > 0 ? Math.round((c.answered / c.total) * 100) : 0;
            const correctPct = c.answered > 0 ? Math.round((c.correct / c.answered) * 100) : 0;
            return (
              <li key={c.id} className="flex flex-col gap-2 rounded-2xl border bg-white p-4" data-testid="chapter-card">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold leading-snug">{c.title}</h3>
                    <p className="text-sm text-slate-600">{c.total} câu</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 shrink-0"
                    onClick={() => setSetup({ mode: 'practice', chapterIds: [c.id] })}
                    data-testid="chapter-practice"
                  >
                    Luyện tập
                  </Button>
                </div>
                <Progress value={pct} className="h-2" aria-label={`Đã làm ${pct}%`} />
                <p className="text-xs text-slate-600">
                  Đã làm {c.answered}/{c.total}
                  {c.answered > 0 ? (
                    <>
                      {' '}
                      · <span className={cn('font-medium', correctPct >= 80 ? 'text-green-700' : 'text-slate-700')}>đúng {correctPct}%</span>
                    </>
                  ) : null}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      {setup ? (
        <SessionSetupDialog
          deckId={deckId}
          mode={setup.mode}
          chapters={chapters.map((c) => ({ id: c.id, title: c.title, total: c.total }))}
          initialChapterIds={setup.chapterIds}
          poolSize={setup.mode === 'wrong_review' ? overview.wrongCount : setup.mode === 'starred' ? overview.starredCount : undefined}
          onClose={() => setSetup(null)}
        />
      ) : null}
    </div>
  );
}

export function DraftNotice({ deckId }: { deckId: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
      <ClipboardCheck className="size-8 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold">Bộ đề chưa đối chiếu xong</p>
        <p className="text-sm text-slate-700">Hãy kiểm tra đáp án với file gốc, bấm &quot;Hoàn tất kiểm tra&quot; rồi mới bắt đầu học.</p>
      </div>
      <Button asChild className="h-11">
        <Link href={`/decks/${deckId}/review`}>Tiếp tục đối chiếu</Link>
      </Button>
    </div>
  );
}
