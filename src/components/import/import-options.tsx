'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { SUBJECT_SUGGESTIONS } from '@/lib/import/files';
import type { WorkerOptions } from '@/lib/workers/parser-api';

export function ImportOptions({
  title,
  subject,
  onTitleChange,
  onSubjectChange,
  chapterMode,
  onChapterModeChange,
  fileCount,
  disabled,
  hideNames,
}: {
  title: string;
  subject: string;
  onTitleChange: (v: string) => void;
  onSubjectChange: (v: string) => void;
  chapterMode: WorkerOptions['chapterMode'];
  onChapterModeChange: (v: WorkerOptions['chapterMode']) => void;
  fileCount: number;
  disabled?: boolean;
  hideNames?: boolean;
}) {
  return (
    <div className="space-y-4 rounded-2xl border bg-white p-4 sm:p-5">
      <div className={hideNames ? 'hidden' : 'grid gap-4 sm:grid-cols-2'}>
        <div className="space-y-1.5">
          <Label htmlFor="deck-title">Tên bộ đề</Label>
          <Input
            id="deck-title"
            className="h-11 text-base"
            value={title}
            maxLength={200}
            placeholder="Ví dụ: Đề cương Triết học"
            onChange={(e) => onTitleChange(e.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="deck-subject">Môn học</Label>
          <Input
            id="deck-subject"
            className="h-11 text-base"
            list="subject-suggestions"
            value={subject}
            maxLength={120}
            placeholder="Chọn hoặc nhập môn học"
            onChange={(e) => onSubjectChange(e.target.value)}
            disabled={disabled}
          />
          <datalist id="subject-suggestions">
            {SUBJECT_SUGGESTIONS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>

      {fileCount > 1 ? (
        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="mb-1 text-sm font-medium">Cách chia chương khi có nhiều file</legend>
          <RadioGroup
            value={chapterMode}
            onValueChange={(v) => onChapterModeChange(v as WorkerOptions['chapterMode'])}
            className="gap-2"
          >
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-blue-500 has-[[data-state=checked]]:bg-blue-50">
              <RadioGroupItem value="perFile" className="mt-0.5" />
              <span>
                <span className="block font-medium">Mỗi file là một chương</span>
                <span className="block text-sm text-slate-600">Tên chương lấy theo tên file.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-blue-500 has-[[data-state=checked]]:bg-blue-50">
              <RadioGroupItem value="auto" className="mt-0.5" />
              <span>
                <span className="block font-medium">Tự nhận diện chương trong file</span>
                <span className="block text-sm text-slate-600">
                  Dùng các dòng &quot;Chương 1…&quot; trong từng file, nối theo thứ tự đã sắp xếp.
                </span>
              </span>
            </label>
          </RadioGroup>
        </fieldset>
      ) : null}
    </div>
  );
}
