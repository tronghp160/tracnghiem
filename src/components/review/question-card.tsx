'use client';

import { memo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Info,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import type { Issue } from '@/lib/parser';
import { MANUAL_REASON } from '@/lib/parser';
import { MAX_OPTIONS, hasSeverity, type QuestionEdit } from '@/lib/review/model';
import type { RChapter, RQuestion } from '@/lib/review/types';
import { cn } from '@/lib/utils';
import { AutoTextarea } from './auto-textarea';
import {
  ConfirmDialog,
  MoveToChapterDialog,
  SplitQuestionDialog,
} from './review-dialogs';
import { SourcePreview } from './source-preview';
import { useReviewActions, type ReviewActions } from './use-review-actions';

const CONFIDENCE: Record<RQuestion['confidence'], { label: string; className: string }> = {
  high: { label: 'Độ tin cậy: Cao', className: 'bg-green-100 text-green-800' },
  medium: { label: 'Độ tin cậy: Trung bình', className: 'bg-amber-100 text-amber-800' },
  low: { label: 'Độ tin cậy: Thấp', className: 'bg-orange-100 text-orange-800' },
  none: { label: 'Chưa có đáp án', className: 'bg-red-100 text-red-800' },
};

function IssueRow({ issue }: { issue: Issue }) {
  const Icon = issue.severity === 'error' ? CircleAlert : issue.severity === 'warning' ? AlertTriangle : Info;
  const color =
    issue.severity === 'error' ? 'text-red-700' : issue.severity === 'warning' ? 'text-amber-700' : 'text-slate-600';
  return (
    <li className={cn('flex items-start gap-1.5 text-sm', color)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{issue.message}</span>
    </li>
  );
}

/** Letter button: tap = this is the answer; shift-click or long-press = toggle (several answers). */
function OptionLetter({
  letter,
  correct,
  onSelect,
  onToggle,
}: {
  letter: string;
  correct: boolean;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      aria-pressed={correct}
      aria-label={`Chọn ${letter} làm đáp án đúng`}
      title="Bấm để chọn làm đáp án đúng. Giữ Shift (hoặc nhấn giữ) để chọn nhiều đáp án."
      data-testid={`option-letter-${letter}`}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full border-2 text-base font-bold transition-colors focus-visible:ring-3 focus-visible:ring-blue-300 focus-visible:outline-none',
        correct
          ? 'border-green-600 bg-green-600 text-white'
          : 'border-slate-300 bg-white text-slate-700 hover:border-blue-500 hover:bg-blue-50',
      )}
      onPointerDown={() => {
        longPressed.current = false;
        clear();
        timer.current = setTimeout(() => {
          longPressed.current = true;
          onToggle();
        }, 550);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onClick={(e) => {
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        if (e.shiftKey) onToggle();
        else onSelect();
      }}
    >
      {correct ? <Check className="size-5" aria-hidden /> : letter}
    </button>
  );
}

function EditForm({
  q,
  onCancel,
  onSave,
  actions,
}: {
  q: RQuestion;
  onCancel: () => void;
  onSave: (edit: QuestionEdit) => void;
  actions: ReviewActions;
}) {
  const [stem, setStem] = useState(q.stem);
  const [rows, setRows] = useState(q.options.map((o, i) => ({ originalIndex: i as number | undefined, text: o.text })));
  const [noShuffle, setNoShuffle] = useState(q.noShuffle);
  const [number, setNumber] = useState(q.originalNumber === null ? '' : String(q.originalNumber));
  void actions;

  return (
    <div className="space-y-3" data-testid="edit-form">
      <div className="space-y-1.5">
        <Label htmlFor={`stem-${q.id}`}>Nội dung câu hỏi</Label>
        <AutoTextarea id={`stem-${q.id}`} value={stem} onChange={(e) => setStem(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label>Các phương án</Label>
        {rows.map((r, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
              {'ABCDEFGH'[i]}
            </span>
            <AutoTextarea
              aria-label={`Phương án ${'ABCDEFGH'[i]}`}
              value={r.text}
              onChange={(e) => setRows((rs) => rs.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 shrink-0 text-red-600"
              aria-label={`Xoá phương án ${'ABCDEFGH'[i]}`}
              onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        {rows.length < MAX_OPTIONS ? (
          <Button type="button" variant="outline" className="h-10" onClick={() => setRows((rs) => [...rs, { originalIndex: undefined, text: '' }])}>
            <Plus aria-hidden /> Thêm phương án
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={noShuffle} onCheckedChange={(v) => setNoShuffle(v === true)} />
          Không trộn phương án (có &quot;Cả A và B&quot;…)
        </label>
        <div className="flex items-center gap-2 text-sm">
          <Label htmlFor={`num-${q.id}`} className="shrink-0">
            Số câu trong file
          </Label>
          <Input
            id={`num-${q.id}`}
            inputMode="numeric"
            className="h-9 w-20"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 5))}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="h-10" onClick={onCancel}>
          <X aria-hidden /> Huỷ
        </Button>
        <Button
          type="button"
          className="h-10"
          data-testid="edit-save"
          onClick={() =>
            onSave({
              stem: stem.trim(),
              options: rows.map((r) => ({ originalIndex: r.originalIndex, text: r.text.trim() })),
              noShuffle,
              originalNumber: number === '' ? null : Number(number),
            })
          }
        >
          <Check aria-hidden /> Lưu
        </Button>
      </div>
    </div>
  );
}

interface Props {
  q: RQuestion;
  chapters: RChapter[];
  chapterTitle?: string;
  highlighted?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

export const QuestionCard = memo(function QuestionCard({
  q,
  chapters,
  chapterTitle,
  highlighted,
  selectable,
  selected,
  onToggleSelect,
}: Props) {
  const actions = useReviewActions();
  const [showSource, setShowSource] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<'move' | 'split' | 'delete' | null>(null);

  const hasError = !q.excluded && hasSeverity(q, 'error');
  const hasWarning = !q.excluded && !hasError && hasSeverity(q, 'warning');
  const conf = CONFIDENCE[q.confidence];
  const manual = q.detectionReason === MANUAL_REASON;
  const otherChapters = chapters.filter((c) => c.id !== q.chapterId);

  return (
    <article
      id={`q-${q.id}`}
      data-testid={`question-${q.originalNumber ?? q.id}`}
      data-excluded={q.excluded || undefined}
      className={cn(
        'rounded-2xl border-2 bg-white p-3 shadow-sm sm:p-4',
        hasError && 'border-red-400',
        hasWarning && 'border-amber-400',
        !hasError && !hasWarning && 'border-slate-200',
        q.excluded && 'opacity-60',
        highlighted && 'ring-4 ring-blue-300',
      )}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {selectable ? (
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggleSelect?.(q.id)}
            aria-label={`Chọn Câu ${q.originalNumber ?? ''}`}
            className="size-5"
          />
        ) : null}
        <h3 className="text-base font-bold">
          Câu {q.originalNumber ?? '?'}{' '}
          <span className="text-xs font-normal text-slate-500">(số trong file: {q.originalNumber ?? 'không rõ'})</span>
        </h3>
        {chapterTitle ? <span className="truncate text-xs text-slate-500">· {chapterTitle}</span> : null}
        {q.editedByUser ? <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Đã sửa</Badge> : null}
        {q.excluded ? <Badge className="bg-slate-200 text-slate-700 hover:bg-slate-200">Đã bỏ qua</Badge> : null}
        <span className="ml-auto flex items-center gap-1">
          <Badge className={cn('hover:bg-current/10', conf.className)} variant="secondary">
            {manual ? 'Bạn đã chọn' : conf.label}
          </Badge>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-10" aria-label="Thao tác với câu này" data-testid="qmenu">
                <MoreVertical aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem className="h-10" onSelect={() => setEditing(true)}>
                <Pencil aria-hidden /> Sửa nội dung &amp; phương án
              </DropdownMenuItem>
              <DropdownMenuItem
                className="h-10"
                disabled={q.options.length >= MAX_OPTIONS}
                onSelect={() => {
                  actions.addOption(q);
                  setEditing(true);
                }}
              >
                <Plus aria-hidden /> Thêm phương án
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="h-10" disabled={q.options.length === 0}>
                  <Trash2 aria-hidden /> Xoá phương án
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {q.options.map((o, i) => (
                    <DropdownMenuItem key={i} className="h-10" onSelect={() => actions.removeOption(q, i)}>
                      {o.key}. {o.text.slice(0, 30) || '(trống)'}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="h-10" disabled={otherChapters.length === 0} onSelect={() => setDialog('move')}>
                Chuyển sang chương…
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10" disabled={q.options.length < 2} onSelect={() => setDialog('split')}>
                Tách thành 2 câu…
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10" onSelect={() => actions.mergeNext(q)}>
                Gộp với câu tiếp theo
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="h-10" onSelect={() => actions.toggleExcluded(q)}>
                {q.excluded ? 'Dùng lại câu này' : 'Bỏ qua câu này (không học)'}
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10 text-red-600 focus:text-red-700" onSelect={() => setDialog('delete')}>
                <Trash2 aria-hidden /> Xoá câu
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </header>

      {editing ? (
        <div className="mt-3">
          <EditForm
            q={q}
            actions={actions}
            onCancel={() => setEditing(false)}
            onSave={(edit) => {
              actions.saveEdit(q, edit);
              setEditing(false);
            }}
          />
        </div>
      ) : (
        <>
          <p className="mt-2 whitespace-pre-line text-[17px] leading-relaxed text-slate-900">
            {q.stem || <span className="italic text-red-600">(câu hỏi không có nội dung)</span>}
          </p>

          <ul className="mt-3 space-y-2">
            {q.options.map((o, i) => {
              const correct = q.correctKeys.includes(o.key);
              return (
                <li
                  key={i}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-2',
                    correct ? 'border-green-300 bg-green-50' : 'border-slate-200',
                  )}
                >
                  <OptionLetter
                    letter={o.key}
                    correct={correct}
                    onSelect={() => actions.setAnswer(q, o.key)}
                    onToggle={() => actions.setAnswer(q, o.key, { multi: true })}
                  />
                  <span className="min-w-0 flex-1 whitespace-pre-line break-words pt-2 text-base leading-snug">
                    {o.text || <span className="italic text-slate-400">(trống)</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {q.options.length === 0 ? <p className="mt-2 text-sm text-red-600">Câu này chưa có phương án nào.</p> : null}

          {q.detectionReason ? (
            <p className="mt-3 flex items-start gap-1.5 text-sm text-slate-600">
              <Info className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden />
              <span>
                Nhận diện: {q.detectionReason}
                {q.noShuffle ? ' · không trộn phương án' : ''}
              </span>
            </p>
          ) : null}
        </>
      )}

      {q.issues.length > 0 && !editing ? (
        <ul className="mt-2 space-y-1" data-testid="issues">
          {q.issues.map((issue, i) => (
            <IssueRow key={i} issue={issue} />
          ))}
        </ul>
      ) : null}

      <footer className="mt-3">
        <Button
          type="button"
          variant="ghost"
          className="h-9 px-2 text-sm text-blue-700"
          aria-expanded={showSource}
          onClick={() => setShowSource((v) => !v)}
        >
          {showSource ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />} Xem đoạn gốc
        </Button>
        {showSource ? <SourcePreview source={q.source} /> : null}
      </footer>

      {dialog === 'move' ? (
        <MoveToChapterDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          chapters={chapters}
          count={1}
          excludeChapterId={q.chapterId}
          onConfirm={(id) => actions.moveQuestions([q.id], id)}
        />
      ) : null}
      {dialog === 'split' ? (
        <SplitQuestionDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          question={q}
          onConfirm={(at, stem) => actions.splitQuestion(q, at, stem)}
        />
      ) : null}
      {dialog === 'delete' ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Xoá Câu ${q.originalNumber ?? '?'}?`}
          description="Câu hỏi sẽ bị xoá khỏi bộ đề. Bạn có thể hoàn tác ngay sau đó."
          confirmLabel="Xoá câu"
          destructive
          onConfirm={() => actions.deleteQuestion(q)}
        />
      ) : null}
    </article>
  );
});
