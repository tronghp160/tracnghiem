'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { RChapter, RQuestion } from '@/lib/review/types';
import { AutoTextarea } from './auto-textarea';

interface BaseProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChapterSelect({
  chapters,
  value,
  onChange,
  id,
}: {
  chapters: RChapter[];
  value: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-11 w-full text-base">
        <SelectValue placeholder="Chọn chương" />
      </SelectTrigger>
      <SelectContent>
        {chapters.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------------------------------------------------------------------------------------

export function MoveToChapterDialog({
  open,
  onOpenChange,
  chapters,
  count,
  excludeChapterId,
  onConfirm,
}: BaseProps & {
  chapters: RChapter[];
  count: number;
  excludeChapterId?: string;
  onConfirm: (chapterId: string) => void;
}) {
  const options = chapters.filter((c) => c.id !== excludeChapterId);
  const [target, setTarget] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chuyển {count} câu sang chương khác</DialogTitle>
          <DialogDescription>Các câu sẽ được thêm vào cuối chương đích.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="move-target">Chương đích</Label>
          <ChapterSelect id="move-target" chapters={options} value={target} onChange={setTarget} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            disabled={!target}
            onClick={() => {
              onConfirm(target);
              onOpenChange(false);
            }}
          >
            Chuyển
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------

export function MoveRangeDialog({
  open,
  onOpenChange,
  chapters,
  currentChapterId,
  onConfirm,
}: BaseProps & {
  chapters: RChapter[];
  currentChapterId: string;
  onConfirm: (from: number, to: number, targetChapterId: string) => void;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [target, setTarget] = useState('');
  const f = Number(from);
  const t = Number(to);
  const valid = Number.isInteger(f) && Number.isInteger(t) && f > 0 && t >= f && target !== '';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chuyển nhiều câu theo số câu</DialogTitle>
          <DialogDescription>
            Chuyển các câu có số gốc trong khoảng này (của chương đang xem) sang chương khác.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="range-from">Từ Câu</Label>
            <Input id="range-from" inputMode="numeric" className="h-11 text-base" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ''))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="range-to">Đến Câu</Label>
            <Input id="range-to" inputMode="numeric" className="h-11 text-base" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ''))} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="range-target">Sang chương</Label>
          <ChapterSelect
            id="range-target"
            chapters={chapters.filter((c) => c.id !== currentChapterId)}
            value={target}
            onChange={setTarget}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              onConfirm(f, t, target);
              onOpenChange(false);
            }}
          >
            Chuyển
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------

export function SplitQuestionDialog({
  open,
  onOpenChange,
  question,
  onConfirm,
}: BaseProps & {
  question: RQuestion;
  onConfirm: (atIndex: number, newStem: string) => void;
}) {
  // default: the first repeated letter, else the middle of the options
  const firstDuplicate = question.options.findIndex(
    (o, i) => question.options.findIndex((x) => x.key === o.key) !== i,
  );
  const [at, setAt] = useState(String(firstDuplicate > 0 ? firstDuplicate : Math.max(1, Math.floor(question.options.length / 2))));
  const [stem, setStem] = useState('');
  const index = Number(at);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Tách thành 2 câu</DialogTitle>
          <DialogDescription>
            Dùng khi hai câu hỏi bị dính vào nhau. Chọn phương án mà <b>câu thứ hai</b> bắt đầu từ đó.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup value={at} onValueChange={setAt} className="gap-1.5">
          {question.options.map((o, i) =>
            i === 0 ? null : (
              <label
                key={i}
                className="flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 text-sm has-[[data-state=checked]]:border-blue-500 has-[[data-state=checked]]:bg-blue-50"
              >
                <RadioGroupItem value={String(i)} className="mt-0.5" />
                <span>
                  <span className="font-medium">Câu 2 bắt đầu từ phương án {i + 1}</span>{' '}
                  <span className="text-slate-600">({o.key}. {o.text.slice(0, 70)})</span>
                </span>
              </label>
            ),
          )}
        </RadioGroup>
        <div className="space-y-1.5">
          <Label htmlFor="split-stem">Nội dung câu hỏi thứ hai</Label>
          <AutoTextarea id="split-stem" value={stem} onChange={(e) => setStem(e.target.value)} placeholder="Gõ hoặc dán nội dung câu hỏi thứ hai…" />
          <p className="text-xs text-slate-500">
            Có thể để trống rồi sửa sau. Nếu nội dung câu 2 đang nằm trong phương án trước, hãy copy sang đây và xoá khỏi phương án.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            onClick={() => {
              onConfirm(index, stem.trim());
              onOpenChange(false);
            }}
          >
            Tách câu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------

export function TextPromptDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  initial,
  confirmLabel,
  onConfirm,
}: BaseProps & {
  title: string;
  description?: string;
  label: string;
  initial: string;
  confirmLabel: string;
  onConfirm: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) {
              onConfirm(value.trim());
              onOpenChange(false);
            }
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="prompt-input">{label}</Label>
            <Input id="prompt-input" className="h-11 text-base" value={value} maxLength={300} autoFocus onChange={(e) => setValue(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" disabled={!value.trim()}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------

export function SplitChapterDialog({
  open,
  onOpenChange,
  questions,
  onConfirm,
}: BaseProps & {
  questions: RQuestion[];
  onConfirm: (questionId: string, title: string) => void;
}) {
  const [qid, setQid] = useState('');
  const [title, setTitle] = useState('Chương mới');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tách chương tại câu…</DialogTitle>
          <DialogDescription>Từ câu được chọn trở đi sẽ chuyển sang một chương mới.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="split-chapter-q">Chương mới bắt đầu từ</Label>
          <Select value={qid} onValueChange={setQid}>
            <SelectTrigger id="split-chapter-q" className="h-11 w-full text-base">
              <SelectValue placeholder="Chọn câu" />
            </SelectTrigger>
            <SelectContent>
              {questions.slice(1).map((q) => (
                <SelectItem key={q.id} value={q.id}>
                  Câu {q.originalNumber ?? '?'} — {q.stem.slice(0, 40)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="split-chapter-title">Tên chương mới</Label>
          <Input id="split-chapter-title" className="h-11 text-base" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            disabled={!qid || !title.trim()}
            onClick={() => {
              onConfirm(qid, title.trim());
              onOpenChange(false);
            }}
          >
            Tách chương
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------

export function DeleteChapterDialog({
  open,
  onOpenChange,
  chapter,
  questionCount,
  otherChapters,
  onConfirm,
}: BaseProps & {
  chapter: RChapter;
  questionCount: number;
  otherChapters: RChapter[];
  onConfirm: (moveTo: string | null) => void;
}) {
  const [mode, setMode] = useState<'delete' | 'move'>(questionCount === 0 || otherChapters.length === 0 ? 'delete' : 'move');
  const [target, setTarget] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xoá chương &quot;{chapter.title}&quot;?</DialogTitle>
          <DialogDescription>
            {questionCount > 0 ? `Chương có ${questionCount} câu. Bạn muốn làm gì với các câu này?` : 'Chương này chưa có câu nào.'}
          </DialogDescription>
        </DialogHeader>
        {questionCount > 0 ? (
          <RadioGroup value={mode} onValueChange={(v) => setMode(v as 'delete' | 'move')} className="gap-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-blue-500 has-[[data-state=checked]]:bg-blue-50">
              <RadioGroupItem value="move" disabled={otherChapters.length === 0} className="mt-0.5" />
              <span className="flex-1 space-y-2">
                <span className="block font-medium">Chuyển các câu sang chương khác</span>
                {mode === 'move' ? <ChapterSelect chapters={otherChapters} value={target} onChange={setTarget} /> : null}
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-red-400 has-[[data-state=checked]]:bg-red-50">
              <RadioGroupItem value="delete" className="mt-0.5" />
              <span className="block font-medium text-red-700">Xoá luôn {questionCount} câu</span>
            </label>
          </RadioGroup>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant="destructive"
            disabled={questionCount > 0 && mode === 'move' && !target}
            onClick={() => {
              onConfirm(questionCount > 0 && mode === 'move' ? target : null);
              onOpenChange(false);
            }}
          >
            Xoá chương
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
}: BaseProps & {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Huỷ</AlertDialogCancel>
          <AlertDialogAction
            className={destructive ? 'bg-red-600 text-white hover:bg-red-700' : undefined}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---------------------------------------------------------------------------------------

export function FinalizeDialog({
  open,
  onOpenChange,
  errorCount,
  unverifiedChapters,
  busy,
  onGoToFirstError,
  onFinish,
}: BaseProps & {
  errorCount: number;
  unverifiedChapters: number;
  busy: boolean;
  onGoToFirstError: () => void;
  onFinish: (excludeErrored: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{errorCount > 0 ? 'Còn câu chưa xử lý xong' : 'Hoàn tất kiểm tra?'}</DialogTitle>
          <DialogDescription>
            {errorCount > 0
              ? `Có ${errorCount} câu còn lỗi (thiếu đáp án, trùng phương án…). Bạn nên sửa trước khi học.`
              : 'Bộ đề sẽ sẵn sàng để luyện tập và thi thử. Bạn vẫn có thể quay lại sửa bất cứ lúc nào.'}
          </DialogDescription>
        </DialogHeader>
        {errorCount > 0 ? (
          <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>Các câu bị bỏ qua sẽ không xuất hiện khi học. Bạn có thể dùng lại chúng sau.</span>
          </div>
        ) : null}
        {unverifiedChapters > 0 ? (
          <p className="text-sm text-amber-700">
            Bạn chưa đánh dấu &quot;đã kiểm tra&quot; cho {unverifiedChapters} chương. Vẫn có thể tiếp tục.
          </p>
        ) : null}
        <DialogFooter className="gap-2 sm:flex-col sm:space-x-0">
          {errorCount > 0 ? (
            <>
              <Button className="h-11" onClick={() => { onOpenChange(false); onGoToFirstError(); }} disabled={busy}>
                Đi tới câu lỗi đầu tiên
              </Button>
              <Button variant="outline" className="h-11" onClick={() => onFinish(true)} disabled={busy}>
                Bỏ qua {errorCount} câu lỗi và hoàn tất
              </Button>
            </>
          ) : (
            <Button className="h-11" onClick={() => onFinish(false)} disabled={busy} data-testid="confirm-finalize">
              Hoàn tất
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Quay lại
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
