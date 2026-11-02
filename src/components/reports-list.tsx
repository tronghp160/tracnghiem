'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { resolveReport } from '@/actions/report';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface ReportRow {
  id: string;
  reasonLabel: string;
  note: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  deckId: string;
  deckTitle: string;
  originalNumber: number | null;
  chapterTitle: string;
  stem: string;
  createdAt: string;
}

const STATUS: Record<ReportRow['status'], { label: string; className: string }> = {
  open: { label: 'Đang chờ', className: 'bg-amber-100 text-amber-800 hover:bg-amber-100' },
  resolved: { label: 'Đã xử lý', className: 'bg-green-100 text-green-800 hover:bg-green-100' },
  dismissed: { label: 'Đã bỏ qua', className: 'bg-slate-200 text-slate-700 hover:bg-slate-200' },
};

export function ReportsList({ rows }: { rows: ReportRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function act(id: string, status: 'resolved' | 'dismissed') {
    setBusy(id);
    const res = await resolveReport(id, status);
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(status === 'resolved' ? 'Đã đánh dấu xử lý' : 'Đã bỏ qua báo lỗi');
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed bg-white p-8 text-center text-slate-500">
        Chưa có báo lỗi nào cho các bộ đề của bạn.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.id} className="space-y-2 rounded-2xl border bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={STATUS[r.status].className}>{STATUS[r.status].label}</Badge>
            <span className="font-semibold">{r.reasonLabel}</span>
            <span className="text-sm text-slate-500">
              · Câu {r.originalNumber ?? '?'} · {r.chapterTitle} · {r.deckTitle}
            </span>
          </div>
          <p className="line-clamp-3 text-sm text-slate-700">{r.stem}</p>
          {r.note ? <p className="rounded-lg bg-slate-50 p-2 text-sm">&ldquo;{r.note}&rdquo;</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" className="h-9">
              <Link href={`/decks/${r.deckId}/review`}>Mở màn đối chiếu để sửa</Link>
            </Button>
            {r.status === 'open' ? (
              <>
                <Button size="sm" className="h-9" disabled={busy === r.id} onClick={() => act(r.id, 'resolved')}>
                  Đã xử lý
                </Button>
                <Button size="sm" variant="ghost" className="h-9" disabled={busy === r.id} onClick={() => act(r.id, 'dismissed')}>
                  Bỏ qua
                </Button>
              </>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
