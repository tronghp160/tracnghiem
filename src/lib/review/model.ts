// Pure, immutable operations on the review data (used by the zustand store and unit-tested on their own).
import {
  MANUAL_REASON,
  revalidate,
  type Issue,
  type ParsedChapter,
  type ParsedQuestion,
} from '@/lib/parser';
import {
  EMPTY_PATCH,
  type ChapterDelta,
  type QuestionDelta,
  type RChapter,
  type RQuestion,
  type ReviewData,
  type ReviewPatch,
} from './types';

export const OPTION_LETTERS = 'ABCDEFGH';
export const MAX_OPTIONS = OPTION_LETTERS.length;

// ---------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------

export function allQuestions(data: ReviewData): RQuestion[] {
  return data.chapters.flatMap((c) => data.questions[c.id] ?? []);
}

export function findQuestion(data: ReviewData, id: string): { q: RQuestion; chapterId: string; index: number } | null {
  for (const c of data.chapters) {
    const list = data.questions[c.id] ?? [];
    const index = list.findIndex((q) => q.id === id);
    if (index >= 0) return { q: list[index], chapterId: c.id, index };
  }
  return null;
}

/** Gives every chapter / question its position as `orderIndex`, keeping object identity when unchanged. */
export function normalizeOrder(data: ReviewData): ReviewData {
  const chapters = data.chapters.map((c, i) => (c.orderIndex === i ? c : { ...c, orderIndex: i }));
  const questions: Record<string, RQuestion[]> = {};
  for (const c of chapters) {
    const list = data.questions[c.id] ?? [];
    questions[c.id] = list.map((q, i) =>
      q.orderIndex === i && q.chapterId === c.id ? q : { ...q, orderIndex: i, chapterId: c.id },
    );
  }
  return { chapters, questions };
}

function mapQuestion(data: ReviewData, id: string, fn: (q: RQuestion) => RQuestion): ReviewData {
  const found = findQuestion(data, id);
  if (!found) return data;
  const list = data.questions[found.chapterId];
  const next = fn(found.q);
  if (next === found.q) return data;
  return {
    ...data,
    questions: { ...data.questions, [found.chapterId]: list.map((q) => (q.id === id ? next : q)) },
  };
}

/** Keys become A, B, C… by position; `correctIndexes` say which options are correct. */
function rekey(options: { text: string }[], correctIndexes: number[]) {
  return {
    options: options.slice(0, MAX_OPTIONS).map((o, i) => ({ key: OPTION_LETTERS[i], text: o.text })),
    correctKeys: [...new Set(correctIndexes)]
      .filter((i) => i >= 0 && i < MAX_OPTIONS && i < options.length)
      .sort((a, b) => a - b)
      .map((i) => OPTION_LETTERS[i]),
  };
}

function correctIndexesOf(q: Pick<RQuestion, 'options' | 'correctKeys'>): number[] {
  const out: number[] = [];
  for (const k of q.correctKeys) {
    const i = q.options.findIndex((o) => o.key === k);
    if (i >= 0) out.push(i);
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// question operations
// ---------------------------------------------------------------------------------------

export function setCorrectKeys(data: ReviewData, id: string, keys: string[]): ReviewData {
  return mapQuestion(data, id, (q) => {
    const valid = [...new Set(keys)].filter((k) => q.options.some((o) => o.key === k)).sort();
    if (valid.join() === q.correctKeys.join() && q.detectionReason === MANUAL_REASON) return q;
    return {
      ...q,
      correctKeys: valid,
      confidence: valid.length > 0 ? 'high' : 'none',
      detectionReason: MANUAL_REASON,
      editedByUser: true,
    };
  });
}

export interface QuestionEdit {
  stem: string;
  /** `originalIndex` = position of the option before editing (undefined for newly added rows) */
  options: { originalIndex?: number; text: string }[];
  noShuffle: boolean;
  originalNumber: number | null;
}

/** Saves the edit form. Option letters are re-assigned by position, the answer follows its option. */
export function editQuestion(data: ReviewData, id: string, edit: QuestionEdit): ReviewData {
  return mapQuestion(data, id, (q) => {
    // the answer follows its option when rows are removed / reordered in the form
    const correctOld = new Set(correctIndexesOf(q));
    const correctNew = edit.options.flatMap((o, newIdx) =>
      o.originalIndex !== undefined && correctOld.has(o.originalIndex) ? [newIdx] : [],
    );
    const { options, correctKeys } = rekey(edit.options, correctNew);
    const same =
      edit.stem === q.stem &&
      edit.noShuffle === q.noShuffle &&
      edit.originalNumber === q.originalNumber &&
      JSON.stringify(options) === JSON.stringify(q.options) &&
      correctKeys.join() === q.correctKeys.join();
    if (same) return q;
    const answerChanged = correctKeys.join() !== q.correctKeys.join();
    return {
      ...q,
      stem: edit.stem,
      options,
      correctKeys,
      noShuffle: edit.noShuffle,
      originalNumber: edit.originalNumber,
      editedByUser: true,
      ...(answerChanged
        ? { confidence: correctKeys.length > 0 ? ('high' as const) : ('none' as const), detectionReason: MANUAL_REASON }
        : {}),
    };
  });
}

export function removeOptionAt(data: ReviewData, id: string, index: number): ReviewData {
  return mapQuestion(data, id, (q) => {
    if (index < 0 || index >= q.options.length) return q;
    const correct = correctIndexesOf(q)
      .filter((i) => i !== index)
      .map((i) => (i > index ? i - 1 : i));
    const { options, correctKeys } = rekey(
      q.options.filter((_, i) => i !== index),
      correct,
    );
    return {
      ...q,
      options,
      correctKeys,
      editedByUser: true,
      ...(correctKeys.join() !== q.correctKeys.join()
        ? { confidence: correctKeys.length > 0 ? ('high' as const) : ('none' as const), detectionReason: MANUAL_REASON }
        : {}),
    };
  });
}

export function addOption(data: ReviewData, id: string): ReviewData {
  return mapQuestion(data, id, (q) => {
    if (q.options.length >= MAX_OPTIONS) return q;
    const { options, correctKeys } = rekey([...q.options, { text: '' }], correctIndexesOf(q));
    return { ...q, options, correctKeys, editedByUser: true };
  });
}

export function setNoShuffle(data: ReviewData, id: string, value: boolean): ReviewData {
  return mapQuestion(data, id, (q) => (q.noShuffle === value ? q : { ...q, noShuffle: value, editedByUser: true }));
}

export function toggleExcluded(data: ReviewData, id: string): ReviewData {
  return mapQuestion(data, id, (q) => ({ ...q, excluded: !q.excluded }));
}

export function setExcluded(data: ReviewData, ids: string[], excluded: boolean): ReviewData {
  const set = new Set(ids);
  let changed = false;
  const questions: Record<string, RQuestion[]> = {};
  for (const c of data.chapters) {
    questions[c.id] = (data.questions[c.id] ?? []).map((q) => {
      if (set.has(q.id) && q.excluded !== excluded) {
        changed = true;
        return { ...q, excluded };
      }
      return q;
    });
  }
  return changed ? { ...data, questions } : data;
}

export function deleteQuestion(data: ReviewData, id: string): ReviewData {
  const found = findQuestion(data, id);
  if (!found) return data;
  return normalizeOrder({
    ...data,
    questions: { ...data.questions, [found.chapterId]: data.questions[found.chapterId].filter((q) => q.id !== id) },
  });
}

/** Moves questions to the end of another chapter (keeping their current relative order). */
export function moveQuestions(data: ReviewData, ids: string[], toChapterId: string): ReviewData {
  if (!data.chapters.some((c) => c.id === toChapterId)) return data;
  const set = new Set(ids);
  const moved: RQuestion[] = [];
  const questions: Record<string, RQuestion[]> = {};
  for (const c of data.chapters) {
    const list = data.questions[c.id] ?? [];
    if (c.id === toChapterId) {
      questions[c.id] = list;
      continue;
    }
    const keep: RQuestion[] = [];
    for (const q of list) (set.has(q.id) ? moved : keep).push(q);
    questions[c.id] = keep;
  }
  if (moved.length === 0) return data;
  questions[toChapterId] = [...questions[toChapterId], ...moved];
  return normalizeOrder({ ...data, questions });
}

/** Moves questions whose original number is in [from, to] out of a chapter into another. */
export function moveByNumberRange(
  data: ReviewData,
  sourceChapterId: string,
  from: number,
  to: number,
  targetChapterId: string,
): ReviewData {
  const ids = (data.questions[sourceChapterId] ?? [])
    .filter((q) => q.originalNumber !== null && q.originalNumber >= from && q.originalNumber <= to)
    .map((q) => q.id);
  return moveQuestions(data, ids, targetChapterId);
}

/** Splits a glued question: options from `atIndex` on become a new question placed right after it. */
export function splitQuestion(
  data: ReviewData,
  id: string,
  atIndex: number,
  newStem: string,
  newId: string,
): ReviewData {
  const found = findQuestion(data, id);
  if (!found) return data;
  const { q, chapterId, index } = found;
  if (atIndex < 1 || atIndex >= q.options.length) return data;

  const correct = correctIndexesOf(q);
  const first = rekey(q.options.slice(0, atIndex), correct.filter((i) => i < atIndex));
  const second = rekey(
    q.options.slice(atIndex),
    correct.filter((i) => i >= atIndex).map((i) => i - atIndex),
  );
  const firstQ: RQuestion = {
    ...q,
    options: first.options,
    correctKeys: first.correctKeys,
    confidence: first.correctKeys.length > 0 ? q.confidence : 'none',
    editedByUser: true,
  };
  const secondQ: RQuestion = {
    id: newId,
    chapterId,
    orderIndex: index + 1,
    originalNumber: q.originalNumber !== null ? q.originalNumber + 1 : null,
    stem: newStem,
    options: second.options,
    correctKeys: second.correctKeys,
    noShuffle: q.noShuffle,
    confidence: second.correctKeys.length > 0 ? 'high' : 'none',
    detectionReason: second.correctKeys.length > 0 ? MANUAL_REASON : '',
    issues: [],
    source: q.source,
    sourceFile: q.sourceFile,
    editedByUser: true,
    excluded: false,
  };
  const list = data.questions[chapterId];
  return normalizeOrder({
    ...data,
    questions: {
      ...data.questions,
      [chapterId]: [...list.slice(0, index), firstQ, secondQ, ...list.slice(index + 1)],
    },
  });
}

export type MergeResult = { data: ReviewData; error?: undefined } | { data: ReviewData; error: string };

/** Merges a question with the next one of the same chapter (stem joined, options appended). */
export function mergeWithNext(data: ReviewData, id: string): MergeResult {
  const found = findQuestion(data, id);
  if (!found) return { data, error: 'Không tìm thấy câu hỏi.' };
  const list = data.questions[found.chapterId];
  const next = list[found.index + 1];
  if (!next) return { data, error: 'Đây là câu cuối cùng của chương, không có câu tiếp theo để gộp.' };
  const q = found.q;
  if (q.options.length + next.options.length > MAX_OPTIONS) {
    return { data, error: `Gộp lại sẽ có hơn ${MAX_OPTIONS} phương án.` };
  }
  const correct = [...correctIndexesOf(q), ...correctIndexesOf(next).map((i) => i + q.options.length)];
  const { options, correctKeys } = rekey([...q.options, ...next.options], correct);
  const merged: RQuestion = {
    ...q,
    stem: [q.stem, next.stem].filter((s) => s.trim() !== '').join('\n'),
    options,
    correctKeys,
    confidence: correctKeys.length > 0 ? (q.correctKeys.length > 0 ? q.confidence : next.confidence) : 'none',
    detectionReason: correctKeys.length > 0 ? (q.detectionReason || next.detectionReason) : '',
    source: q.source || next.source ? { lines: [...(q.source?.lines ?? []), ...(next.source?.lines ?? [])] } : null,
    editedByUser: true,
  };
  return {
    data: normalizeOrder({
      ...data,
      questions: {
        ...data.questions,
        [found.chapterId]: [...list.slice(0, found.index), merged, ...list.slice(found.index + 2)],
      },
    }),
  };
}

// ---------------------------------------------------------------------------------------
// chapter operations
// ---------------------------------------------------------------------------------------

function mapChapter(data: ReviewData, id: string, fn: (c: RChapter) => RChapter): ReviewData {
  const idx = data.chapters.findIndex((c) => c.id === id);
  if (idx < 0) return data;
  const next = fn(data.chapters[idx]);
  if (next === data.chapters[idx]) return data;
  return { ...data, chapters: data.chapters.map((c, i) => (i === idx ? next : c)) };
}

export function renameChapter(data: ReviewData, id: string, title: string): ReviewData {
  const t = title.trim();
  if (t === '') return data;
  return mapChapter(data, id, (c) => (c.title === t ? c : { ...c, title: t }));
}

export function setChapterVerified(data: ReviewData, id: string, verified: boolean): ReviewData {
  return mapChapter(data, id, (c) => (c.verified === verified ? c : { ...c, verified }));
}

export function addChapter(data: ReviewData, newId: string, title: string, afterChapterId?: string): ReviewData {
  const chapter: RChapter = {
    id: newId,
    title: title.trim() || 'Chương mới',
    orderIndex: 0,
    verified: false,
    expectedCount: null,
    detectedFrom: 'none',
  };
  const at = afterChapterId ? data.chapters.findIndex((c) => c.id === afterChapterId) + 1 : data.chapters.length;
  const chapters = [...data.chapters.slice(0, at), chapter, ...data.chapters.slice(at)];
  return normalizeOrder({ chapters, questions: { ...data.questions, [newId]: [] } });
}

export function reorderChapters(data: ReviewData, orderedIds: string[]): ReviewData {
  const byId = new Map(data.chapters.map((c) => [c.id, c]));
  const chapters = orderedIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  if (chapters.length !== data.chapters.length) return data;
  return normalizeOrder({ ...data, chapters });
}

export function moveChapter(data: ReviewData, id: string, direction: -1 | 1): ReviewData {
  const i = data.chapters.findIndex((c) => c.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= data.chapters.length) return data;
  const ids = data.chapters.map((c) => c.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return reorderChapters(data, ids);
}

export function mergeChapterWithPrevious(data: ReviewData, id: string): ReviewData {
  const i = data.chapters.findIndex((c) => c.id === id);
  if (i <= 0) return data;
  const prev = data.chapters[i - 1];
  const merged = [...(data.questions[prev.id] ?? []), ...(data.questions[id] ?? [])];
  const { [id]: _removed, ...rest } = data.questions;
  void _removed;
  return normalizeOrder({
    chapters: data.chapters.filter((c) => c.id !== id),
    questions: { ...rest, [prev.id]: merged },
  });
}

/** Questions from `questionId` to the end of the chapter move into a new chapter inserted after it. */
export function splitChapterAt(
  data: ReviewData,
  chapterId: string,
  questionId: string,
  newChapterId: string,
  title: string,
): ReviewData {
  const list = data.questions[chapterId] ?? [];
  const at = list.findIndex((q) => q.id === questionId);
  if (at <= 0) return data;
  const withChapter = addChapter(data, newChapterId, title, chapterId);
  return normalizeOrder({
    ...withChapter,
    questions: { ...withChapter.questions, [chapterId]: list.slice(0, at), [newChapterId]: list.slice(at) },
  });
}

export function deleteChapter(data: ReviewData, id: string, moveToChapterId: string | null): ReviewData {
  if (!data.chapters.some((c) => c.id === id)) return data;
  let base = data;
  if (moveToChapterId && moveToChapterId !== id) {
    base = moveQuestions(data, (data.questions[id] ?? []).map((q) => q.id), moveToChapterId);
  }
  const { [id]: _removed, ...rest } = base.questions;
  void _removed;
  return normalizeOrder({ chapters: base.chapters.filter((c) => c.id !== id), questions: rest });
}

// ---------------------------------------------------------------------------------------
// validation
// ---------------------------------------------------------------------------------------

function toParsed(data: ReviewData): ParsedChapter[] {
  return data.chapters.map((c) => ({
    tempId: c.id,
    title: c.title,
    detectedFrom: c.detectedFrom as ParsedChapter['detectedFrom'],
    expectedCount: c.expectedCount,
    issues:
      c.detectedFrom === 'numberRestart'
        ? [
            {
              code: 'AUTO_CHAPTER',
              severity: 'info',
              message:
                'Không tìm thấy tiêu đề chương; đã tự chia theo chỗ số câu bắt đầu lại từ 1. Hãy kiểm tra và đổi tên chương.',
            },
          ]
        : [],
    questions: (data.questions[c.id] ?? []).map(
      (q): ParsedQuestion => ({
        tempId: q.id,
        originalNumber: q.originalNumber,
        stem: q.stem,
        options: q.options.map((o) => ({ key: o.key, text: o.text, features: {}, featureValues: {} })),
        correctKeys: q.correctKeys,
        confidence: q.confidence,
        detectionReason: q.detectionReason,
        issues: q.issues,
        noShuffle: q.noShuffle,
        source: { lines: [] },
        sourceFile: q.sourceFile ?? '',
      }),
    ),
  }));
}

const sameIssues = (a: Issue[], b: Issue[]) => JSON.stringify(a) === JSON.stringify(b);

export interface ValidatedReview {
  data: ReviewData;
  chapterIssues: Record<string, Issue[]>;
}

/** Recomputes issues with the shared `revalidate` (same code as the server); keeps object identity when nothing changed. */
export function validateReview(data: ReviewData): ValidatedReview {
  const validated = revalidate(toParsed(data));
  const chapterIssues: Record<string, Issue[]> = {};
  const questions: Record<string, RQuestion[]> = {};
  let changed = false;
  validated.forEach((vc, ci) => {
    const chapterId = data.chapters[ci].id;
    chapterIssues[chapterId] = vc.issues;
    const original = data.questions[chapterId] ?? [];
    questions[chapterId] = original.map((q, qi) => {
      const issues = vc.questions[qi].issues;
      if (sameIssues(q.issues, issues)) return q;
      changed = true;
      return { ...q, issues };
    });
  });
  return { data: changed ? { ...data, questions } : data, chapterIssues };
}

// ---------------------------------------------------------------------------------------
// selectors
// ---------------------------------------------------------------------------------------

export interface ReviewTotals {
  questions: number;
  excluded: number;
  /** questions (not excluded) with at least one error */
  errorQuestions: number;
  /** questions (not excluded) with warnings but no error */
  warningQuestions: number;
  editedQuestions: number;
}

export function totals(data: ReviewData): ReviewTotals {
  const t: ReviewTotals = { questions: 0, excluded: 0, errorQuestions: 0, warningQuestions: 0, editedQuestions: 0 };
  for (const q of allQuestions(data)) {
    t.questions++;
    if (q.editedByUser) t.editedQuestions++;
    if (q.excluded) {
      t.excluded++;
      continue;
    }
    if (hasSeverity(q, 'error')) t.errorQuestions++;
    else if (hasSeverity(q, 'warning')) t.warningQuestions++;
  }
  return t;
}

export function hasSeverity(q: RQuestion, severity: Issue['severity']): boolean {
  return q.issues.some((i) => i.severity === severity);
}

export type IssueFilterKind = 'all' | 'errors' | 'warnings' | 'edited';

export function matchesFilter(q: RQuestion, filter: IssueFilterKind): boolean {
  switch (filter) {
    case 'errors':
      return !q.excluded && hasSeverity(q, 'error');
    case 'warnings':
      return !q.excluded && hasSeverity(q, 'warning') && !hasSeverity(q, 'error');
    case 'edited':
      return q.editedByUser;
    default:
      return true;
  }
}

/** Matches "Câu 37", "37" (original number) or any text inside the stem / options. */
export function matchesSearch(q: RQuestion, search: string): boolean {
  const s = search.trim().toLowerCase();
  if (s === '') return true;
  const num = /^(?:câu\s*)?(\d{1,5})$/i.exec(s);
  if (num) return q.originalNumber === Number(num[1]);
  return (
    q.stem.toLowerCase().includes(s) || q.options.some((o) => o.text.toLowerCase().includes(s))
  );
}

export interface ChapterStats {
  count: number;
  firstNumber: number | null;
  lastNumber: number | null;
  errorQuestions: number;
  warningQuestions: number;
}

export function chapterStats(questions: RQuestion[]): ChapterStats {
  const nums = questions.map((q) => q.originalNumber).filter((n): n is number => n !== null);
  let errorQuestions = 0;
  let warningQuestions = 0;
  for (const q of questions) {
    if (q.excluded) continue;
    if (hasSeverity(q, 'error')) errorQuestions++;
    else if (hasSeverity(q, 'warning')) warningQuestions++;
  }
  return {
    count: questions.length,
    firstNumber: nums.length > 0 ? Math.min(...nums) : null,
    lastNumber: nums.length > 0 ? Math.max(...nums) : null,
    errorQuestions,
    warningQuestions,
  };
}

// ---------------------------------------------------------------------------------------
// diff → patch
// ---------------------------------------------------------------------------------------

const QUESTION_FIELDS: (keyof QuestionDelta)[] = [
  'chapterId',
  'orderIndex',
  'originalNumber',
  'stem',
  'options',
  'correctKeys',
  'noShuffle',
  'confidence',
  'detectionReason',
  'editedByUser',
  'excluded',
];
const CHAPTER_FIELDS: (keyof ChapterDelta)[] = ['title', 'orderIndex', 'verified', 'expectedCount'];

const eq = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What has to be sent to the server to turn `saved` into `current`. */
export function diffPatch(saved: ReviewData, current: ReviewData): ReviewPatch {
  const patch: ReviewPatch = JSON.parse(JSON.stringify(EMPTY_PATCH));

  const savedChapters = new Map(saved.chapters.map((c) => [c.id, c]));
  const currentChapters = new Map(current.chapters.map((c) => [c.id, c]));
  for (const c of current.chapters) {
    const old = savedChapters.get(c.id);
    if (!old) {
      patch.createdChapters.push(c);
    } else if (old !== c) {
      const delta: ChapterDelta = {};
      for (const f of CHAPTER_FIELDS) if (!eq(old[f], c[f])) (delta as Record<string, unknown>)[f] = c[f];
      if (Object.keys(delta).length > 0) patch.updatedChapters.push({ id: c.id, ...delta });
    }
  }
  for (const c of saved.chapters) if (!currentChapters.has(c.id)) patch.deletedChapterIds.push(c.id);

  const savedQ = new Map(allQuestions(saved).map((q) => [q.id, q]));
  const currentQ = new Map(allQuestions(current).map((q) => [q.id, q]));
  for (const q of currentQ.values()) {
    const old = savedQ.get(q.id);
    if (!old) {
      const { issues: _issues, ...rest } = q;
      void _issues;
      patch.createdQuestions.push(rest);
    } else if (old !== q) {
      const delta: QuestionDelta = {};
      for (const f of QUESTION_FIELDS) if (!eq(old[f], q[f])) (delta as Record<string, unknown>)[f] = q[f];
      if (Object.keys(delta).length > 0) patch.updatedQuestions.push({ id: q.id, ...delta });
    }
  }
  for (const id of savedQ.keys()) if (!currentQ.has(id)) patch.deletedQuestionIds.push(id);
  return patch;
}
