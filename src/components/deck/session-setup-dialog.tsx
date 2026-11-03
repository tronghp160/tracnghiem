'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { startSession } from '@/actions/study';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { defaultExamMinutes } from '@/lib/study/grading';
import type { SessionMode } from '@/lib/validation/study';
import { cn } from '@/lib/utils';

export interface SetupChapter {
  id: string;
  title: string;
  total: number;
}

const TITLES: Record<SessionMode, { title: string; description: string; button: string }> = {
  practice: {
    title: 'Luyện tập',
    description: 'Chọn đáp án là biết đúng sai ngay. Phù hợp để học theo từng chương.',
    button: 'Bắt đầu luyện tập',
  },
  exam: {
    title: 'Thi thử',
    description: 'Làm hết rồi mới chấm điểm, có thể đổi đáp án trước khi nộp.',
    button: 'Bắt đầu thi',
  },
  wrong_review: {
    title: 'Ôn câu sai',
    description: 'Chỉ gồm các câu lần làm gần nhất của bạn bị sai. Làm đúng một lần là câu đó rời khỏi danh sách.',
    button: 'Bắt đầu ôn',
  },
  starred: {
    title: 'Câu đánh dấu ★',
    description: 'Các câu bạn đã đánh dấu sao để xem lại.',
    button: 'Bắt đầu',
  },
};

const COUNTS: (number | 'all')[] = ['all', 10, 20, 30, 50];

interface Saved {
  count: number | 'all';
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  timed: boolean;
}

function loadSaved(mode: SessionMode): Saved {
  const fallback: Saved = { count: mode === 'exam' ? 30 : 'all', shuffleQuestions: mode === 'exam', shuffleOptions: false, timed: true };
  try {
    const raw = window.localStorage.getItem(`onnhanh:setup:v1:${mode}`);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as Partial<Saved>;
    return {
      count: p.count === 'all' || (typeof p.count === 'number' && p.count > 0) ? p.count : fallback.count,
      shuffleQuestions: typeof p.shuffleQuestions === 'boolean' ? p.shuffleQuestions : fallback.shuffleQuestions,
      shuffleOptions: typeof p.shuffleOptions === 'boolean' ? p.shuffleOptions : fallback.shuffleOptions,
      timed: typeof p.timed === 'boolean' ? p.timed : fallback.timed,
    };
  } catch {
    return fallback;
  }
}

export function SessionSetupDialog({
  deckId,
  mode,
  chapters,
  initialChapterIds,
  poolSize,
  onClose,
}: {
  deckId: string;
  mode: SessionMode;
  chapters: SetupChapter[];
  initialChapterIds: string[];
  /** questions available for wrong_review / starred (they ignore the chapter totals) */
  poolSize?: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [saved] = useState(() => loadSaved(mode));
  const [selected, setSelected] = useState<string[]>(initialChapterIds.length > 0 ? initialChapterIds : chapters.map((c) => c.id));
  const [count, setCount] = useState<number | 'all'>(saved.count);
  const [custom, setCustom] = useState('');
  const [shuffleQuestions, setShuffleQuestions] = useState(saved.shuffleQuestions);
  const [shuffleOptions, setShuffleOptions] = useState(saved.shuffleOptions);
  const [timed, setTimed] = useState(saved.timed);
  const [minutes, setMinutes] = useState('');
  const [busy, setBusy] = useState(false);

  const usesChapters = mode === 'practice' || mode === 'exam';
  const available = usesChapters
    ? chapters.filter((c) => selected.includes(c.id)).reduce((n, c) => n + c.total, 0)
    : (poolSize ?? 0);
  const effectiveCount = count === 'all' ? available : Math.min(count, available);
  const autoMinutes = defaultExamMinutes(effectiveCount);
  const allSelected = selected.length === chapters.length;

  async function start() {
    const customN = custom.trim() === '' ? null : Number(custom);
    const chosenCount = customN !== null && Number.isInteger(customN) && customN > 0 ? customN : count;
    const minutesN = minutes.trim() === '' ? autoMinutes : Number(minutes);
    setBusy(true);
    try {
      window.localStorage.setItem(
        `onnhanh:setup:v1:${mode}`,
        JSON.stringify({ count: chosenCount, shuffleQuestions, shuffleOptions, timed } satisfies Saved),
      );
    } catch {
      // private mode etc.: defaults are just a convenience
    }
    const res = await startSession(deckId, {
      mode,
      chapterIds: usesChapters && !allSelected ? selected : [],
      count: chosenCount === 'all' ? null : chosenCount,
      shuffleQuestions,
      shuffleOptions,
      timeLimitMinutes: mode === 'exam' && timed ? Math.max(1, Math.round(minutesN)) : null,
    });
    if (!res.ok) {
      toast.error(res.error);
      setBusy(false);
      return;
    }
    router.push(`/decks/${deckId}/attempts/${res.data.sessionId}?page=0`);
  }

  const info = TITLES[mode];
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="lms max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="setup-dialog">
        <DialogHeader>
          <DialogTitle>{info.title}</DialogTitle>
          <DialogDescription>{info.description}</DialogDescription>
        </DialogHeader>

        {usesChapters ? (
          <fieldset className="space-y-2">
            <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium">
              Chọn chương
              <button
                type="button"
                className="text-blue-600 underline"
                onClick={() => setSelected(allSelected ? [] : chapters.map((c) => c.id))}
              >
                {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
              </button>
            </legend>
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2">
              {chapters.map((c) => (
                <li key={c.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded px-2 text-sm hover:bg-slate-50">
                    <Checkbox
                      checked={selected.includes(c.id)}
                      onCheckedChange={(v) =>
                        setSelected((s) => (v === true ? [...s, c.id] : s.filter((x) => x !== c.id)))
                      }
                      className="size-5"
                    />
                    <span className="min-w-0 flex-1">{c.title}</span>
                    <span className="shrink-0 text-xs text-slate-600">{c.total} câu</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : null}

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">
            Số câu <span className="font-normal text-slate-600">(có {available} câu)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {COUNTS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={count === c && custom === ''}
                onClick={() => {
                  setCount(c);
                  setCustom('');
                }}
                className={cn(
                  'h-10 rounded-full border px-4 text-sm font-medium',
                  count === c && custom === '' ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white',
                )}
              >
                {c === 'all' ? 'Tất cả' : c}
              </button>
            ))}
            <Input
              inputMode="numeric"
              placeholder="Tuỳ nhập"
              aria-label="Số câu tuỳ chọn"
              className="h-10 w-28"
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </div>
        </fieldset>

        <div className="space-y-2">
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
            <Checkbox checked={shuffleQuestions} onCheckedChange={(v) => setShuffleQuestions(v === true)} className="size-5" />
            Trộn thứ tự câu hỏi
          </label>
          <label className="flex min-h-10 cursor-pointer items-start gap-3 text-sm">
            <Checkbox checked={shuffleOptions} onCheckedChange={(v) => setShuffleOptions(v === true)} className="mt-0.5 size-5" />
            <span>
              Trộn phương án
              <span className="block text-xs text-slate-600">
                Nhãn A/B/C/D hiển thị theo vị trí mới. Câu có &quot;Cả A và B…&quot; không bao giờ bị trộn.
              </span>
            </span>
          </label>
          {mode === 'exam' ? (
            <div className="space-y-2">
              <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                <Checkbox checked={timed} onCheckedChange={(v) => setTimed(v === true)} className="size-5" />
                Giới hạn thời gian
              </label>
              {timed ? (
                <div className="flex items-center gap-2 pl-8 text-sm">
                  <Label htmlFor="exam-minutes" className="shrink-0">
                    Số phút
                  </Label>
                  <Input
                    id="exam-minutes"
                    inputMode="numeric"
                    className="h-10 w-24"
                    placeholder={String(autoMinutes)}
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  />
                  <span className="text-slate-600">(mặc định 1 phút / câu)</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={start} disabled={busy || available === 0} data-testid="start-session" className="h-11">
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {info.button}
            {effectiveCount > 0 ? ` (${effectiveCount} câu)` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
