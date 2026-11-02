'use client';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const EXAMPLE = `Chương 1: Nhập môn
Câu 1: Thủ đô của Việt Nam là gì?
A. Huế
*B. Hà Nội
C. Đà Nẵng
D. Cần Thơ

Câu 2: 2 + 2 bằng mấy?
A. 3
B. 4
C. 5
D. 6
Đáp án: B`;

export function PasteTab({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-white p-4 text-sm leading-relaxed text-slate-700">
        <p className="font-medium">Cách đánh dấu đáp án khi dán văn bản:</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            Đặt dấu <b>*</b> (hoặc ✓) trước phương án đúng, ví dụ <code>*B. Hà Nội</code>
          </li>
          <li>
            hoặc thêm dòng <b>Đáp án: B</b> ngay dưới mỗi câu
          </li>
          <li>
            hoặc gom ở cuối chương: <code>Đáp án chương 1: 1-A 2-C 3-B</code>
          </li>
        </ul>
        <details className="mt-2">
          <summary className="cursor-pointer text-blue-600">Xem ví dụ</summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">{EXAMPLE}</pre>
        </details>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="paste-text">Nội dung đề cương</Label>
        <Textarea
          id="paste-text"
          rows={14}
          className="min-h-64 text-base"
          placeholder="Dán nội dung đề cương vào đây…"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
