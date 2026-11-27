'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  adminBulkResolveReports,
  adminFixAnswer,
  adminResolveReport,
  adminUpdateQuestion,
} from '@/actions/admin';
import { Badge } from '@/components/ui/badge';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

export interface AdminReportRow {
  id: string;
  reasonLabel: string;
  note: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  reporterId?: string;
  reporterEmail: string;
  ownerEmail?: string;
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
  const [editStem, setEditStem] = useState('');
  const [editOptions, setEditOptions] = useState<{ key: string; text: string }[]>([]);
  const [fullEdit, setFullEdit] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const openRows = rows.filter((r) => r.status === 'open');

  async function act(r: AdminReportRow, status: 'resolved' | 'dismissed') {
    setBusy(true);
    const res = await adminResolveReport(r.id, status);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(status === 'resolved' ? 'Đã đánh dấu xử lý' : 'Đã bỏ qua báo lỗi');
    router.refresh();
  }

  async function bulkAct(status: 'resolved' | 'dismissed') {
    if (selected.length === 0) return;
    setBusy(true);
    const res = await adminBulkResolveReports(selected, status);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đã cập nhật ${res.data.updated} báo lỗi`);
    setSelected([]);
    router.refresh();
  }

  async function saveFix() {
    if (!fixing || !value) return;
    setBusy(true);
    const res = fullEdit
      ? await adminUpdateQuestion(fixing.deckId, fixing.questionId, {
          stem: editStem,
          options: editOptions,
          correctKeys: [value],
        })
      : await adminFixAnswer(fixing.questionId, [value]);
    if (res.ok) await adminResolveReport(fixing.id, 'resolved');
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã cập nhật câu hỏi/đáp án và đánh dấu đã xử lý');
    setFixing(null);
    router.refresh();
  }

  return (
    <>
      {openRows.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-4 py-2.5 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <Checkbox
              checked={selected.length === openRows.length && openRows.length > 0}
              onCheckedChange={(v) => setSelected(v === true ? openRows.map((r) => r.id) : [])}
            />
            <span>Chọn tất cả báo lỗi đang chờ ({selected.length}/{openRows.length})</span>
          </label>
          {selected.length > 0 ? (
            <div className="flex gap-2">
              <Button size="sm" className="h-8" disabled={busy} onClick={() => void bulkAct('resolved')}>
                Đánh dấu Đã xử lý ({selected.length})
              </Button>
              <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => void bulkAct('dismissed')}>
                Bỏ qua ({selected.length})
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-white p-8 text-center text-slate-600">Không có báo lỗi nào.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="space-y-2 rounded-2xl border bg-white p-4" data-testid="report-item">
              <div className="flex flex-wrap items-center gap-2">
                {r.status === 'open' ? (
                  <Checkbox
                    checked={selected.includes(r.id)}
                    onCheckedChange={(v) =>
                      setSelected((prev) => (v === true ? [...prev, r.id] : prev.filter((id) => id !== r.id)))
                    }
                  />
                ) : null}
                <Badge className={STATUS[r.status].className}>{STATUS[r.status].label}</Badge>
                <span className="font-semibold">{r.reasonLabel}</span>
                <span className="text-sm text-slate-600">
                  · Câu {r.originalNumber ?? '?'} ·{' '}
                  <Link href={`/admin/decks/${r.deckId}`} className="font-medium text-blue-700 hover:underline">
                    {r.deckTitle}
                  </Link>{' '}
                  · báo bởi{' '}
                  {r.reporterId ? (
                    <Link href={`/admin/users/${r.reporterId}`} className="hover:underline">
                      {r.reporterEmail}
                    </Link>
                  ) : (
                    r.reporterEmail
                  )}
                  {r.ownerEmail ? ` · chủ đề: ${r.ownerEmail}` : ''}
                </span>
              </div>
              <p className="text-sm font-medium">{r.stem}</p>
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
                    setEditStem(r.stem);
                    setEditOptions(r.options.map((o) => ({ ...o })));
                    setFullEdit(false);
                    setFixing(r);
                  }}
                >
                  Sửa đáp án
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9"
                  onClick={() => {
                    setValue(r.correctKeys[0] ?? '');
                    setEditStem(r.stem);
                    setEditOptions(r.options.map((o) => ({ ...o })));
                    setFullEdit(true);
                    setFixing(r);
                  }}
                >
                  Sửa cả đề &amp; phương án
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
              <DialogTitle>{fullEdit ? 'Chỉnh sửa câu hỏi & đáp án' : 'Sửa đáp án đúng'}</DialogTitle>
              {!fullEdit ? (
                <DialogDescription className="whitespace-pre-line">{fixing.stem}</DialogDescription>
              ) : null}
            </DialogHeader>

            {fullEdit ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="rep-stem">Nội dung câu hỏi</Label>
                  <Textarea
                    id="rep-stem"
                    rows={3}
                    value={editStem}
                    onChange={(e) => setEditStem(e.target.value)}
                  />
                </div>
                <RadioGroup value={value} onValueChange={setValue} className="gap-2">
                  {editOptions.map((o, idx) => (
                    <div key={o.key} className="flex items-center gap-2 rounded-xl border p-2">
                      <RadioGroupItem value={o.key} />
                      <span className="w-5 font-bold">{o.key}.</span>
                      <Input
                        value={o.text}
                        onChange={(e) =>
                          setEditOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item)),
                          )
                        }
                      />
                    </div>
                  ))}
                </RadioGroup>
              </div>
            ) : (
              <RadioGroup value={value} onValueChange={setValue} className="gap-2">
                {fixing.options.map((o) => (
                  <label
                    key={o.key}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[[data-state=checked]]:border-green-600 has-[[data-state=checked]]:bg-green-50"
                  >
                    <RadioGroupItem value={o.key} className="mt-0.5" />
                    <span className="text-sm">
                      <b>{o.key}.</b> {o.text}
                    </span>
                  </label>
                ))}
              </RadioGroup>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setFixing(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                onClick={saveFix}
                disabled={busy || !value || (fullEdit && (!editStem.trim() || editOptions.some((o) => !o.text.trim())))}
              >
                Lưu &amp; đánh dấu đã xử lý
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
