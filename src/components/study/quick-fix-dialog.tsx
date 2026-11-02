'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { quickFixQuestion } from '@/actions/report';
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

/** The deck owner re-picks the right answer of a question without leaving the study / results screen. */
export function QuickFixDialog({
  questionId,
  stem,
  options,
  currentKeys,
  onSaved,
  onClose,
}: {
  questionId: string;
  stem: string;
  /** in the order they are displayed; `key` is the original key */
  options: { key: string; text: string }[];
  currentKeys: string[];
  onSaved: (keys: string[]) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(currentKeys[0] ?? '');
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const res = await quickFixQuestion(questionId, [value]);
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Đã sửa đáp án đúng của câu này');
    onSaved(res.data.correctKeys);
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="quick-fix">
        <DialogHeader>
          <DialogTitle>Sửa đáp án đúng</DialogTitle>
          <DialogDescription className="whitespace-pre-line">{stem}</DialogDescription>
        </DialogHeader>
        <RadioGroup value={value} onValueChange={setValue} className="gap-2" aria-label="Đáp án đúng">
          {options.map((o, i) => (
            <label
              key={o.key}
              className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 has-[[data-state=checked]]:border-green-600 has-[[data-state=checked]]:bg-green-50"
            >
              <RadioGroupItem value={o.key} className="mt-0.5" data-testid={`fix-option-${i}`} />
              <span className="text-sm leading-snug">
                <b>{'ABCDEFGH'[i]}.</b> {o.text}
              </span>
            </label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={save} disabled={busy || !value} data-testid="quick-fix-save">
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Lưu đáp án
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
