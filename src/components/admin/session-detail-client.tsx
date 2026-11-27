'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, Clock, Flag, Trash2 } from 'lucide-react';
import {
  adminDeleteStudySession,
  adminExtendSessionTime,
  adminForceSubmitSession,
} from '@/actions/admin';
import { ConfirmDialog } from '@/components/review/review-dialogs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface SessionDetailProps {
  session: {
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
    deckId: string;
    deckTitle: string;
    mode: string;
    title: string | null;
    state: string;
    startedAt: string;
    finishedAt: string | null;
    timeLimitSec: number | null;
    correctCount: number;
    totalCount: number;
    scoreOn10: number | null;
    currentPage: number;
    attemptNumber: number | null;
  };
  items: {
    slot: number;
    questionId: string;
    originalNumber: number;
    stem: string;
    options: { key: string; text: string }[];
    correctKeys: string[];
    chosenKey: string | null;
    isCorrect: boolean | null;
    checked: boolean;
    flagged: boolean;
    answeredAt: string | null;
  }[];
}

const MODE_LABEL: Record<string, string> = {
  practice: 'Luyện tập',
  exam: 'Thi thử',
  wrong_review: 'Ôn câu sai',
  starred: 'Câu đặt cờ',
};

export function SessionDetailClient({ session: s, items }: SessionDetailProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<'all' | 'wrong' | 'unanswered' | 'flagged'>('all');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const inProg = s.state === 'in_progress' && !s.finishedAt;
  const answeredCount = items.filter((i) => i.chosenKey !== null).length;
  const wrongCount = items.filter((i) => i.chosenKey !== null && i.isCorrect === false).length;
  const flaggedCount = items.filter((i) => i.flagged).length;

  const filtered = items.filter((i) => {
    if (filter === 'wrong') return i.chosenKey !== null && i.isCorrect === false;
    if (filter === 'unanswered') return i.chosenKey === null;
    if (filter === 'flagged') return i.flagged;
    return true;
  });

  async function forceSubmit() {
    setBusy(true);
    const res = await adminForceSubmitSession(s.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đã thu bài và chấm điểm: ${res.data.scoreOn10.toFixed(2)}/10`);
    router.refresh();
  }

  async function extendTime(mins: number) {
    setBusy(true);
    const res = await adminExtendSessionTime(s.id, mins);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đã cộng thêm ${mins} phút làm bài`);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const res = await adminDeleteStudySession(s.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã xoá lượt làm bài');
    router.push('/admin/sessions');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 rounded-2xl border bg-white p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold sm:text-2xl">{s.title || MODE_LABEL[s.mode] || 'Chi tiết lượt làm bài'}</h1>
            {inProg ? (
              <Badge className="bg-amber-100 text-amber-800">Đang làm bài (Trang {s.currentPage + 1})</Badge>
            ) : s.state === 'abandoned' ? (
              <Badge variant="secondary">Đã bỏ dở</Badge>
            ) : (
              <Badge className="bg-emerald-100 text-emerald-800">Đã nộp bài</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600">
            Người làm:{' '}
            <Link href={`/admin/users/${s.userId}`} className="font-medium text-blue-700 hover:underline">
              {s.userName} ({s.userEmail})
            </Link>{' '}
            · Bộ đề:{' '}
            <Link href={`/admin/decks/${s.deckId}`} className="font-medium text-blue-700 hover:underline">
              {s.deckTitle}
            </Link>
          </p>
          <p className="text-xs text-slate-500">
            Bắt đầu: {new Date(s.startedAt).toLocaleString('vi-VN')}
            {s.finishedAt ? ` · Nộp lúc: ${new Date(s.finishedAt).toLocaleString('vi-VN')}` : ''}
            {s.timeLimitSec ? ` · Thời gian giới hạn: ${Math.round(s.timeLimitSec / 60)} phút` : ' · Không giới hạn giờ'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {inProg ? (
            <>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void extendTime(10)}>
                <Clock className="size-4" aria-hidden /> +10 phút
              </Button>
              <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800" disabled={busy} onClick={forceSubmit}>
                <CheckCircle2 className="size-4" aria-hidden /> Thu bài &amp; Chấm ngay
              </Button>
            </>
          ) : null}
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-4" aria-hidden /> Xoá lượt thi
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Điểm số (thang 10)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {s.scoreOn10 !== null ? `${s.scoreOn10.toFixed(2)}/10` : 'Chưa chấm'}
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Đã chọn phương án</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {answeredCount}/{s.totalCount}
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Đúng / Sai hiện tại</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            <span className="text-emerald-700">{items.filter((i) => i.isCorrect === true).length}</span> /{' '}
            <span className="text-red-600">{wrongCount}</span>
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Câu đặt cờ theo dõi</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{flaggedCount} ⚑</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: 'all', label: `Tất cả (${items.length})` },
            { key: 'wrong', label: `Làm sai (${wrongCount})` },
            { key: 'unanswered', label: `Chưa chọn (${items.length - answeredCount})` },
            { key: 'flagged', label: `Đặt cờ (${flaggedCount})` },
          ] as const
        ).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium',
              filter === f.key ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white text-slate-700',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <ol className="space-y-3">
        {filtered.map((item) => (
          <li key={item.questionId} className="space-y-2 rounded-2xl border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-900 px-2 py-0.5 font-semibold text-white">
                  Vị trí #{item.slot} (Câu gốc {item.originalNumber})
                </span>
                {item.chosenKey === null ? (
                  <Badge variant="secondary">Chưa trả lời</Badge>
                ) : item.isCorrect ? (
                  <Badge className="bg-emerald-100 text-emerald-800">Đúng ({item.chosenKey})</Badge>
                ) : (
                  <Badge className="bg-red-100 text-red-700">
                    Sai (Chọn {item.chosenKey} · Đúng {item.correctKeys.join(',')})
                  </Badge>
                )}
                {item.flagged ? (
                  <Badge className="bg-amber-100 text-amber-800">
                    <Flag className="mr-1 size-3" aria-hidden /> Đặt cờ
                  </Badge>
                ) : null}
              </div>
              {item.answeredAt && item.chosenKey !== null ? (
                <span className="text-slate-500">
                  Chọn lúc: {new Date(item.answeredAt).toLocaleString('vi-VN')}
                </span>
              ) : null}
            </div>
            <p className="text-sm font-medium text-slate-900">{item.stem}</p>
            <ul className="space-y-1 pl-2 text-sm">
              {item.options.map((o) => {
                const isRight = item.correctKeys.includes(o.key);
                const isPicked = item.chosenKey === o.key;
                return (
                  <li
                    key={o.key}
                    className={cn(
                      'rounded-lg px-2.5 py-1',
                      isRight && 'bg-emerald-50 font-semibold text-emerald-900',
                      isPicked && !isRight && 'bg-red-50 font-semibold text-red-800',
                    )}
                  >
                    {o.key}. {o.text}
                    {isRight ? ' ✓ (Đáp án đúng)' : ''}
                    {isPicked && !isRight ? ' ✗ (Sinh viên chọn)' : ''}
                    {isPicked && isRight ? ' — Sinh viên chọn đúng' : ''}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      {confirmDelete ? (
        <ConfirmDialog
          open
          onOpenChange={setConfirmDelete}
          title="Xoá vĩnh viễn lượt làm bài này?"
          description="Toàn bộ câu trả lời trong lượt này sẽ bị xoá khỏi lịch sử của sinh viên."
          confirmLabel="Xoá lượt làm bài"
          destructive
          onConfirm={() => void remove()}
        />
      ) : null}
    </div>
  );
}
