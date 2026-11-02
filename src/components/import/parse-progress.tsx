import { Loader2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { progressPercent, progressText, type ProgressInfo } from '@/lib/workers/parser-api';

export function ParseProgress({ progress }: { progress: ProgressInfo | null }) {
  const percent = progress ? progressPercent(progress) : 3;
  const text = progress ? progressText(progress) : 'Đang chuẩn bị…';
  return (
    <div
      className="flex flex-col items-center gap-4 rounded-2xl border bg-white px-4 py-12 text-center"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="size-10 animate-spin text-blue-600" aria-hidden />
      <div>
        <p className="text-lg font-semibold">Đang đọc file của bạn</p>
        <p className="text-sm text-slate-600">{text}</p>
      </div>
      <Progress value={percent} className="h-2 w-full max-w-sm" aria-label="Tiến độ đọc file" />
      <p className="text-xs text-slate-600">File được đọc ngay trên máy bạn, không tải lên máy chủ.</p>
    </div>
  );
}
