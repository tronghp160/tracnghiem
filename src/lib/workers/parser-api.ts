// Shared, dependency-free types between the parser Web Worker and the UI.
import type { MarkingHint, ParseResult, ParseStage } from '@/lib/parser';

export interface WorkerFileInput {
  name: string;
  size: number;
  buffer: ArrayBuffer;
}

export interface WorkerOptions {
  markingHint: MarkingHint;
  chapterMode: 'auto' | 'perFile' | 'none';
}

export interface ProgressInfo {
  fileIndex: number;
  fileCount: number;
  fileName: string;
  stage: ParseStage | 'merge';
}

export interface ParsedFileInfo {
  name: string;
  size: number;
  questionCount: number;
}

export type WorkerResponse =
  | { ok: true; result: ParseResult; files: ParsedFileInfo[] }
  | { ok: false; code: string; message: string };

export const STAGE_TEXT: Record<ProgressInfo['stage'], string> = {
  unzip: 'Đang giải nén…',
  format: 'Đang đọc định dạng…',
  structure: 'Đang tách chương và câu hỏi…',
  detect: 'Đang nhận diện đáp án…',
  validate: 'Đang kiểm tra…',
  merge: 'Đang gộp kết quả…',
};

const STAGE_FRACTION: Record<ProgressInfo['stage'], number> = {
  unzip: 0.05,
  format: 0.3,
  structure: 0.65,
  detect: 0.8,
  validate: 0.92,
  merge: 0.98,
};

/** 0..100 for a progress bar. */
export function progressPercent(p: ProgressInfo): number {
  const per = 1 / Math.max(1, p.fileCount);
  if (p.stage === 'merge') return 98;
  return Math.min(97, Math.round((p.fileIndex * per + STAGE_FRACTION[p.stage] * per) * 100));
}

export function progressText(p: ProgressInfo): string {
  const base = STAGE_TEXT[p.stage];
  return p.fileCount > 1 ? `File ${p.fileIndex + 1}/${p.fileCount} · ${base}` : base;
}

export interface ParserWorkerApi {
  parseFiles(
    files: WorkerFileInput[],
    options: WorkerOptions,
    onProgress: (p: ProgressInfo) => void,
  ): Promise<WorkerResponse>;
  parseText(text: string, fileName: string, options: WorkerOptions): Promise<WorkerResponse>;
  reparse(options: WorkerOptions, onProgress: (p: ProgressInfo) => void): Promise<WorkerResponse>;
}
