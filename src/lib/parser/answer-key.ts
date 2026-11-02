// Answer keys: "Đáp án chương 1: 1-A 2-C 3-B…" blocks or tables, looked up by question number.
import {
  ANSWER_KEY_HEADER,
  ANSWER_KEY_PREFIX,
  extractKeyPairs,
  type KeyPair,
} from './patterns';
import type { KeyBlock, RawChapter } from './raw';

export type KeyLine =
  | { kind: 'header'; hint?: string }
  | { kind: 'pairs'; pairs: KeyPair[]; hint?: string };

/**
 * Decides whether a line belongs to an answer key.
 * - header only ("Đáp án", "Bảng đáp án chương 2") → starts key mode
 * - "Đáp án chương 1: 1-A 2-C" (prefix + ≥ 1 pair) → key line
 * - ≥ 5 clean pairs on a line → key line
 * - while in key mode any clean line with ≥ 1 pair is a key line
 */
export function classifyKeyLine(text: string, inKeyMode: boolean): KeyLine | null {
  const t = text.trim();
  if (t === '') return null;
  const prefix = ANSWER_KEY_PREFIX.exec(t);
  const hasPrefix = prefix !== null && /đáp án/iu.test(prefix[0]);
  const hint = hasPrefix && prefix ? prefix[1] : undefined;

  if (ANSWER_KEY_HEADER.test(t)) return { kind: 'header', hint };

  const body = hasPrefix && prefix ? t.slice(prefix[0].length) : t;
  const { pairs, residual } = extractKeyPairs(body);
  if (pairs.length === 0 || residual !== '') return null;
  if (hasPrefix && pairs.length >= 1) return { kind: 'pairs', pairs, hint };
  if (inKeyMode && pairs.length >= 1) return { kind: 'pairs', pairs, hint };
  if (pairs.length >= 5) return { kind: 'pairs', pairs, hint };
  return null;
}

/** Finds the chapter an explicit "chương N" hint points at. */
function chapterIndexForHint(chapters: RawChapter[], hint: string): number {
  const h = hint.replace(/[.:]+$/, '').toLowerCase();
  return chapters.findIndex((c) =>
    new RegExp(`^\\s*(?:chương|chuong|phần|phan|bài|bai)\\s+${h}(?![\\p{L}\\p{N}])`, 'iu').test(c.title),
  );
}

export type KeyLookup = (chapterIndex: number, number: number | null) => string | undefined;

/** Builds `lookup(chapterIndex, questionNumber)`: own chapter first, else a number that is unambiguous. */
export function buildKeyLookup(chapters: RawChapter[], blocks: KeyBlock[]): KeyLookup {
  const perChapter = new Map<number, Map<number, string>>();
  const everywhere = new Map<number, Set<string>>();

  for (const b of blocks) {
    let idx = b.chapter ? chapters.indexOf(b.chapter) : -1;
    if (b.hint) {
      const byHint = chapterIndexForHint(chapters, b.hint);
      if (byHint >= 0) idx = byHint;
    }
    let map = perChapter.get(idx);
    if (!map) perChapter.set(idx, (map = new Map()));
    for (const p of b.pairs) {
      map.set(p.number, p.letter);
      let set = everywhere.get(p.number);
      if (!set) everywhere.set(p.number, (set = new Set()));
      set.add(`${idx}:${p.letter}`);
    }
  }

  return (chapterIndex, number) => {
    if (number === null) return undefined;
    const own = perChapter.get(chapterIndex)?.get(number);
    if (own) return own;
    const all = everywhere.get(number);
    if (all && all.size === 1) {
      const only = [...all][0];
      return only.slice(only.indexOf(':') + 1);
    }
    return undefined;
  };
}
