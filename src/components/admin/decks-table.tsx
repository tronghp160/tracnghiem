'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, Download, Eye, Globe, Lock, Trash2 } from 'lucide-react';
import { adminCloneDeck, adminDeleteDeck, adminUpdateDeck } from '@/actions/admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/review/review-dialogs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface DeckRowData {
  id: string;
  title: string;
  subject: string | null;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  questionCount: number;
  attemptCount: number;
  openReportCount: number;
  status: 'draft' | 'ready';
  visibility: 'private' | 'public';
  createdAt: string;
}

export function DecksTable({ rows }: { rows: DeckRowData[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<DeckRowData | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function remove(deck: DeckRowData) {
    const res = await adminDeleteDeck(deck.id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Đã xoá bộ đề');
    router.refresh();
  }

  async function toggleVisibility(deck: DeckRowData) {
    setBusyId(deck.id);
    const next = deck.visibility === 'public' ? 'private' : 'public';
    const res = await adminUpdateDeck(deck.id, { visibility: next });
    setBusyId(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success(next === 'public' ? 'Đã chuyển sang Công khai' : 'Đã chuyển sang Riêng tư');
    router.refresh();
  }

  async function clone(deck: DeckRowData) {
    setBusyId(deck.id);
    const res = await adminCloneDeck(deck.id);
    setBusyId(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã nhân bản bộ đề vào tài khoản Admin');
    router.push(`/admin/decks/${res.data.deckId}`);
  }

  return (
    <>
      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tên bộ đề</TableHead>
              <TableHead>Chủ sở hữu</TableHead>
              <TableHead className="text-right">Số câu</TableHead>
              <TableHead className="text-right">Lượt làm</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Hiển thị</TableHead>
              <TableHead>Ngày tạo</TableHead>
              <TableHead className="w-36" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((d) => (
              <TableRow key={d.id} data-testid={`deck-row-${d.title}`}>
                <TableCell className="max-w-[16rem] whitespace-normal">
                  <Link href={`/admin/decks/${d.id}`} className="font-semibold text-slate-900 hover:text-blue-700 hover:underline">
                    {d.title}
                  </Link>
                  {d.subject ? <span className="block text-xs text-slate-500">{d.subject}</span> : null}
                  {d.openReportCount > 0 ? (
                    <Badge className="mt-1 bg-amber-100 text-amber-800">{d.openReportCount} báo lỗi</Badge>
                  ) : null}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <Link href={`/admin/users/${d.ownerId}`} className="font-medium hover:text-blue-700 hover:underline">
                    {d.ownerName}
                  </Link>
                  <span className="block text-xs text-slate-600">{d.ownerEmail}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{d.questionCount}</TableCell>
                <TableCell className="text-right tabular-nums">{d.attemptCount}</TableCell>
                <TableCell>
                  {d.status === 'ready' ? (
                    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Sẵn sàng</Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Nháp</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void toggleVisibility(d)}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium hover:bg-slate-100"
                    title="Bấm để đổi Công khai / Riêng tư"
                  >
                    {d.visibility === 'public' ? (
                      <>
                        <Globe className="size-3 text-blue-600" aria-hidden /> Công khai
                      </>
                    ) : (
                      <>
                        <Lock className="size-3 text-slate-500" aria-hidden /> Riêng tư
                      </>
                    )}
                  </button>
                </TableCell>
                <TableCell className="whitespace-nowrap text-slate-600">
                  {new Date(d.createdAt).toLocaleDateString('vi-VN')}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-0.5">
                    <Button asChild variant="ghost" size="icon" className="size-9" aria-label={`Xem ${d.title}`}>
                      <Link href={`/admin/decks/${d.id}`}>
                        <Eye aria-hidden />
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      title="Nhân bản bộ đề"
                      disabled={busyId === d.id}
                      onClick={() => void clone(d)}
                    >
                      <Copy aria-hidden />
                    </Button>
                    <Button asChild variant="ghost" size="icon" className="size-9" title="Tải xuống file Word (.docx)">
                      <a href={`/api/admin/decks/${d.id}/export`}>
                        <Download aria-hidden />
                      </a>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 text-red-600"
                      aria-label={`Xoá ${d.title}`}
                      onClick={() => setTarget(d)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-slate-600">
                  Không có bộ đề nào.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
      {target ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setTarget(null)}
          title={`Xoá bộ đề "${target.title}"?`}
          description={`Bộ đề của ${target.ownerEmail} cùng toàn bộ câu hỏi và lịch sử làm bài sẽ bị xoá vĩnh viễn.`}
          confirmLabel="Xoá bộ đề"
          destructive
          onConfirm={() => void remove(target)}
        />
      ) : null}
    </>
  );
}
