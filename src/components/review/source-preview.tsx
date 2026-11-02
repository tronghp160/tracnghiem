import { blockBackground, runStyle } from '@/lib/review/colors';
import type { SourceBlock } from '@/lib/parser';

/** "Xem đoạn gốc": the original paragraphs with the same colours / bold / underline as in Word. */
export function SourcePreview({ source }: { source: SourceBlock | null }) {
  if (!source || source.lines.length === 0) {
    return (
      <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
        Không có đoạn gốc (câu này được tạo hoặc tách trong lúc sửa).
      </p>
    );
  }
  return (
    <div
      className="space-y-1 rounded-lg border bg-white p-3 font-mono text-[13px] leading-relaxed"
      data-testid="source-preview"
    >
      {source.lines.map((line, i) => (
        <p
          key={i}
          className="whitespace-pre-wrap break-words rounded px-1"
          style={{ backgroundColor: blockBackground(line.cellShading ?? line.paraShading) }}
        >
          {line.listLabel ? <span className="mr-1 text-slate-500">{line.listLabel}</span> : null}
          {line.segments.map((seg, j) => (
            <span key={j} style={runStyle(seg.fmt)}>
              {seg.text}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
