// Helpers for integration tests that run against an in-memory PGlite database.
import { randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import { runMigrations } from '@/lib/db/migrate';
import { user } from '@/lib/db/schema';
import type { ParseResult, ParsedChapter } from '@/lib/parser';
import type { CreateDraftInput } from '@/lib/validation/deck';

export async function setupTestDb() {
  await runMigrations();
}

export async function makeUser(email = `u${randomUUID().slice(0, 8)}@test.dev`): Promise<string> {
  const id = randomUUID().replace(/-/g, '');
  await db.insert(user).values({ id, name: 'Test User', email, emailVerified: true });
  return id;
}

export function fakeChapter(index: number, count: number, startNumber = 1, titlePrefix = 'Chương') {
  return {
    chapterIndex: index,
    title: `${titlePrefix} ${index + 1}`,
    detectedFrom: 'heading' as const,
    expectedCount: null,
    questions: Array.from({ length: count }, (_, i) => {
      const n = startNumber + i;
      return {
        originalNumber: n,
        stem: `Nội dung câu hỏi số ${n} của ${titlePrefix} ${index + 1} dài đủ để so sánh`,
        options: ['A', 'B', 'C', 'D'].map((k) => ({ key: k, text: `Phương án ${k} của câu ${n}` })),
        correctKeys: ['B'],
        noShuffle: false,
        confidence: 'high' as const,
        detectionReason: 'B được tô nền vàng',
        issues: [],
        source: {
          lines: [{ segments: [{ text: `Câu ${n}`, fmt: { bold: true } }] }],
        },
        sourceFile: 'test.docx',
      };
    }),
  };
}

export function draftInput(over: Partial<CreateDraftInput> = {}): CreateDraftInput {
  const chapters = over.chapters ?? [fakeChapter(0, 3)];
  const total = chapters.reduce((n, c) => n + c.questions.length, 0);
  return {
    title: 'Bộ đề thử',
    subject: 'Triết học Mác–Lênin',
    sourceFiles: [{ name: 'test.docx', size: 1234, questionCount: total }],
    parseSummary: {
      totalQuestions: total,
      totalChapters: chapters.length,
      markingMethod: { feature: 'highlight', value: 'yellow', coverage: 1, label: 'tô nền (highlight) màu vàng' },
      issueCounts: {},
      durationMs: 42,
      warnings: [],
    },
    totalQuestions: total,
    chapters,
    final: true,
    forReplace: false,
    ...over,
  };
}

/** Converts a client-side ParseResult into the batch shape sent to the server. */
export function toBatch(chapters: ParsedChapter[]) {
  return chapters.map((c, i) => ({
    chapterIndex: i,
    title: c.title,
    detectedFrom: c.detectedFrom,
    expectedCount: c.expectedCount,
    questions: c.questions.map((q) => ({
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
    })),
  }));
}

export type { ParseResult };
