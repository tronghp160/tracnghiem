'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Edit3, EyeOff, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  adminCreateQuestion,
  adminDeleteQuestion,
  adminFixAnswer,
  adminRenameChapter,
  adminUpdateQuestion,
} from '@/actions/admin';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { RQuestion, ReviewData } from '@/lib/review/types';
import { cn } from '@/lib/utils';

type EditModalState =
  | {
      mode: 'edit';
      questionId: string;
      stem: string;
      options: { key: string; text: string }[];
      correctKeys: string[];
      excluded: boolean;
    }
  | {
      mode: 'create';
      chapterId: string;
      chapterTitle: string;
      stem: string;
      options: { key: string; text: string }[];
      correctKeys: string[];
    }
  | null;

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Interactive Chapter & Question Manager for Super-Admin. */
export function QuestionsPreview({ deckId, data }: { deckId?: string; data: ReviewData }) {
  const router = useRouter();
  const [modal, setModal] = useState<EditModalState>(null);
  const [renamingCh, setRenamingCh] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function quickPickAnswer(q: RQuestion, key: string) {
    if (!deckId) return;
    setBusy(true);
    const res = await adminFixAnswer(q.id, [key]);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đã đổi đáp án Câu ${q.originalNumber ?? '?'} thành ${key} (và chấm lại điểm liên quan)`);
    router.refresh();
  }

  async function toggleExclude(q: RQuestion) {
    if (!deckId) return;
    setBusy(true);
    const res = await adminUpdateQuestion(deckId, q.id, {
      stem: q.stem,
      options: q.options,
      correctKeys: q.correctKeys.length > 0 ? q.correctKeys : [q.options[0]?.key ?? 'A'],
      excluded: !q.excluded,
    });
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(q.excluded ? 'Đã khôi phục câu hỏi' : 'Đã ẩn câu hỏi khỏi bài thi');
    router.refresh();
  }

  async function removeQuestion(q: RQuestion) {
    if (!deckId) return;
    setBusy(true);
    const res = await adminDeleteQuestion(deckId, q.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã xoá câu hỏi');
    router.refresh();
  }

  async function saveModal() {
    if (!modal || !deckId) return;
    setBusy(true);
    const res =
      modal.mode === 'edit'
        ? await adminUpdateQuestion(deckId, modal.questionId, {
            stem: modal.stem,
            options: modal.options,
            correctKeys: modal.correctKeys,
            excluded: modal.excluded,
          })
        : await adminCreateQuestion(deckId, modal.chapterId, {
            stem: modal.stem,
            options: modal.options,
            correctKeys: modal.correctKeys,
          });
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(modal.mode === 'edit' ? 'Đã lưu câu hỏi' : 'Đã thêm câu hỏi mới');
    setModal(null);
    router.refresh();
  }

  async function saveChapterTitle() {
    if (!renamingCh || !deckId) return;
    setBusy(true);
    const res = await adminRenameChapter(deckId, renamingCh.id, renamingCh.title);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã đổi tên chương');
    setRenamingCh(null);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {data.chapters.map((c, idx) => {
        const list = data.questions[c.id] ?? [];
        return (
          <details key={c.id} open={idx === 0} className="rounded-2xl border bg-white">
            <summary className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-2 font-semibold">
              <span>
                {c.title} <span className="text-sm font-normal text-slate-600">({list.length} câu)</span>
              </span>
              {deckId ? (
                <span className="flex gap-1.5" onClick={(e) => e.preventDefault()}>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => setRenamingCh({ id: c.id, title: c.title })}
                  >
                    Đổi tên chương
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() =>
                      setModal({
                        mode: 'create',
                        chapterId: c.id,
                        chapterTitle: c.title,
                        stem: '',
                        options: [
                          { key: 'A', text: '' },
                          { key: 'B', text: '' },
                          { key: 'C', text: '' },
                          { key: 'D', text: '' },
                        ],
                        correctKeys: ['A'],
                      })
                    }
                  >
                    <Plus className="size-3.5" aria-hidden /> Thêm câu
                  </Button>
                </span>
              ) : null}
            </summary>

            <ol className="divide-y border-t">
              {list.map((q) => (
                <li key={q.id} className={cn('space-y-2 p-4', q.excluded && 'bg-slate-50 opacity-60')}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-medium">
                      <span className="font-bold text-slate-900">Câu {q.originalNumber ?? '?'}.</span> {q.stem}
                      {q.excluded ? <span className="ml-2 text-xs text-red-600">(Đang ẩn)</span> : null}
                    </p>
                    {deckId ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            setModal({
                              mode: 'edit',
                              questionId: q.id,
                              stem: q.stem,
                              options: q.options.map((o) => ({ ...o })),
                              correctKeys: [...q.correctKeys],
                              excluded: q.excluded,
                            })
                          }
                        >
                          <Edit3 className="size-3.5" aria-hidden /> Sửa
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          disabled={busy}
                          onClick={() => void toggleExclude(q)}
                        >
                          <EyeOff className="size-3.5" aria-hidden /> {q.excluded ? 'Bỏ ẩn' : 'Ẩn'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-red-600"
                          disabled={busy}
                          onClick={() => void removeQuestion(q)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <ul className="space-y-1 pl-2 text-sm">
                    {q.options.map((o, i) => {
                      const correct = q.correctKeys.includes(o.key);
                      return (
                        <li
                          key={i}
                          className={cn(
                            'flex items-start gap-2 rounded-lg px-2 py-0.5',
                            correct && 'bg-emerald-50 font-semibold text-emerald-800',
                          )}
                        >
                          {deckId ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void quickPickAnswer(q, o.key)}
                              title={`Bấm để đặt ${o.key} làm đáp án đúng`}
                              className={cn(
                                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border text-xs font-bold',
                                correct
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white text-slate-600 hover:border-emerald-500',
                              )}
                            >
                              {o.key}
                            </button>
                          ) : correct ? (
                            <Check className="mt-0.5 size-4 shrink-0" aria-label="Đáp án đúng" />
                          ) : (
                            <span className="w-4 shrink-0" />
                          )}
                          <span>
                            {!deckId ? `${o.key}. ` : ''}
                            {o.text}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {q.issues.length > 0 ? (
                    <p className="pl-2 text-xs text-amber-700">{q.issues.map((i) => i.message).join(' · ')}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </details>
        );
      })}

      {renamingCh ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setRenamingCh(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Đổi tên chương</DialogTitle>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="ch-title">Tiêu đề chương</Label>
              <Input
                id="ch-title"
                value={renamingCh.title}
                onChange={(e) => setRenamingCh({ ...renamingCh, title: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRenamingCh(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button onClick={saveChapterTitle} disabled={busy || !renamingCh.title.trim()}>
                Lưu
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {modal ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setModal(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {modal.mode === 'edit' ? 'Chỉnh sửa câu hỏi' : `Thêm câu hỏi vào "${modal.chapterTitle}"`}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="q-stem">Nội dung câu hỏi</Label>
                <Textarea
                  id="q-stem"
                  rows={3}
                  value={modal.stem}
                  onChange={(e) => setModal({ ...modal, stem: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Các phương án (tích ô vuông để chọn đáp án đúng)</Label>
                {modal.options.map((opt, idx) => {
                  const checked = modal.correctKeys.includes(opt.key);
                  return (
                    <div key={opt.key} className="flex items-center gap-2">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => {
                          const next =
                            v === true
                              ? [...modal.correctKeys, opt.key]
                              : modal.correctKeys.filter((k) => k !== opt.key);
                          setModal({ ...modal, correctKeys: next });
                        }}
                      />
                      <span className="w-5 font-bold text-slate-700">{opt.key}.</span>
                      <Input
                        value={opt.text}
                        onChange={(e) => {
                          const nextOpts = modal.options.map((o, i) =>
                            i === idx ? { ...o, text: e.target.value } : o,
                          );
                          setModal({ ...modal, options: nextOpts });
                        }}
                        placeholder={`Nội dung phương án ${opt.key}`}
                      />
                    </div>
                  );
                })}
                {modal.options.length < LETTERS.length ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const nextKey = LETTERS[modal.options.length];
                      if (nextKey) {
                        setModal({ ...modal, options: [...modal.options, { key: nextKey, text: '' }] });
                      }
                    }}
                  >
                    + Thêm phương án
                  </Button>
                ) : null}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModal(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                disabled={
                  busy ||
                  !modal.stem.trim() ||
                  modal.correctKeys.length === 0 ||
                  modal.options.some((o) => !o.text.trim())
                }
                onClick={saveModal}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null} Lưu câu hỏi
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
