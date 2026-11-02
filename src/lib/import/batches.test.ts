import { describe, expect, it } from 'vitest';
import type { ParsedChapter, ParsedQuestion } from '@/lib/parser';
import { buildBatches, countBatchQuestions } from './batches';

function q(n: number, stemLen = 20): ParsedQuestion {
  return {
    tempId: `q${n}`,
    originalNumber: n,
    stem: 'x'.repeat(stemLen),
    options: ['A', 'B'].map((k) => ({ key: k, text: k, features: { bold: 1 }, featureValues: {} })),
    correctKeys: ['A'],
    confidence: 'high',
    detectionReason: '',
    issues: [],
    noShuffle: false,
    source: { lines: [] },
    sourceFile: 'f',
  };
}

const chapter = (title: string, n: number, start = 1, expectedCount: number | null = null): ParsedChapter => ({
  tempId: title,
  title,
  detectedFrom: 'heading',
  expectedCount,
  questions: Array.from({ length: n }, (_, i) => q(start + i)),
  issues: [],
});

describe('buildBatches', () => {
  it('keeps a small deck in one batch and strips parser-only fields', () => {
    const batches = buildBatches([chapter('A', 3), chapter('B', 2)]);
    expect(batches).toHaveLength(1);
    expect(batches[0].map((c) => [c.chapterIndex, c.questions.length])).toEqual([[0, 3], [1, 2]]);
    expect(batches[0][0].questions[0].options[0]).toEqual({ key: 'A', text: 'A' });
  });

  it('splits by question count and continues a chapter by index in the next batch', () => {
    const batches = buildBatches([chapter('A', 5), chapter('B', 3)], { maxQuestions: 4 });
    expect(batches.map(countBatchQuestions)).toEqual([4, 4]);
    expect(batches[0].map((c) => [c.chapterIndex, c.questions.length])).toEqual([[0, 4]]);
    expect(batches[1].map((c) => [c.chapterIndex, c.questions.length])).toEqual([[0, 1], [1, 3]]);
    expect(batches[1][0].title).toBe('A');
  });

  it('splits by payload size', () => {
    const big = chapter('A', 4);
    big.questions.forEach((x) => (x.stem = 'y'.repeat(1000)));
    const batches = buildBatches([big], { maxBytes: 2500, maxQuestions: 300 });
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.reduce((n, b) => n + countBatchQuestions(b), 0)).toBe(4);
  });

  it('never drops chapters, even empty ones', () => {
    const batches = buildBatches([chapter('Rỗng', 0, 1, 5), chapter('B', 2)]);
    expect(batches[0].map((c) => c.title)).toEqual(['Rỗng', 'B']);
    expect(batches[0][0].expectedCount).toBe(5);
  });

  it('returns no batches for no chapters', () => {
    expect(buildBatches([])).toEqual([]);
  });
});
