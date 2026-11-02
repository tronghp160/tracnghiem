'use client';

import { useMemo } from 'react';
import { toast } from 'sonner';
import {
  addChapter,
  addOption,
  deleteChapter,
  deleteQuestion,
  editQuestion,
  findQuestion,
  mergeChapterWithPrevious,
  mergeWithNext,
  moveByNumberRange,
  moveChapter,
  moveQuestions,
  removeOptionAt,
  renameChapter,
  reorderChapters,
  setChapterVerified,
  setCorrectKeys,
  setExcluded,
  splitChapterAt,
  splitQuestion,
  type QuestionEdit,
} from '@/lib/review/model';
import type { RQuestion } from '@/lib/review/types';
import { useReviewStoreApi } from './review-store';

const uid = () => crypto.randomUUID();

/** User-level actions of the review screen: model change + toast with "Hoàn tác". */
export function useReviewActions() {
  const store = useReviewStoreApi();

  return useMemo(() => {
    const undo = () => store.getState().undo();

    /** Applies a change and offers to undo exactly that change. */
    const apply = (message: string, mutate: Parameters<ReturnType<typeof store.getState>['commit']>[0]) => {
      const before = store.getState().data;
      const changed = store.getState().commit(mutate);
      if (!changed) return false;
      toast.success(message, {
        duration: 6000,
        action: {
          label: 'Hoàn tác',
          onClick: () => {
            const stack = store.getState().undoStack;
            if (stack[stack.length - 1] === before) undo();
            else toast.info('Đã có thay đổi mới hơn, hãy dùng nút Hoàn tác trên thanh trên cùng.');
          },
        },
      });
      return true;
    };

    const label = (q: RQuestion) => `Câu ${q.originalNumber ?? '?'}`;

    return {
      undo,

      setAnswer(q: RQuestion, key: string, opts: { multi?: boolean } = {}) {
        const next = opts.multi
          ? q.correctKeys.includes(key)
            ? q.correctKeys.filter((k) => k !== key)
            : [...q.correctKeys, key]
          : [key];
        if (next.slice().sort().join() === q.correctKeys.slice().sort().join()) return;
        const from = q.correctKeys.join(', ') || 'chưa có';
        apply(`Đã đổi đáp án ${label(q)}: ${from} → ${next.sort().join(', ') || 'chưa có'}`, (d) =>
          setCorrectKeys(d, q.id, next),
        );
      },

      saveEdit(q: RQuestion, edit: QuestionEdit) {
        const changed = apply(`Đã lưu ${label(q)}`, (d) => editQuestion(d, q.id, edit));
        if (!changed) toast.info('Không có gì thay đổi.');
      },

      toggleExcluded(q: RQuestion) {
        apply(q.excluded ? `${label(q)} được dùng lại` : `${label(q)} sẽ không đưa vào học`, (d) =>
          setExcluded(d, [q.id], !q.excluded),
        );
      },

      excludeMany(ids: string[]) {
        apply(`Đã bỏ qua ${ids.length} câu`, (d) => setExcluded(d, ids, true));
      },

      deleteQuestion(q: RQuestion) {
        apply(`Đã xoá ${label(q)}`, (d) => deleteQuestion(d, q.id));
      },

      removeOption(q: RQuestion, index: number) {
        apply(`Đã xoá phương án ${q.options[index]?.key ?? ''} của ${label(q)}`, (d) => removeOptionAt(d, q.id, index));
      },

      addOption(q: RQuestion) {
        apply(`Đã thêm phương án cho ${label(q)}`, (d) => addOption(d, q.id));
      },

      moveQuestions(ids: string[], chapterId: string) {
        const title = store.getState().data.chapters.find((c) => c.id === chapterId)?.title ?? '';
        apply(`Đã chuyển ${ids.length} câu sang "${title}"`, (d) => moveQuestions(d, ids, chapterId));
      },

      moveRange(sourceChapterId: string, from: number, to: number, targetChapterId: string) {
        const d0 = store.getState().data;
        const count = (d0.questions[sourceChapterId] ?? []).filter(
          (q) => q.originalNumber !== null && q.originalNumber >= from && q.originalNumber <= to,
        ).length;
        if (count === 0) {
          toast.error(`Không có câu nào từ Câu ${from} đến Câu ${to} trong chương này.`);
          return;
        }
        apply(`Đã chuyển ${count} câu (Câu ${from}–${to})`, (d) => moveByNumberRange(d, sourceChapterId, from, to, targetChapterId));
      },

      splitQuestion(q: RQuestion, atIndex: number, newStem: string) {
        const newId = uid();
        const ok = apply(`Đã tách ${label(q)} thành 2 câu`, (d) => splitQuestion(d, q.id, atIndex, newStem, newId));
        if (ok) store.getState().focusQuestion(newId);
      },

      mergeNext(q: RQuestion) {
        const before = store.getState().data;
        const res = mergeWithNext(before, q.id);
        if (res.error) {
          toast.error(res.error);
          return;
        }
        apply(`Đã gộp ${label(q)} với câu tiếp theo`, () => res.data);
      },

      renameChapter(id: string, title: string) {
        apply('Đã đổi tên chương', (d) => renameChapter(d, id, title));
      },

      addChapter(title: string, afterId?: string) {
        const id = uid();
        const ok = apply('Đã thêm chương mới', (d) => addChapter(d, id, title, afterId));
        if (ok) store.getState().selectChapter(id);
      },

      moveChapter(id: string, dir: -1 | 1) {
        store.getState().commit((d) => moveChapter(d, id, dir));
      },

      reorderChapters(ids: string[]) {
        store.getState().commit((d) => reorderChapters(d, ids));
      },

      mergeChapterPrev(id: string) {
        const d0 = store.getState().data;
        const i = d0.chapters.findIndex((c) => c.id === id);
        if (i <= 0) {
          toast.error('Đây là chương đầu tiên, không có chương trước để gộp.');
          return;
        }
        const prevId = d0.chapters[i - 1].id;
        apply('Đã gộp chương với chương trước', (d) => mergeChapterWithPrevious(d, id));
        store.getState().selectChapter(prevId);
      },

      splitChapter(chapterId: string, questionId: string, title: string) {
        const newId = uid();
        const ok = apply('Đã tách chương', (d) => splitChapterAt(d, chapterId, questionId, newId, title));
        if (ok) store.getState().selectChapter(newId);
        else toast.error('Hãy chọn một câu không phải câu đầu tiên của chương.');
      },

      deleteChapter(id: string, moveTo: string | null) {
        apply(moveTo ? 'Đã xoá chương, các câu được chuyển sang chương khác' : 'Đã xoá chương và các câu của nó', (d) =>
          deleteChapter(d, id, moveTo),
        );
      },

      setVerified(id: string, verified: boolean) {
        store.getState().commit((d) => setChapterVerified(d, id, verified));
      },

      find(id: string) {
        return findQuestion(store.getState().data, id);
      },
    };
  }, [store]);
}

export type ReviewActions = ReturnType<typeof useReviewActions>;
