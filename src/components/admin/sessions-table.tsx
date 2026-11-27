'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, Eye, Trash2 } from 'lucide-react';
import { adminDeleteStudySession, adminForceSubmitSession } from '@/actions/admin';
import { ConfirmDialog } from '@/components/review/review-dialogs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface AdminSessionRow {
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
  answeredCount: number;
  scoreOn10: number | null;
  currentPage: number;
}

const MODE_LABEL: Record<string, string> = {
  practice: 'Luyện tập',
  exam: 'Thi thử',
  wrong_review: 'Ôn câu sai',
  starred: 'Câu đặt cờ',
};

export function SessionsTable({ rows }: { rows: AdminSessionRow[] }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<AdminSessionRow | null>(null);
  const [busy, setBusy] = useState(false);

  async function forceSubmit(s: AdminSessionRow) {
    setBusy(true);
    const res = await adminForceSubmitSession(s.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đã thu bài — Điểm: ${res.data.scoreOn10.toFixed(2)}/10`);
    router.refresh();
  }

  async function confirmDelete(s: AdminSessionRow) {
    setBusy(true);
    const res = await adminDeleteStudySession(s.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã xoá lượt làm bài');
    setDeleting(null);
    router.refresh();
  }

  return (
    <>
      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Người làm bài</TableHead>
              <TableHead>Bộ đề &amp; Chế độ</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="text-right">Tiến độ / Điểm</TableHead>
              <TableHead>Thời gian</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const inProg = r.state === 'in_progress' && !r.finishedAt;
              return (
                <TableRow key={r.id} data-testid="admin-session-row">
                  <TableCell className="whitespace-normal">
                    <Link
                      href={`/admin/users/${r.userId}`}
                      className="font-medium text-slate-900 hover:text-blue-700 hover:underline"
                    >
                      {r.userName}
                    </Link>
                    <span className="block text-xs text-slate-500">{r.userEmail}</span>
                  </TableCell>
                  <TableCell className="max-w-[16rem] whitespace-normal">
                    <Link href={`/admin/decks/${r.deckId}`} className="font-medium hover:text-blue-700 hover:underline">
                      {r.deckTitle}
                    </Link>
                    <span className="block text-xs text-slate-500">
                      {MODE_LABEL[r.mode] ?? r.mode}
                      {r.title ? ` · ${r.title}` : ''}
                    </span>
                  </TableCell>
                  <TableCell>
                    {inProg ? (
                      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                        Đang làm (Trang {r.currentPage + 1})
                      </Badge>
                    ) : r.state === 'abandoned' ? (
                      <Badge variant="secondary">Đã bỏ dở</Badge>
                    ) : (
                      <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Đã nộp</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {inProg ? (
                      <>
                        <span className="font-medium">
                          {r.answeredCount}/{r.totalCount} đã chọn
                        </span>
                        {r.timeLimitSec ? (
                          <span className="block text-xs text-slate-500">
                            Giới hạn {Math.round(r.timeLimitSec / 60)} phút
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <span className="font-bold text-slate-900">
                          {r.scoreOn10 !== null ? `${r.scoreOn10.toFixed(2)}/10` : '—'}
                        </span>
                        <span className="block text-xs text-slate-500">
                          {r.correctCount}/{r.totalCount} đúng
                        </span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-slate-600">
                    Bắt đầu: {new Date(r.startedAt).toLocaleString('vi-VN')}
                    {r.finishedAt ? (
                      <span className="block text-slate-500">
                        Nộp: {new Date(r.finishedAt).toLocaleString('vi-VN')}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button asChild size="icon" variant="ghost" className="size-9" aria-label="Soi chi tiết bài làm">
                        <Link href={`/admin/sessions/${r.id}`}>
                          <Eye aria-hidden />
                        </Link>
                      </Button>
                      {inProg ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-9 text-emerald-700"
                          aria-label="Thu bài và chấm điểm ngay"
                          title="Thu bài & chấm điểm ngay"
                          disabled={busy}
                          onClick={() => void forceSubmit(r)}
                        >
                          <CheckCircle2 aria-hidden />
                        </Button>
                      ) : null}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-9 text-red-600"
                        aria-label="Xoá lượt làm bài"
                        disabled={busy}
                        onClick={() => setDeleting(r)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-slate-600">
                  Không có lượt làm bài nào khớp bộ lọc.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          title="Xoá lượt làm bài này?"
          description={`Lượt làm bài của ${deleting.userEmail} trong bộ đề "${deleting.deckTitle}" sẽ bị xoá vĩnh viễn.`}
          confirmLabel="Xoá lượt làm bài"
          destructive
          onConfirm={() => void confirmDelete(deleting)}
        />
      ) : null}
    </>
  );
}
