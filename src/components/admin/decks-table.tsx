'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, Trash2 } from 'lucide-react';
import { adminDeleteDeck } from '@/actions/admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/review/review-dialogs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface DeckRowData {
  id: string;
  title: string;
  ownerName: string;
  ownerEmail: string;
  questionCount: number;
  status: 'draft' | 'ready';
  visibility: 'private' | 'public';
  createdAt: string;
}

export function DecksTable({ rows }: { rows: DeckRowData[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<DeckRowData | null>(null);

  async function remove(deck: DeckRowData) {
    const res = await adminDeleteDeck(deck.id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Đã xoá bộ đề');
    router.refresh();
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
              <TableHead>Trạng thái</TableHead>
              <TableHead>Hiển thị</TableHead>
              <TableHead>Ngày tạo</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((d) => (
              <TableRow key={d.id} data-testid={`deck-row-${d.title}`}>
                <TableCell className="max-w-[16rem] whitespace-normal font-medium">{d.title}</TableCell>
                <TableCell className="whitespace-normal">
                  {d.ownerName}
                  <span className="block text-xs text-slate-600">{d.ownerEmail}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{d.questionCount}</TableCell>
                <TableCell>
                  {d.status === 'ready' ? (
                    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Sẵn sàng</Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Nháp</Badge>
                  )}
                </TableCell>
                <TableCell>{d.visibility === 'public' ? 'Công khai' : 'Riêng tư'}</TableCell>
                <TableCell className="whitespace-nowrap text-slate-600">{new Date(d.createdAt).toLocaleDateString('vi-VN')}</TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button asChild variant="ghost" size="icon" className="size-9" aria-label={`Xem ${d.title}`}>
                      <Link href={`/admin/decks/${d.id}`}>
                        <Eye aria-hidden />
                      </Link>
                    </Button>
                    <Button variant="ghost" size="icon" className="size-9 text-red-600" aria-label={`Xoá ${d.title}`} onClick={() => setTarget(d)}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-slate-600">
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
