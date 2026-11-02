'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, CloudOff, Flag, Grid3x3, Loader2, Star, Timer, X } from 'lucide-react';
import { finishSession, submitAnswer, toggleStar } from '@/actions/study';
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
import { Progress } from '@/components/ui/progress';
import type { StudySessionView } from '@/lib/services/study-service';
import { AnswerQueue } from '@/lib/study/answer-queue';
import { formatDuration, remainingSeconds } from '@/lib/study/grading';
import { cn } from '@/lib/utils';
import { OptionButton, type OptionState } from './option-button';
import { QuestionNavigator, type NavItem } from './question-navigator';
import { QuickFixDialog } from './quick-fix-dialog';

const LABELS = 'ABCDEFGH';

function useNow(intervalMs: number, enabled: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);
  return now;
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // not supported — ignore
  }
}

export function StudyClient({ view }: { view: StudySessionView }) {
  const router = useRouter();
  const { session, questions } = view;
  const exam = session.mode === 'exam';
  const startedAtMs = Date.parse(session.startedAt);

  const [answers, setAnswers] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(Object.entries(view.answers).map(([id, a]) => [id, a.chosenKey])),
  );
  const [index, setIndex] = useState(() => {
    if (exam) return 0;
    const first = questions.findIndex((q) => (view.answers[q.id]?.chosenKey ?? null) === null);
    return first >= 0 ? first : Math.max(0, questions.length - 1);
  });
  const [starred, setStarred] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, q.starred])),
  );
  const [pending, setPending] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [fixing, setFixing] = useState(false);
  /** answer keys the owner corrected during this session (overrides what the server sent) */
  const [fixedKeys, setFixedKeys] = useState<Record<string, string[]>>({});
  const queueRef = useRef<AnswerQueue | null>(null);
  const autoSubmitted = useRef(false);

  // ---- answer queue (needs localStorage → created after mount) ----
  useEffect(() => {
    const queue = new AnswerQueue({
      storageKey: `onnhanh:answers:${session.id}`,
      storage: (() => {
        try {
          return window.localStorage;
        } catch {
          return null;
        }
      })(),
      send: async (item) => {
        const res = await submitAnswer(session.id, item.questionId, item.chosenKey);
        return res.ok ? { kind: 'ok' } : { kind: 'rejected', message: res.error };
      },
      onRejected: (_item, message) => toast.error(message),
      onChange: setPending,
    });
    queueRef.current = queue;
    const restored = queue.snapshot();
    if (restored.length > 0) {
      queueMicrotask(() => {
        setAnswers((prev) => ({ ...prev, ...Object.fromEntries(restored.map((r) => [r.questionId, r.chosenKey])) }));
        setPending(restored.length);
      });
      void queue.flush();
    }
    const online = () => void queue.flush();
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      queueRef.current = null;
    };
  }, [session.id]);

  // retry every few seconds while something is waiting
  useEffect(() => {
    if (pending === 0) return;
    const id = setInterval(() => void queueRef.current?.flush(), 4000);
    return () => clearInterval(id);
  }, [pending]);

  const q = questions[index];
  const keysOf = (x: { id: string; correctKeys?: string[] }) => fixedKeys[x.id] ?? x.correctKeys;
  const chosen = q ? (answers[q.id] ?? null) : null;
  const answeredCount = useMemo(() => questions.filter((x) => (answers[x.id] ?? null) !== null).length, [questions, answers]);
  const unanswered = questions.length - answeredCount;
  const locked = !exam && chosen !== null;

  // ---- timer (exam with a time limit) ----
  const now = useNow(1000, exam && session.timeLimitSec !== null);
  const remaining = exam ? remainingSeconds(startedAtMs, session.timeLimitSec, now) : null;

  async function finish() {
    if (finishing) return;
    setFinishing(true);
    const flushed = (await queueRef.current?.flushAll()) ?? true;
    if (!flushed) {
      toast.error('Chưa gửi được câu trả lời lên máy chủ. Hãy kiểm tra kết nối mạng rồi thử lại.', { duration: 8000 });
      setFinishing(false);
      return;
    }
    const res = await finishSession(session.id);
    if (!res.ok) {
      toast.error(res.error);
      setFinishing(false);
      return;
    }
    router.replace(`/decks/${session.deckId}/results/${session.id}`);
  }

  const autoFinish = useEffectEvent(() => {
    if (autoSubmitted.current) return;
    autoSubmitted.current = true;
    toast.info('Hết giờ! Bài thi đang được nộp tự động.');
    void finish();
  });
  useEffect(() => {
    if (remaining === 0) autoFinish();
  }, [remaining]);

  // ---- actions ----
  function choose(key: string) {
    {
      if (!q || finishing) return;
      if (exam) {
        const next = answers[q.id] === key ? null : key; // tapping the selected option again clears it
        setAnswers((a) => ({ ...a, [q.id]: next }));
        queueRef.current?.enqueue(q.id, next);
        void queueRef.current?.flush();
        return;
      }
      if (answers[q.id] != null) return; // practice: the first answer counts
      setAnswers((a) => ({ ...a, [q.id]: key }));
      queueRef.current?.enqueue(q.id, key);
      void queueRef.current?.flush();
      vibrate(keysOf(q)?.includes(key) ? 25 : [40, 30, 40]);
    }
  }

  function go(to: number) {
    setIndex(Math.min(questions.length - 1, Math.max(0, to)));
  }

  function onNext() {
    if (index < questions.length - 1) {
      go(index + 1);
      window.scrollTo({ top: 0 });
    } else if (unanswered > 0 || exam) setConfirmSubmit(true);
    else void finish();
  }

  async function star() {
    if (!q) return;
    const next = !starred[q.id];
    setStarred((s) => ({ ...s, [q.id]: next }));
    const res = await toggleStar(q.id, next);
    if (!res.ok) {
      setStarred((s) => ({ ...s, [q.id]: !next }));
      toast.error(res.error);
    }
  }

  // ---- keyboard shortcuts (desktop) ----
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    {
      if (confirmSubmit || navOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (!q) return;
      const k = e.key;
      const digit = /^[1-8]$/.test(k) ? Number(k) - 1 : -1;
      const letter = /^[a-hA-H]$/.test(k) ? LABELS.indexOf(k.toUpperCase()) : -1;
      const optionIndex = digit >= 0 ? digit : letter;
      if (optionIndex >= 0 && optionIndex < q.options.length && !(k.toLowerCase() === 's')) {
        e.preventDefault();
        choose(q.options[optionIndex].key);
      } else if (k === 'Enter' || k === ' ') {
        if (el && (el.tagName === 'BUTTON' || el.tagName === 'A')) return; // let focused buttons handle themselves
        e.preventDefault();
        onNext();
      } else if (k === 'ArrowRight') {
        e.preventDefault();
        go(index + 1);
      } else if (k === 'ArrowLeft') {
        e.preventDefault();
        go(index - 1);
      } else if (k.toLowerCase() === 's') {
        e.preventDefault();
        void star();
      }
    }
  });
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- warn before closing an exam tab ----
  useEffect(() => {
    if (!exam) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [exam]);

  const navItems: NavItem[] = questions.map((x) => {
    const c = answers[x.id] ?? null;
    let status: NavItem['status'] = 'unanswered';
    if (c !== null) status = exam ? 'answered' : keysOf(x)?.includes(c) ? 'correct' : 'wrong';
    return { status, starred: !!starred[x.id] };
  });

  if (!q) {
    return <p className="p-8 text-center text-slate-600">Phiên học này không còn câu hỏi nào.</p>;
  }

  const optionState = (key: string): OptionState => {
    if (exam) return chosen === key ? 'selected' : 'idle';
    if (chosen === null) return 'idle';
    const isCorrect = keysOf(q)?.includes(key) ?? false;
    const chosenCorrect = keysOf(q)?.includes(chosen) ?? false;
    if (chosen === key) return isCorrect ? 'correct' : 'wrong';
    if (isCorrect && !chosenCorrect) return 'missed';
    return 'dimmed';
  };

  const isLast = index === questions.length - 1;
  const primaryLabel = exam
    ? isLast
      ? 'Nộp bài'
      : 'Câu sau'
    : chosen === null
      ? isLast
        ? 'Kết thúc'
        : 'Bỏ qua'
      : isLast
        ? 'Xem kết quả'
        : 'Câu tiếp';

  return (
    <div className="mx-auto w-full max-w-[720px] pb-32" data-testid="study" data-mode={session.mode}>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Thoát"
          data-testid="exit-study"
          onClick={async () => {
            await queueRef.current?.flush();
            router.push(`/decks/${session.deckId}`);
          }}
        >
          <X aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold" data-testid="position">
            Câu {index + 1}/{questions.length}
          </p>
          <p className="truncate text-xs text-slate-500">{view.deckTitle}</p>
        </div>
        {remaining !== null ? (
          <span
            className={cn(
              'flex items-center gap-1 rounded-full px-3 py-1 text-base font-bold tabular-nums',
              remaining <= 60 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-800',
            )}
            role="timer"
            aria-label="Thời gian còn lại"
            data-testid="timer"
          >
            <Timer className="size-4" aria-hidden /> {formatDuration(remaining)}
          </span>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={starred[q.id] ? 'Bỏ đánh dấu sao' : 'Đánh dấu sao'}
          aria-pressed={!!starred[q.id]}
          onClick={star}
          data-testid="star"
        >
          <Star className={cn('size-6', starred[q.id] ? 'fill-amber-400 text-amber-500' : 'text-slate-500')} aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Báo lỗi / sửa đáp án câu này"
          title="Báo lỗi / sửa đáp án câu này"
          onClick={() => setFixing(true)}
          data-testid="report"
        >
          <Flag className="size-5 text-slate-500" aria-hidden />
        </Button>
        <Button variant="outline" size="icon" className="size-11" aria-label="Danh sách câu hỏi" onClick={() => setNavOpen(true)} data-testid="open-navigator">
          <Grid3x3 aria-hidden />
        </Button>
      </div>
      <Progress value={(answeredCount / questions.length) * 100} className="mt-2 h-2" aria-label="Tiến độ làm bài" />
      {pending > 0 ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700" role="status">
          <CloudOff className="size-3.5" aria-hidden /> Đang chờ gửi {pending} câu trả lời lên máy chủ…
        </p>
      ) : null}

      <article className="mt-5 space-y-4">
        <h2 className="whitespace-pre-line text-[18px] font-semibold leading-relaxed sm:text-[20px]" data-testid="stem">
          {q.stem}
        </h2>
        <div className="space-y-2.5" role="group" aria-label="Các phương án">
          {q.options.map((o, i) => (
            <OptionButton
              key={o.key}
              letter={LABELS[i]}
              text={o.text}
              state={optionState(o.key)}
              disabled={locked || finishing}
              onClick={() => choose(o.key)}
              testId={`option-${i}`}
            />
          ))}
        </div>
        {!exam && chosen !== null ? (
          <p className="text-sm text-slate-500" data-testid="feedback">
            {keysOf(q)?.includes(chosen) ? 'Chính xác! ' : 'Chưa đúng. '}
            Câu gốc số {q.originalNumber ?? '?'} · {q.chapterTitle}
          </p>
        ) : null}
      </article>

      <p className="mt-8 hidden text-xs text-slate-400 md:block">
        Phím tắt: 1–{Math.min(q.options.length, 8)} hoặc A–{LABELS[Math.min(q.options.length, 8) - 1]} chọn đáp án · Enter / Space câu tiếp · ← → trước / sau · S đánh dấu sao
      </p>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[720px] items-center gap-2">
          <Button variant="outline" className="h-12 px-4" disabled={index === 0 || finishing} onClick={() => go(index - 1)} aria-label="Câu trước" data-testid="prev">
            <ChevronLeft aria-hidden />
            <span className="hidden sm:inline">Câu trước</span>
          </Button>
          {exam ? (
            <Button variant="outline" className="h-12 px-4" onClick={() => setConfirmSubmit(true)} disabled={finishing} data-testid="submit-exam">
              Nộp bài
            </Button>
          ) : null}
          <Button
            className={cn('h-12 flex-1 text-base', !exam && chosen === null && 'bg-slate-700 hover:bg-slate-800')}
            onClick={exam && isLast ? () => setConfirmSubmit(true) : onNext}
            disabled={finishing}
            data-testid="next"
          >
            {finishing ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {primaryLabel}
            {!isLast && !finishing ? <ChevronRight aria-hidden /> : null}
          </Button>
        </div>
      </div>

      {fixing ? (
        <QuickFixDialog
          questionId={q.id}
          stem={q.stem}
          options={q.options}
          currentKeys={keysOf(q) ?? []}
          onSaved={(keys) => setFixedKeys((f) => ({ ...f, [q.id]: keys }))}
          onClose={() => setFixing(false)}
        />
      ) : null}

      <QuestionNavigator open={navOpen} onOpenChange={setNavOpen} items={navItems} current={index} onSelect={go} />

      <AlertDialog open={confirmSubmit} onOpenChange={setConfirmSubmit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{exam ? 'Nộp bài?' : 'Kết thúc phiên luyện tập?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {unanswered > 0
                ? `Bạn còn ${unanswered} câu chưa trả lời${exam ? ' (tính là sai)' : ''}. `
                : 'Bạn đã trả lời tất cả các câu. '}
              {exam ? 'Sau khi nộp sẽ không sửa được nữa.' : 'Bạn sẽ xem được kết quả ngay.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Làm tiếp</AlertDialogCancel>
            <AlertDialogAction onClick={() => void finish()} data-testid="confirm-submit">
              {exam ? 'Nộp bài' : 'Xem kết quả'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
