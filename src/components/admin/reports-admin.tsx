'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { adminFixAnswer, adminResolveReport } from '@/actions/admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

export interface AdminReportRow {
  id: string;
  reasonLabel: string;
  note: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  reporterEmail: string;
  deckId: string;
  deckTitle: string;
  questionId: string;
  originalNumber: number | null;
  stem: string;
  options: { key: string; text: string }[];
  correctKeys: string[];
}

const STATUS = {
  open: { label: 'Đang chờ', className: 'bg-amber-100 text-amber-800 hover:bg-amber-100' },
  resolved: { label: 'Đã xử lý', className: 'bg-green-100 text-green-800 hover:bg-green-100' },
  dismissed: { label: 'Đã bỏ qua', className: 'bg-slate-200 text-slate-700 hover:bg-slate-200' },
} as const;

export function ReportsAdmin({ rows }: { rows: AdminReportRow[] }) {
  const router = useRouter();
  const [fixing, setFixing] = useState<AdminReportRow | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  async function act(r: AdminReportRow, status: 'resolved' | 'dismissed') {
    setBusy(true);
    const res = await adminResolveReport(r.id, status);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(status === 'resolved' ? 'Đã đánh dấu xử lý' : 'Đã bỏ qua báo lỗi');
    router.refresh();
  }

  async function saveFix() {
    if (!fixing || !value) return;
    setBusy(true);
    const res = await adminFixAnswer(fixing.questionId, [value]);
    if (res.ok) await adminResolveReport(fixing.id, 'resolved');
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã sửa đáp án và đánh dấu đã xử lý');
    setFixing(null);
    router.refresh();
  }

  return (
    <>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-white p-8 text-center text-slate-500">Không có báo lỗi nào.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="space-y-2 rounded-2xl border bg-white p-4" data-testid="report-item">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={STATUS[r.status].className}>{STATUS[r.status].label}</Badge>
                <span className="font-semibold">{r.reasonLabel}</span>
                <span className="text-sm text-slate-500">
                  · Câu {r.originalNumber ?? '?'} · {r.deckTitle} · bởi {r.reporterEmail}
                </span>
              </div>
              <p className="text-sm">{r.stem}</p>
              <ul className="space-y-0.5 pl-3 text-sm">
                {r.options.map((o) => (
                  <li key={o.key} className={cn(r.correctKeys.includes(o.key) && 'font-semibold text-green-700')}>
                    {o.key}. {o.text}
                    {r.correctKeys.includes(o.key) ? ' ✓' : ''}
                  </li>
                ))}
              </ul>
              {r.note ? <p className="rounded-lg bg-slate-50 p-2 text-sm">&ldquo;{r.note}&rdquo;</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="h-9">
                  <Link href={`/admin/decks/${r.deckId}`}>Xem bộ đề</Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9"
                  onClick={() => {
                    setValue(r.correctKeys[0] ?? '');
                    setFixing(r);
                  }}
                >
                  Sửa đáp án
                </Button>
                {r.status === 'open' ? (
                  <>
                    <Button size="sm" className="h-9" disabled={busy} onClick={() => act(r, 'resolved')}>
                      Đã xử lý
                    </Button>
                    <Button size="sm" variant="ghost" className="h-9" disabled={busy} onClick={() => act(r, 'dismissed')}>
                      Bỏ qua
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {fixing ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setFixing(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Sửa đáp án đúng</DialogTitle>
              <DialogDescription className="whitespace-pre-line">{fixing.stem}</DialogDescription>
            </DialogHeader>
            <RadioGroup value={value} onValueChange={setValue} className="gap-2">
              {fixing.options.map((o) => (
                <label key={o.key} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[[data-state=checked]]:border-green-600 has-[[data-state=checked]]:bg-green-50">
                  <RadioGroupItem value={o.key} className="mt-0.5" />
                  <span className="text-sm">
                    <b>{o.key}.</b> {o.text}
                  </span>
                </label>
              ))}
            </RadioGroup>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFixing(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button onClick={saveFix} disabled={busy || !value}>
                Lưu &amp; đánh dấu đã xử lý
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
