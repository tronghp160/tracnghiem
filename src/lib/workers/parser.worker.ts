// Runs the (CPU heavy) docx parser off the main thread. Uses @xmldom/xmldom, so no DOM is needed.
import * as Comlink from 'comlink';
import {
  ParseError,
  mergeResults,
  readDocxLines,
  readPdfLines,
  reparse,
  textToLines,
  withPdfWarning,
  type Line,
  type ParseResult,
} from '@/lib/parser';
import type {
  ParsedFileInfo,
  ParserWorkerApi,
  ProgressInfo,
  WorkerFileInput,
  WorkerOptions,
  WorkerResponse,
} from './parser-api';

interface CachedSource {
  name: string;
  size: number;
  kind: 'docx' | 'pdf' | 'text';
  lines: Line[];
}

// Lines of the last import are cached so changing the marking hint doesn't re-read the files.
let cache: CachedSource[] = [];

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function failure(err: unknown): WorkerResponse {
  if (err instanceof ParseError) return { ok: false, code: err.code, message: err.message };
  const message = err instanceof Error ? err.message : String(err);
  return { ok: false, code: 'UNKNOWN', message: `Không đọc được file: ${message}` };
}

function parseCached(
  options: WorkerOptions,
  onProgress?: (p: ProgressInfo) => void,
): WorkerResponse {
  const results: { fileName: string; result: ParseResult }[] = cache.map((src, i) => {
    const result = reparse(
      src.lines,
      {
        fileName: src.name,
        markingHint: options.markingHint,
        // a single file is always parsed in "auto" unless the user asked for "none"
        chapterMode: cache.length > 1 ? (options.chapterMode === 'perFile' ? 'perFile' : 'auto') : options.chapterMode,
      },
      (stage) =>
        onProgress?.({ fileIndex: i, fileCount: cache.length, fileName: src.name, stage }),
    );
    return { fileName: src.name, result: src.kind === 'pdf' ? withPdfWarning(result) : result };
  });

  const files: ParsedFileInfo[] = cache.map((src, i) => ({
    name: src.name,
    size: src.size,
    questionCount: results[i].result.summary.totalQuestions,
  }));

  if (results.length === 1 && options.chapterMode !== 'perFile') {
    return { ok: true, result: results[0].result, files };
  }
  onProgress?.({ fileIndex: cache.length - 1, fileCount: cache.length, fileName: '', stage: 'merge' });
  const mode = results.length === 1 ? 'auto' : options.chapterMode;
  return { ok: true, result: mergeResults(results, mode), files };
}

const api: ParserWorkerApi = {
  async parseFiles(files: WorkerFileInput[], options, onProgress) {
    try {
      cache = [];
      for (const [i, f] of files.entries()) {
        const isPdf = f.name.toLowerCase().endsWith('.pdf');
        let lines: Line[];
        if (isPdf) {
          onProgress({ fileIndex: i, fileCount: files.length, fileName: f.name, stage: 'format' });
          lines = (await readPdfLines(f.buffer)).lines;
        } else {
          lines = await readDocxLines(f.buffer, (stage) =>
            onProgress({ fileIndex: i, fileCount: files.length, fileName: f.name, stage }),
          );
        }
        if (lines.length === 0) {
          throw new ParseError('EMPTY', `File "${f.name}" không có nội dung văn bản nào để đọc.`);
        }
        cache.push({ name: f.name, size: f.size, kind: isPdf ? 'pdf' : 'docx', lines });
        await tick(); // let progress messages through
      }
      return parseCached(options, onProgress);
    } catch (err) {
      return failure(err);
    }
  },

  async parseText(text, fileName, options) {
    try {
      const lines = textToLines(text);
      if (lines.length === 0) throw new ParseError('EMPTY', 'Bạn chưa dán nội dung nào.');
      cache = [{ name: fileName, size: text.length, kind: 'text', lines }];
      return parseCached(options);
    } catch (err) {
      return failure(err);
    }
  },

  async reparse(options, onProgress) {
    try {
      if (cache.length === 0) throw new ParseError('EMPTY', 'Chưa có file nào để đọc lại.');
      return parseCached(options, onProgress);
    } catch (err) {
      return failure(err);
    }
  },
};

Comlink.expose(api);
