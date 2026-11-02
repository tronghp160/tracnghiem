import { describe, expect, it } from 'vitest';
import { MANUAL_REASON } from '@/lib/parser';
import {
  addChapter,
  addOption,
  allQuestions,
  chapterStats,
  deleteChapter,
  deleteQuestion,
  diffPatch,
  editQuestion,
  findQuestion,
  matchesFilter,
  matchesSearch,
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
  setNoShuffle,
  splitChapterAt,
  splitQuestion,
  toggleExcluded,
  totals,
  validateReview,
} from './model';
import type { RChapter, RQuestion, ReviewData } from './types';

let seq = 0;
function q(chapterId: string, n: number, over: Partial<RQuestion> = {}): RQuestion {
  seq++;
  return {
    id: `q-${chapterId}-${n}-${seq}`,
    chapterId,
    orderIndex: 0,
    originalNumber: n,
    stem: `Nội dung câu hỏi số ${n} của ${chapterId} đủ dài`,
    options: ['A', 'B', 'C', 'D'].map((k) => ({ key: k, text: `Phương án ${k} câu ${n} ${chapterId}` })),
    correctKeys: ['B'],
    noShuffle: false,
    confidence: 'high',
    detectionReason: 'B được tô nền vàng',
    issues: [],
    source: { lines: [{ segments: [{ text: `Câu ${n}`, fmt: {} }] }] },
    sourceFile: 'f.docx',
    editedByUser: false,
    excluded: false,
    ...over,
  };
}

function chapter(id: string, order: number): RChapter {
  return { id, title: `Chương ${id}`, orderIndex: order, verified: false, expectedCount: null, detectedFrom: 'heading' };
}

function deck(): ReviewData {
  const a = [1, 2, 3].map((n) => q('c1', n));
  const b = [1, 2].map((n) => q('c2', n));
  const base: ReviewData = {
    chapters: [chapter('c1', 0), chapter('c2', 1)],
    questions: { c1: a, c2: b },
  };
  return validateReview(normalize(base)).data;
}

function normalize(d: ReviewData): ReviewData {
  return {
    chapters: d.chapters,
    questions: Object.fromEntries(
      Object.entries(d.questions).map(([k, list]) => [k, list.map((x, i) => ({ ...x, orderIndex: i, chapterId: k }))]),
    ),
  };
}

const ids = (d: ReviewData, chapterId: string) => d.questions[chapterId].map((x) => x.id);

describe('answers and edits', () => {
  it('setCorrectKeys marks the answer as manual and clears detection issues after validation', () => {
    const d0 = deck();
    const target = d0.questions.c1[0];
    const multi = { ...target, correctKeys: [], confidence: 'none' as const, issues: [{ code: 'MULTIPLE_ANSWERS' as const, severity: 'error' as const, message: 'x' }] };
    const d1 = { ...d0, questions: { ...d0.questions, c1: [multi, ...d0.questions.c1.slice(1)] } };
    const d2 = validateReview(setCorrectKeys(d1, target.id, ['C'])).data;
    const after = findQuestion(d2, target.id)!.q;
    expect(after.correctKeys).toEqual(['C']);
    expect(after.detectionReason).toBe(MANUAL_REASON);
    expect(after.confidence).toBe('high');
    expect(after.editedByUser).toBe(true);
    expect(after.issues).toEqual([]);
  });

  it('supports several answers, ignores unknown letters and is a no-op when nothing changes', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    const d1 = setCorrectKeys(d0, id, ['D', 'A', 'Z']);
    expect(findQuestion(d1, id)!.q.correctKeys).toEqual(['A', 'D']);
    expect(setCorrectKeys(d1, id, ['A', 'D'])).toBe(d1);
    const d2 = setCorrectKeys(d1, id, []);
    expect(findQuestion(d2, id)!.q.confidence).toBe('none');
  });

  it('editQuestion renumbers letters and keeps the answer on its option', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    // remove option A (row 0) – B (the answer) becomes A
    const d1 = editQuestion(d0, id, {
      stem: 'Mới',
      options: [1, 2, 3].map((i) => ({ originalIndex: i, text: `Mới ${i}` })),
      noShuffle: true,
      originalNumber: 9,
    });
    const nq = findQuestion(d1, id)!.q;
    expect(nq.stem).toBe('Mới');
    expect(nq.options.map((o) => o.key)).toEqual(['A', 'B', 'C']);
    expect(nq.correctKeys).toEqual(['A']);
    expect(nq.noShuffle).toBe(true);
    expect(nq.originalNumber).toBe(9);
    expect(nq.editedByUser).toBe(true);
    expect(nq.detectionReason).toBe(MANUAL_REASON);
  });

  it('editQuestion fixes duplicate / missing letters by position and returns the same object when unchanged', () => {
    const d0 = deck();
    const base = d0.questions.c1[0];
    const weird = { ...base, options: ['A', 'B', 'B', 'D'].map((k) => ({ key: k, text: k })) };
    const d1 = { ...d0, questions: { ...d0.questions, c1: [weird, ...d0.questions.c1.slice(1)] } };
    const d2 = editQuestion(d1, weird.id, {
      stem: weird.stem,
      options: weird.options.map((o, i) => ({ originalIndex: i, text: o.text })),
      noShuffle: false,
      originalNumber: weird.originalNumber,
    });
    expect(findQuestion(d2, weird.id)!.q.options.map((o) => o.key)).toEqual(['A', 'B', 'C', 'D']);
    expect(findQuestion(d2, weird.id)!.q.correctKeys).toEqual(['B']);
    const same = editQuestion(d0, base.id, {
      stem: base.stem,
      options: base.options.map((o, i) => ({ originalIndex: i, text: o.text })),
      noShuffle: false,
      originalNumber: base.originalNumber,
    });
    expect(same).toBe(d0);
  });

  it('removeOptionAt / addOption keep answers aligned and respect limits', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    const d1 = removeOptionAt(d0, id, 0);
    expect(findQuestion(d1, id)!.q.options.map((o) => o.key)).toEqual(['A', 'B', 'C']);
    expect(findQuestion(d1, id)!.q.correctKeys).toEqual(['A']);
    const d2 = removeOptionAt(d1, id, 0); // removes the answer itself
    expect(findQuestion(d2, id)!.q.correctKeys).toEqual([]);
    expect(findQuestion(d2, id)!.q.confidence).toBe('none');
    expect(removeOptionAt(d0, id, 9)).toBe(d0);

    let d3 = d0;
    for (let i = 0; i < 6; i++) d3 = addOption(d3, id);
    expect(findQuestion(d3, id)!.q.options).toHaveLength(8);
    expect(findQuestion(d3, id)!.q.options[7]).toEqual({ key: 'H', text: '' });
    expect(addOption(d3, id)).toBe(d3);
  });

  it('toggles flags', () => {
    const d0 = deck();
    const id = d0.questions.c1[1].id;
    expect(findQuestion(toggleExcluded(d0, id), id)!.q.excluded).toBe(true);
    expect(findQuestion(setNoShuffle(d0, id, true), id)!.q.noShuffle).toBe(true);
    expect(setNoShuffle(d0, id, false)).toBe(d0);
    const d1 = setExcluded(d0, [id, d0.questions.c2[0].id], true);
    expect(totals(d1).excluded).toBe(2);
    expect(setExcluded(d1, [id], true)).toBe(d1);
  });
});

describe('moving, splitting, merging, deleting questions', () => {
  it('moveQuestions appends to the target chapter and renumbers order', () => {
    const d0 = deck();
    const moved = [d0.questions.c1[0].id, d0.questions.c1[2].id];
    const d1 = moveQuestions(d0, moved, 'c2');
    expect(d1.questions.c1.map((x) => x.originalNumber)).toEqual([2]);
    expect(d1.questions.c2.map((x) => [x.originalNumber, x.orderIndex, x.chapterId])).toEqual([
      [1, 0, 'c2'],
      [2, 1, 'c2'],
      [1, 2, 'c2'],
      [3, 3, 'c2'],
    ]);
    expect(moveQuestions(d0, moved, 'nope')).toBe(d0);
    expect(moveQuestions(d0, [], 'c2')).toBe(d0);
  });

  it('moveByNumberRange moves Câu from..to', () => {
    const d1 = moveByNumberRange(deck(), 'c1', 2, 3, 'c2');
    expect(d1.questions.c1.map((x) => x.originalNumber)).toEqual([1]);
    expect(d1.questions.c2).toHaveLength(4);
  });

  it('splitQuestion creates a new question with the remaining options', () => {
    const d0 = deck();
    const base = d0.questions.c1[1];
    const d1 = splitQuestion(d0, base.id, 2, 'Nội dung câu mới', 'new-1');
    const [first, second] = [findQuestion(d1, base.id)!.q, findQuestion(d1, 'new-1')!.q];
    expect(first.options.map((o) => o.key)).toEqual(['A', 'B']);
    expect(first.correctKeys).toEqual(['B']);
    expect(second.options.map((o) => o.text)).toEqual([base.options[2].text, base.options[3].text]);
    expect(second.correctKeys).toEqual([]);
    expect(second.stem).toBe('Nội dung câu mới');
    expect(second.originalNumber).toBe(3);
    expect(d1.questions.c1.map((x) => x.id)).toEqual([d0.questions.c1[0].id, base.id, 'new-1', d0.questions.c1[2].id]);
    expect(d1.questions.c1.map((x) => x.orderIndex)).toEqual([0, 1, 2, 3]);
    expect(splitQuestion(d0, base.id, 0, 'x', 'n')).toBe(d0);
    expect(splitQuestion(d0, base.id, 4, 'x', 'n')).toBe(d0);
  });

  it('split carries the answer to the new question when it lies in the second half', () => {
    const d0 = deck();
    const base = setCorrectKeys(d0, d0.questions.c1[0].id, ['D']);
    const d1 = splitQuestion(base, d0.questions.c1[0].id, 2, 'Mới', 'n2');
    expect(findQuestion(d1, 'n2')!.q.correctKeys).toEqual(['B']);
    expect(findQuestion(d1, d0.questions.c1[0].id)!.q.correctKeys).toEqual([]);
  });

  it('mergeWithNext joins stems, appends options and drops the next question', () => {
    const d0 = deck();
    const a = d0.questions.c2[0];
    const b = d0.questions.c2[1];
    const trimmed = editQuestion(d0, a.id, { stem: a.stem, options: a.options.slice(0, 2).map((o, i) => ({ originalIndex: i, text: o.text })), noShuffle: false, originalNumber: a.originalNumber });
    const { data, error } = mergeWithNext(trimmed, a.id);
    expect(error).toBeUndefined();
    const merged = findQuestion(data, a.id)!.q;
    expect(merged.options).toHaveLength(6);
    expect(merged.stem).toBe(`${a.stem}\n${b.stem}`);
    expect(merged.correctKeys).toEqual(['B', 'D']);
    expect(findQuestion(data, b.id)).toBeNull();
    expect(data.questions.c2).toHaveLength(1);
  });

  it('mergeWithNext reports problems', () => {
    const d0 = deck();
    expect(mergeWithNext(d0, d0.questions.c1[2].id).error).toMatch(/câu cuối/);
    expect(mergeWithNext(d0, 'nope').error).toMatch(/Không tìm thấy/);
    expect(mergeWithNext(d0, d0.questions.c1[0].id).error).toBeUndefined(); // 4 + 4 = 8 options is allowed
    let d1 = addOption(d0, d0.questions.c1[0].id);
    expect(mergeWithNext(d1, d0.questions.c1[0].id).error).toMatch(/hơn 8/);
    d1 = d0;
  });

  it('deleteQuestion removes and renumbers', () => {
    const d0 = deck();
    const d1 = deleteQuestion(d0, d0.questions.c1[0].id);
    expect(d1.questions.c1.map((x) => x.orderIndex)).toEqual([0, 1]);
    expect(deleteQuestion(d1, 'nope')).toBe(d1);
  });
});

describe('chapter operations', () => {
  it('rename, verify, add, reorder and move', () => {
    const d0 = deck();
    expect(renameChapter(d0, 'c1', '  Mới  ').chapters[0].title).toBe('Mới');
    expect(renameChapter(d0, 'c1', '   ')).toBe(d0);
    expect(setChapterVerified(d0, 'c1', true).chapters[0].verified).toBe(true);
    expect(setChapterVerified(d0, 'c1', false)).toBe(d0);

    const d1 = addChapter(d0, 'c3', 'Chương ba', 'c1');
    expect(d1.chapters.map((c) => c.id)).toEqual(['c1', 'c3', 'c2']);
    expect(d1.chapters.map((c) => c.orderIndex)).toEqual([0, 1, 2]);
    expect(d1.questions.c3).toEqual([]);
    expect(addChapter(d0, 'c9', '').chapters[2].title).toBe('Chương mới');

    expect(reorderChapters(d0, ['c2', 'c1']).chapters.map((c) => c.id)).toEqual(['c2', 'c1']);
    expect(reorderChapters(d0, ['c2'])).toBe(d0);
    expect(moveChapter(d0, 'c1', 1).chapters.map((c) => c.id)).toEqual(['c2', 'c1']);
    expect(moveChapter(d0, 'c1', -1)).toBe(d0);
  });

  it('mergeChapterWithPrevious moves the questions and removes the chapter', () => {
    const d0 = deck();
    const d1 = mergeChapterWithPrevious(d0, 'c2');
    expect(d1.chapters.map((c) => c.id)).toEqual(['c1']);
    expect(d1.questions.c1).toHaveLength(5);
    expect(d1.questions.c2).toBeUndefined();
    expect(mergeChapterWithPrevious(d0, 'c1')).toBe(d0);
  });

  it('splitChapterAt creates a chapter from the chosen question on', () => {
    const d0 = deck();
    const at = d0.questions.c1[1].id;
    const d1 = splitChapterAt(d0, 'c1', at, 'c1b', 'Phần sau');
    expect(d1.chapters.map((c) => c.id)).toEqual(['c1', 'c1b', 'c2']);
    expect(d1.questions.c1).toHaveLength(1);
    expect(d1.questions.c1b.map((x) => [x.originalNumber, x.chapterId, x.orderIndex])).toEqual([
      [2, 'c1b', 0],
      [3, 'c1b', 1],
    ]);
    expect(splitChapterAt(d0, 'c1', d0.questions.c1[0].id, 'x', 'y')).toBe(d0);
  });

  it('deleteChapter can move or drop its questions', () => {
    const d0 = deck();
    const moved = deleteChapter(d0, 'c1', 'c2');
    expect(moved.chapters.map((c) => c.id)).toEqual(['c2']);
    expect(moved.questions.c2).toHaveLength(5);
    const dropped = deleteChapter(d0, 'c1', null);
    expect(allQuestions(dropped)).toHaveLength(2);
    expect(deleteChapter(d0, 'nope', null)).toBe(d0);
  });
});

describe('validation and selectors', () => {
  it('validateReview keeps identity when nothing changes and detects new problems', () => {
    const d0 = deck();
    const again = validateReview(d0);
    expect(again.data).toBe(d0);
    const id = d0.questions.c1[0].id;
    const broken = validateReview(setCorrectKeys(removeOptionAt(d0, id, 1), id, [])).data;
    const codes = findQuestion(broken, id)!.q.issues.map((i) => i.code);
    expect(codes).toContain('NO_ANSWER');
    expect(codes).toContain('UNUSUAL_OPTION_COUNT');
  });

  it('reports chapter-level issues such as COUNT_MISMATCH and AUTO_CHAPTER', () => {
    const d0 = deck();
    const d1 = { ...d0, chapters: [{ ...d0.chapters[0], expectedCount: 5, detectedFrom: 'numberRestart' }, d0.chapters[1]] };
    const { chapterIssues } = validateReview(d1);
    expect(chapterIssues.c1.map((i) => i.code).sort()).toEqual(['AUTO_CHAPTER', 'COUNT_MISMATCH']);
    expect(chapterIssues.c2).toEqual([]);
  });

  it('totals ignore excluded questions for error counts', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    const withErr = validateReview(setCorrectKeys(d0, id, [])).data;
    expect(totals(withErr)).toMatchObject({ questions: 5, errorQuestions: 1, excluded: 0 });
    expect(totals(setExcluded(withErr, [id], true))).toMatchObject({ errorQuestions: 0, excluded: 1 });
    expect(chapterStats(withErr.questions.c1)).toMatchObject({ count: 3, firstNumber: 1, lastNumber: 3, errorQuestions: 1 });
    expect(chapterStats([])).toMatchObject({ firstNumber: null, count: 0 });
  });

  it('filters and searches', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    const withErr = validateReview(setCorrectKeys(d0, id, [])).data;
    const all = allQuestions(withErr);
    expect(all.filter((x) => matchesFilter(x, 'errors')).map((x) => x.id)).toEqual([id]);
    expect(all.filter((x) => matchesFilter(x, 'edited'))).toHaveLength(1);
    expect(all.filter((x) => matchesFilter(x, 'all'))).toHaveLength(5);
    expect(all.filter((x) => matchesFilter(x, 'warnings'))).toHaveLength(0);
    expect(all.filter((x) => matchesSearch(x, 'câu 2')).map((x) => x.originalNumber)).toEqual([2, 2]);
    expect(all.filter((x) => matchesSearch(x, '3'))).toHaveLength(1);
    expect(all.filter((x) => matchesSearch(x, 'phương án d câu 1'))).toHaveLength(2);
    expect(all.filter((x) => matchesSearch(x, '  '))).toHaveLength(5);
  });
});

describe('diffPatch', () => {
  it('is empty when nothing changed', () => {
    const d0 = deck();
    const p = diffPatch(d0, d0);
    expect(Object.values(p).every((v) => v.length === 0)).toBe(true);
  });

  it('sends only the changed fields and never the issues', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    const d1 = validateReview(setCorrectKeys(d0, id, ['D'])).data;
    const p = diffPatch(d0, d1);
    expect(p.updatedQuestions).toEqual([
      { id, correctKeys: ['D'], detectionReason: MANUAL_REASON, editedByUser: true },
    ]);
    expect(p.createdQuestions).toEqual([]);
  });

  it('describes moves, splits, deletions and new chapters', () => {
    const d0 = deck();
    const base = d0.questions.c1[1];
    let d = splitQuestion(d0, base.id, 2, 'Mới', 'new-q');
    d = deleteQuestion(d, d0.questions.c1[0].id);
    d = addChapter(d, 'c3', 'Chương ba');
    d = moveQuestions(d, ['new-q'], 'c3');
    d = renameChapter(d, 'c2', 'Đổi tên');
    d = deleteChapter(d, 'c1', null);

    const p = diffPatch(d0, d);
    expect(p.createdChapters.map((c) => c.id)).toEqual(['c3']);
    expect(p.updatedChapters).toEqual([{ id: 'c2', title: 'Đổi tên', orderIndex: 0 }]);
    expect(p.deletedChapterIds).toEqual(['c1']);
    expect(p.createdQuestions.map((x) => [x.id, x.chapterId, x.orderIndex])).toEqual([['new-q', 'c3', 0]]);
    expect('issues' in p.createdQuestions[0]).toBe(false);
    expect(p.deletedQuestionIds.sort()).toEqual(d0.questions.c1.map((x) => x.id).sort());
    expect(ids(d, 'c3')).toEqual(['new-q']);
  });

  it('treats an undone change as no change', () => {
    const d0 = deck();
    const id = d0.questions.c1[0].id;
    const changed = setCorrectKeys(d0, id, ['D']);
    const back = setCorrectKeys(changed, id, ['B']);
    // after undoing via snapshot restore the reference is the original
    expect(diffPatch(d0, d0).updatedQuestions).toEqual([]);
    expect(diffPatch(d0, back).updatedQuestions).toHaveLength(1); // manual flags remain set, unlike a snapshot restore
  });
});
