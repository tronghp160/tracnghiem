'use client';

import { AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { issueTotals, type MarkingHint, type ParseResult } from '@/lib/parser';

export const HINT_OPTIONS: { value: MarkingHint; label: string }[] = [
  { value: 'auto', label: 'Tự động (khuyên dùng)' },
  { value: 'highlight', label: 'Tô nền (highlight) bằng bút dạ quang' },
  { value: 'shading', label: 'Tô nền (shading) của đoạn / ô' },
  { value: 'color', label: 'Màu chữ' },
  { value: 'bold', label: 'In đậm' },
  { value: 'underline', label: 'Gạch chân' },
  { value: 'italic', label: 'In nghiêng' },
  { value: 'symbol', label: 'Ký hiệu * hoặc ✓' },
  { value: 'answerLine', label: 'Dòng "Đáp án: …"' },
];

function numberRange(nums: (number | null)[]): string {
  const n = nums.filter((x): x is number => x !== null);
  if (n.length === 0) return '—';
  return `Câu ${Math.min(...n)}–${Math.max(...n)}`;
}

export function ParseSummaryView({
  result,
  hint,
  onHintChange,
  busy,
}: {
  result: ParseResult;
  hint: MarkingHint;
  onHintChange: (h: MarkingHint) => void;
  busy: boolean;
}) {
  const s = result.summary;
  const totals = issueTotals(result.chapters);
  const answered = result.chapters.reduce(
    (n, c) => n + c.questions.filter((q) => q.correctKeys.length > 0).length,
    0,
  );
  const allGood = totals.questionsWithErrors === 0 && s.totalQuestions > 0;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          {allGood ? (
            <CheckCircle2 className="mt-1 size-7 shrink-0 text-green-600" aria-hidden />
          ) : (
            <AlertTriangle className="mt-1 size-7 shrink-0 text-amber-500" aria-hidden />
          )}
          <div className="space-y-2">
            <h2 className="text-xl font-bold sm:text-2xl" data-testid="summary-headline">
              Đọc được <span className="text-blue-600">{s.totalQuestions} câu</span> trong{' '}
              <span className="text-blue-600">{s.totalChapters} chương</span>
            </h2>
            <p className="text-slate-700" data-testid="summary-marking">
              Đáp án được đánh dấu bằng: <b>{s.markingMethod.label ?? s.markingMethod.feature}</b> —
              nhận diện được{' '}
              <b>
                {answered}/{s.totalQuestions}
              </b>{' '}
              câu
            </p>
            <p className="flex flex-wrap items-center gap-2 text-slate-700" data-testid="summary-issues">
              {totals.questionsWithErrors > 0 ? (
                <Badge className="bg-red-100 text-red-700 hover:bg-red-100">
                  {totals.questionsWithErrors} câu cần bạn kiểm tra
                </Badge>
              ) : (
                <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
                  Không có câu nào lỗi
                </Badge>
              )}
              {totals.questionsWithWarnings > 0 ? (
                <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">
                  {totals.questionsWithWarnings} cảnh báo nhẹ
                </Badge>
              ) : null}
            </p>
          </div>
        </div>
      </div>

      {s.warnings.map((w) => (
        <Alert key={w} className="border-amber-300 bg-amber-50 text-amber-900">
          <AlertTriangle aria-hidden />
          <AlertTitle>Lưu ý</AlertTitle>
          <AlertDescription className="text-amber-900/90">{w}</AlertDescription>
        </Alert>
      ))}

      <div className="rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chương</TableHead>
              <TableHead className="text-right">Số câu</TableHead>
              <TableHead className="hidden sm:table-cell">Khoảng số câu</TableHead>
              <TableHead className="text-right">Cảnh báo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.chapters.map((c) => {
              const errors =
                c.questions.filter((q) => q.issues.some((i) => i.severity === 'error')).length +
                c.issues.filter((i) => i.severity === 'error').length;
              const warns =
                c.questions.filter(
                  (q) =>
                    !q.issues.some((i) => i.severity === 'error') &&
                    q.issues.some((i) => i.severity === 'warning'),
                ).length + c.issues.filter((i) => i.severity === 'warning').length;
              return (
                <TableRow key={c.tempId}>
                  <TableCell className="max-w-[16rem] whitespace-normal font-medium">
                    {c.title}
                    {c.detectedFrom === 'numberRestart' ? (
                      <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-blue-700">
                        <Info className="size-3" aria-hidden /> tự chia
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">{c.questions.length}</TableCell>
                  <TableCell className="hidden text-slate-600 sm:table-cell">
                    {numberRange(c.questions.map((q) => q.originalNumber))}
                  </TableCell>
                  <TableCell className="text-right">
                    {errors > 0 ? (
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-100">{errors} lỗi</Badge>
                    ) : null}{' '}
                    {warns > 0 ? (
                      <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">
                        {warns} nhẹ
                      </Badge>
                    ) : null}
                    {errors === 0 && warns === 0 ? <span className="text-green-600">✓</span> : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {(result.orphans?.length ?? 0) > 0 ? (
        <details className="rounded-xl border bg-white p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            {s.orphanLines} đoạn văn không thuộc câu hỏi nào (bấm để xem)
          </summary>
          <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-slate-700">
            {result.orphans!.slice(0, 50).map((o) => (
              <li key={o.index} className="break-words">
                {o.text.length > 160 ? o.text.slice(0, 160) + '…' : o.text}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="space-y-2 rounded-2xl border bg-white p-4">
        <Label htmlFor="marking-hint" className="font-medium">
          Đáp án không đúng kiểu này?
        </Label>
        <p className="text-sm text-slate-600">
          Chọn tay cách đánh dấu đáp án trong file, web sẽ đọc lại ngay.
        </p>
        <div className="flex items-center gap-2">
          <Select value={hint} onValueChange={(v) => onHintChange(v as MarkingHint)} disabled={busy}>
            <SelectTrigger id="marking-hint" className="h-11 w-full text-base sm:max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HINT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {busy ? <Loader2 className="size-5 animate-spin text-blue-600" aria-label="Đang đọc lại" /> : null}
        </div>
      </div>
    </div>
  );
}
