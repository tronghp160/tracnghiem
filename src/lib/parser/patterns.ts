// All regular expressions used by the parser live here.
// They run on text that was already normalised (NFC, exotic spaces replaced).

const LETTER_OR_DIGIT_AHEAD = '(?![\\p{L}\\p{N}])';

/**
 * Chapter / part heading. The roman numeral must be written in capitals (checked in code,
 * because the `i` flag would make "bài viết" look like "Bài VI").
 */
export const CHAPTER = new RegExp(
  `^\\s*(chương|chuong|phần|phan|bài|bai|chủ đề|chu de|chuyên đề|chuyen de|module|học phần|hoc phan)\\s+([0-9]{1,3}|[IVXLCivxlc]{1,6})${LETTER_OR_DIGIT_AHEAD}[\\s.:\\-–—]*(.*)$`,
  'iu',
);
/** "(30 câu)", "- 45 câu hỏi" inside a chapter title. */
export const EXPECTED_COUNT = /\(?\s*(\d{1,4})\s*câu(\s*hỏi)?\s*\)?/iu;
/** A bare chapter prefix with nothing after it, e.g. "Chương 1" (title continues on next line). */
export const CHAPTER_PREFIX_ONLY = new RegExp(
  `^\\s*(chương|chuong|phần|phan|bài|bai|chủ đề|chu de|chuyên đề|chuyen de|module|học phần|hoc phan)\\s+([0-9]{1,3}|[IVXLC]{1,6})\\s*[.:\\-–—]?\\s*$`,
  'iu',
);

// ----- questions -----
export const QUESTION_A =
  /^\s*(câu hỏi|câu|cau|question|q)\s*(\d{1,4})(?![\p{N}])\s*[.:)\-–—]?\s*(.*)$/isu;
export const QUESTION_B = /^\s*(\d{1,4})\s*[.)]\s+(.*)$/su;

// ----- options -----
export const OPTION = /^\s*([A-Fa-f])\s*[.)/:]\s*(.*)$/su;
/** Marker symbol standing in front of an option label: "*A. ..." / "✓ B. ..." */
export const LEADING_SYMBOL = /^\s*([*✓✔√])\s*(?=[A-Fa-f]\s*[.)/:])/u;
/** Marker at the end of / right after the label of an option. */
export const TRAILING_SYMBOL = /(?:\s*[*✓✔√]\s*|\s*\(\s*(?:x|đ|đúng)\s*\)\s*)$/iu;
export const AFTER_LABEL_SYMBOL = /^\s*[*✓✔√]\s*/u;

// ----- explicit answer lines / answer keys -----
export const ANSWER_LINE = new RegExp(
  `^\\s*(?:(?:đáp án|dap an|answer|ans|key)(?:\\s*đúng)?(?:\\s+là)?\\s*[:\\-–=]?|(?:đ\\/a|đa|d\\/a)\\s*[:\\-–=])\\s*(.*)$`,
  'iu',
);
/** Letters allowed after "Đáp án:" e.g. "B", "B, D", "A và C", "(C)". */
export const ANSWER_LETTERS = new RegExp(
  `^\\(?\\s*([A-Fa-f])\\s*\\)?(?:\\s*(?:,|;|\\+|và|and|&|\\/)\\s*\\(?\\s*([A-Fa-f])\\s*\\)?)*${LETTER_OR_DIGIT_AHEAD}`,
  'iu',
);
export const ANSWER_KEY_HEADER =
  /^\s*(?:bảng\s+)?đáp án(?:\s+(?:chương|phần|bài)\s+\S+)?\s*:?\s*$/iu;
export const ANSWER_KEY_PREFIX = /^\s*(?:bảng\s+)?đáp án(?:\s+(?:chương|phần|bài)\s+(\S+?))?\s*:?\s*/iu;
export const ANSWER_KEY_PAIR = new RegExp(
  `(?:câu\\s*)?(\\d{1,4})\\s*[.\\-:)–]?\\s*([A-Fa-f])${LETTER_OR_DIGIT_AHEAD}`,
  'giu',
);

// ----- no-shuffle options -----
export const NO_SHUFFLE =
  /(cả|tất cả|cả hai|cả ba).{0,25}(đều|trên|đúng|sai)|(đáp án|phương án|ý)\s+(trên|[A-F]\s*(và|,)\s*[A-F])|\b[A-F]\s*(và|,|\+)\s*[A-F]\b.{0,10}(đúng|sai)|không (có )?(đáp án|phương án) nào/iu;

const ROMAN_UPPER = /^[IVXLC]+$/;

/** Result of testing a text against the chapter heading pattern. */
export interface ChapterMatch {
  prefix: string; // "Chương"
  number: string; // "1" | "II"
  rest: string; // text after the number
}

export function matchChapter(text: string): ChapterMatch | null {
  const m = CHAPTER.exec(text);
  if (!m) return null;
  const num = m[2];
  if (/[A-Za-z]/.test(num) && !ROMAN_UPPER.test(num)) return null; // lower-case roman → not a heading
  return { prefix: m[1], number: num, rest: m[3] ?? '' };
}

/** Extracts the letters following "Đáp án:" → ['B'] / ['B','D']; null when the remainder isn't letters. */
export function parseAnswerLetters(remainder: string): string[] | null {
  const trimmed = remainder.trim();
  const m = ANSWER_LETTERS.exec(trimmed);
  if (!m) return null;
  const letters = new Set<string>();
  for (const tok of trimmed.slice(0, m[0].length).split(/\s*(?:,|;|\+|và|and|&|\/)\s*/iu)) {
    const t = tok.replace(/[()\s]/g, '');
    if (/^[A-Fa-f]$/.test(t)) letters.add(t.toUpperCase());
  }
  return letters.size > 0 ? [...letters] : null;
}

export interface KeyPair {
  number: number;
  letter: string;
}

/** Returns all "12-C" style pairs in a text and the residual text with pairs/separators removed. */
export function extractKeyPairs(text: string): { pairs: KeyPair[]; residual: string } {
  const pairs: KeyPair[] = [];
  const re = new RegExp(ANSWER_KEY_PAIR.source, ANSWER_KEY_PAIR.flags);
  const residual = text
    .replace(re, (_m, n: string, l: string) => {
      pairs.push({ number: Number(n), letter: l.toUpperCase() });
      return ' ';
    })
    .replace(/[\s,;|:.\-–—()/]+/g, ' ')
    .trim();
  return { pairs, residual };
}
