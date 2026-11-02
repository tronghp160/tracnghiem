'use client';

import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FileText, UploadCloud, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatBytes, isPdfFile } from '@/lib/import/files';
import { cn } from '@/lib/utils';

export function FileDropzone({
  files,
  onAdd,
  onRemove,
  onMove,
  disabled,
}: {
  files: File[];
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) onAdd(Array.from(e.dataTransfer.files));
        }}
        className={cn(
          'flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-white px-4 py-10 text-center transition-colors',
          dragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300',
        )}
      >
        <UploadCloud className="size-10 text-blue-600" aria-hidden />
        <div>
          <p className="text-lg font-semibold">Kéo thả file đề cương vào đây</p>
          <p className="text-sm text-slate-600">
            File Word .docx (khuyên dùng) hoặc PDF (thử nghiệm), có thể chọn nhiều file cùng lúc
          </p>
        </div>
        <Button
          type="button"
          size="lg"
          className="h-12 px-6 text-base"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          Chọn file
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".docx,.doc,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          aria-label="Chọn file đề cương (.docx)"
          data-testid="file-input"
          onChange={(e) => {
            onAdd(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>

      {files.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-white">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-2 px-3 py-2">
              <FileText className="size-5 shrink-0 text-blue-600" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{f.name}</span>
                  {isPdfFile(f) ? (
                    <Badge className="shrink-0 bg-amber-100 text-amber-800 hover:bg-amber-100">Thử nghiệm</Badge>
                  ) : null}
                </div>
                <div className="text-xs text-slate-600">{formatBytes(f.size)}</div>
              </div>
              {files.length > 1 ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10"
                    aria-label={`Đưa ${f.name} lên trên`}
                    disabled={disabled || i === 0}
                    onClick={() => onMove(i, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10"
                    aria-label={`Đưa ${f.name} xuống dưới`}
                    disabled={disabled || i === files.length - 1}
                    onClick={() => onMove(i, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                </>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 text-red-600"
                aria-label={`Bỏ ${f.name}`}
                disabled={disabled}
                onClick={() => onRemove(i)}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
