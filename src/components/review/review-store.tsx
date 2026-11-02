'use client';

import { createContext, useContext, useState } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import { saveReviewPatch } from '@/actions/review';
import type { Issue } from '@/lib/parser';
import {
  diffPatch,
  validateReview,
  type IssueFilterKind,
} from '@/lib/review/model';
import { isEmptyPatch, type ReviewData } from '@/lib/review/types';

export type ViewMode = 'detail' | 'sheet' | 'compact';
export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error';

const MAX_UNDO = 20;

export interface ReviewState {
  deckId: string;
  title: string;
  status: 'draft' | 'ready';
  data: ReviewData;
  saved: ReviewData;
  chapterIssues: Record<string, Issue[]>;
  undoStack: ReviewData[];

  selectedChapterId: string;
  filter: IssueFilterKind;
  search: string;
  viewMode: ViewMode;
  selection: string[];
  /** question to scroll to / briefly highlight */
  focusQuestionId: string | null;

  saveStatus: SaveStatus;
  saveError: string | null;

  /** Applies an edit: validates, pushes an undo snapshot and marks the deck dirty. */
  commit: (mutate: (data: ReviewData) => ReviewData) => boolean;
  undo: () => void;
  flush: () => Promise<boolean>;
  /** Saves until nothing is pending (or an error happens). */
  flushAll: () => Promise<boolean>;

  selectChapter: (id: string) => void;
  setFilter: (f: IssueFilterKind) => void;
  setSearch: (s: string) => void;
  setViewMode: (m: ViewMode) => void;
  toggleSelected: (id: string) => void;
  setSelection: (ids: string[]) => void;
  focusQuestion: (id: string | null) => void;
  setStatus: (s: 'draft' | 'ready') => void;
}

export type ReviewStore = StoreApi<ReviewState>;

export function createReviewStore(init: {
  deckId: string;
  title: string;
  status: 'draft' | 'ready';
  data: ReviewData;
}): ReviewStore {
  const validated = validateReview(init.data);
  return createStore<ReviewState>((set, get) => {
    let flushing = false;
    let flushAgain = false;

    return {
      deckId: init.deckId,
      title: init.title,
      status: init.status,
      data: validated.data,
      saved: validated.data,
      chapterIssues: validated.chapterIssues,
      undoStack: [],

      selectedChapterId: validated.data.chapters[0]?.id ?? '',
      filter: 'all',
      search: '',
      viewMode: 'detail',
      selection: [],
      focusQuestionId: null,

      saveStatus: 'saved',
      saveError: null,

      commit: (mutate) => {
        const prev = get().data;
        const next = mutate(prev);
        if (next === prev) return false;
        const v = validateReview(next);
        const state = get();
        const stillSelected = state.selectedChapterId && v.data.chapters.some((c) => c.id === state.selectedChapterId);
        set({
          data: v.data,
          chapterIssues: v.chapterIssues,
          undoStack: [...state.undoStack.slice(-(MAX_UNDO - 1)), prev],
          saveStatus: 'dirty',
          selectedChapterId: stillSelected ? state.selectedChapterId : (v.data.chapters[0]?.id ?? ''),
          selection: state.selection.filter((id) => v.data.chapters.some((c) => v.data.questions[c.id]?.some((q) => q.id === id))),
        });
        return true;
      },

      undo: () => {
        const state = get();
        const prev = state.undoStack[state.undoStack.length - 1];
        if (!prev) return;
        const v = validateReview(prev);
        set({
          data: v.data,
          chapterIssues: v.chapterIssues,
          undoStack: state.undoStack.slice(0, -1),
          saveStatus: 'dirty',
          selectedChapterId: v.data.chapters.some((c) => c.id === state.selectedChapterId)
            ? state.selectedChapterId
            : (v.data.chapters[0]?.id ?? ''),
        });
      },

      flush: async () => {
        if (flushing) {
          flushAgain = true;
          return false;
        }
        flushing = true;
        try {
          for (;;) {
            flushAgain = false;
            const { data, saved, deckId } = get();
            const patch = diffPatch(saved, data);
            if (isEmptyPatch(patch)) {
              set({ saved: data, saveStatus: 'saved', saveError: null });
              return true;
            }
            set({ saveStatus: 'saving' });
            const res = await saveReviewPatch(deckId, patch);
            if (!res.ok) {
              set({ saveStatus: 'error', saveError: res.error });
              return false;
            }
            const changedMeanwhile = get().data !== data;
            set({ saved: data, saveStatus: changedMeanwhile ? 'dirty' : 'saved', saveError: null });
            if (!changedMeanwhile && !flushAgain) return true;
            if (changedMeanwhile) return true; // the autosave timer will pick the rest up
          }
        } finally {
          flushing = false;
        }
      },

      flushAll: async () => {
        for (let i = 0; i < 6; i++) {
          await get().flush();
          const status = get().saveStatus;
          if (status === 'saved') return true;
          if (status === 'error') return false;
          await new Promise((r) => setTimeout(r, 150));
        }
        return get().saveStatus === 'saved';
      },

      selectChapter: (id) => set({ selectedChapterId: id, selection: [] }),
      setFilter: (filter) => set({ filter }),
      setSearch: (search) => set({ search }),
      setViewMode: (viewMode) => set({ viewMode }),
      toggleSelected: (id) =>
        set((s) => ({
          selection: s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id],
        })),
      setSelection: (selection) => set({ selection }),
      focusQuestion: (id) => set({ focusQuestionId: id }),
      setStatus: (status) => set({ status }),
    };
  });
}

const Ctx = createContext<ReviewStore | null>(null);

export function ReviewStoreProvider({
  init,
  children,
}: {
  init: Parameters<typeof createReviewStore>[0];
  children: React.ReactNode;
}) {
  const [store] = useState(() => createReviewStore(init));
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useReviewStoreApi(): ReviewStore {
  const store = useContext(Ctx);
  if (!store) throw new Error('ReviewStoreProvider is missing');
  return store;
}

export function useReview<T>(selector: (s: ReviewState) => T): T {
  return useStore(useReviewStoreApi(), selector);
}
