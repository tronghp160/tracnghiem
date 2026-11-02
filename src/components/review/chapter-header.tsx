'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronRight, Info, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { chapterStats } from '@/lib/review/model';
import type { RChapter } from '@/lib/review/types';
import {
  DeleteChapterDialog,
  MoveRangeDialog,
  SplitChapterDialog,
  TextPromptDialog,
} from './review-dialogs';
import { useReview } from './review-store';
import { useReviewActions } from './use-review-actions';

export function ChapterHeader({ chapter }: { chapter: RChapter }) {
  const data = useReview((s) => s.data);
  const issues = useReview((s) => s.chapterIssues[chapter.id] ?? []);
  const actions = useReviewActions();
  const [dialog, setDialog] = useState<'rename' | 'split' | 'range' | 'delete' | null>(null);

  const questions = useMemo(() => data.questions[chapter.id] ?? [], [data.questions, chapter.id]);
  const stats = useMemo(() => chapterStats(questions), [questions]);
  const index = data.chapters.findIndex((c) => c.id === chapter.id);
  const others = data.chapters.filter((c) => c.id !== chapter.id);
  const mismatch = chapter.expectedCount !== null && chapter.expectedCount !== stats.count;

  return (
    <section className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4" aria-label={`Chương ${chapter.title}`}>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-lg font-bold leading-snug sm:text-xl" data-testid="chapter-title">
          {chapter.title}
        </h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="size-10 shrink-0" aria-label="Thao tác với chương" data-testid="chapter-menu">
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem className="h-10" onSelect={() => setDialog('rename')}>
              Đổi tên chương
            </DropdownMenuItem>
            <DropdownMenuItem className="h-10" disabled={index <= 0} onSelect={() => actions.mergeChapterPrev(chapter.id)}>
              Gộp với chương trước
            </DropdownMenuItem>
            <DropdownMenuItem className="h-10" disabled={stats.count < 2} onSelect={() => setDialog('split')}>
              Tách chương tại câu…
            </DropdownMenuItem>
            <DropdownMenuItem className="h-10" disabled={others.length === 0 || stats.count === 0} onSelect={() => setDialog('range')}>
              Chuyển Câu từ … đến … sang chương khác
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-10" disabled={index <= 0} onSelect={() => actions.moveChapter(chapter.id, -1)}>
              <ArrowUp aria-hidden /> Đưa chương lên
            </DropdownMenuItem>
            <DropdownMenuItem className="h-10" disabled={index >= data.chapters.length - 1} onSelect={() => actions.moveChapter(chapter.id, 1)}>
              <ArrowDown aria-hidden /> Đưa chương xuống
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-10 text-red-600 focus:text-red-700" onSelect={() => setDialog('delete')}>
              Xoá chương…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="flex flex-wrap items-center gap-x-2 text-sm text-slate-600" data-testid="chapter-stats">
        <span>{stats.count} câu</span>
        {stats.firstNumber !== null ? (
          <span className="flex items-center">
            · Câu {stats.firstNumber} <ChevronRight className="size-3" aria-hidden /> {stats.lastNumber}
          </span>
        ) : null}
        {chapter.expectedCount !== null ? (
          mismatch ? (
            <span className="flex items-center gap-1 text-amber-700">
              · <AlertTriangle className="size-4" aria-hidden /> Tiêu đề ghi {chapter.expectedCount} câu
            </span>
          ) : (
            <span className="flex items-center gap-1 text-green-700">
              · Tiêu đề ghi {chapter.expectedCount} câu <CheckCircle2 className="size-4" aria-hidden />
            </span>
          )
        ) : null}
      </p>

      {issues
        .filter((i) => i.code !== 'COUNT_MISMATCH')
        .map((i, k) => (
          <p key={k} className="flex items-start gap-1.5 text-sm text-blue-800">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {i.message}
          </p>
        ))}

      {dialog === 'rename' ? (
        <TextPromptDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title="Đổi tên chương"
          label="Tên chương"
          initial={chapter.title}
          confirmLabel="Lưu tên"
          onConfirm={(t) => actions.renameChapter(chapter.id, t)}
        />
      ) : null}
      {dialog === 'split' ? (
        <SplitChapterDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          questions={questions}
          onConfirm={(qid, title) => actions.splitChapter(chapter.id, qid, title)}
        />
      ) : null}
      {dialog === 'range' ? (
        <MoveRangeDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          chapters={data.chapters}
          currentChapterId={chapter.id}
          onConfirm={(from, to, target) => actions.moveRange(chapter.id, from, to, target)}
        />
      ) : null}
      {dialog === 'delete' ? (
        <DeleteChapterDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          chapter={chapter}
          questionCount={stats.count}
          otherChapters={others}
          onConfirm={(moveTo) => actions.deleteChapter(chapter.id, moveTo)}
        />
      ) : null}
    </section>
  );
}

export function ChapterFooter({ chapter }: { chapter: RChapter }) {
  const data = useReview((s) => s.data);
  const selectChapter = useReview((s) => s.selectChapter);
  const actions = useReviewActions();
  const index = data.chapters.findIndex((c) => c.id === chapter.id);
  const next = data.chapters[index + 1];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3 sm:p-4">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium">
        <Checkbox
          checked={chapter.verified}
          onCheckedChange={(v) => actions.setVerified(chapter.id, v === true)}
          className="size-6"
          data-testid="verify-chapter"
        />
        Tôi đã kiểm tra chương này
      </label>
      {next ? (
        <Button
          variant="outline"
          className="h-11"
          onClick={() => {
            selectChapter(next.id);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          Chương tiếp theo <ChevronRight aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
