import type { ParsedChapter, ParsedQuestion } from '@/lib/parser';
import type { ChapterBatchInput, QuestionInput } from '@/lib/validation/deck';

export const MAX_BATCH_QUESTIONS = 300;
export const MAX_BATCH_BYTES = 3_000_000;

export function toQuestionInput(q: ParsedQuestion): QuestionInput {
  return {
    originalNumber: q.originalNumber,
    stem: q.stem,
    options: q.options.map((o) => ({ key: o.key, text: o.text })),
    correctKeys: q.correctKeys,
    noShuffle: q.noShuffle,
    confidence: q.confidence,
    detectionReason: q.detectionReason,
    issues: q.issues,
    source: q.source,
    sourceFile: q.sourceFile,
  };
}

/**
 * Splits parsed chapters into upload batches of at most `maxQuestions` questions and roughly
 * `maxBytes` of JSON, keeping order. A chapter may be spread over several batches (the server
 * continues a chapter by `chapterIndex`). Chapters without questions still get an entry.
 */
export function buildBatches(
  chapters: ParsedChapter[],
  limits: { maxQuestions?: number; maxBytes?: number } = {},
): ChapterBatchInput[][] {
  const maxQuestions = limits.maxQuestions ?? MAX_BATCH_QUESTIONS;
  const maxBytes = limits.maxBytes ?? MAX_BATCH_BYTES;

  const batches: ChapterBatchInput[][] = [];
  let current: ChapterBatchInput[] = [];
  let count = 0;
  let bytes = 0;

  const flush = () => {
    if (current.length > 0) batches.push(current);
    current = [];
    count = 0;
    bytes = 0;
  };

  chapters.forEach((ch, chapterIndex) => {
    const header = (): ChapterBatchInput => ({
      chapterIndex,
      title: ch.title,
      detectedFrom: ch.detectedFrom,
      expectedCount: ch.expectedCount,
      questions: [],
    });
    let entry = header();
    current.push(entry);
    if (ch.questions.length === 0) return;

    for (const q of ch.questions) {
      const input = toQuestionInput(q);
      const size = JSON.stringify(input).length;
      if (count > 0 && (count >= maxQuestions || bytes + size > maxBytes)) {
        // drop an empty entry for this chapter in the batch we are closing
        if (entry.questions.length === 0) current.pop();
        flush();
        entry = header();
        current.push(entry);
      }
      entry.questions.push(input);
      count++;
      bytes += size;
    }
  });
  flush();
  return batches;
}

export function countBatchQuestions(batch: ChapterBatchInput[]): number {
  return batch.reduce((n, c) => n + c.questions.length, 0);
}
