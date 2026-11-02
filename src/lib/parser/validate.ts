// Validation: turns the parsed structure into Issues the user sees in the review screen.
// `revalidate` is pure and has no dependency on docx → usable on the client and on the server.
import { MANUAL_REASON } from './constants';
import { looksLegacyEncoded, normalizeForCompare } from './normalize';
import type { Issue, IssueCode, ParsedChapter, ParsedQuestion } from './types';

/** Issues decided while reading the file; they survive `revalidate` (unless the user set the answer by hand). */
const DETECTION_CODES = new Set<IssueCode>([
  'MULTIPLE_ANSWERS',
  'ANSWER_KEY_CONFLICT',
  'MULTI_ANSWER_PICKED',
]);

const LETTERS = 'ABCDEFGH';

function issue(code: IssueCode, severity: Issue['severity'], message: string, data?: Record<string, unknown>): Issue {
  return data ? { code, severity, message, data } : { code, severity, message };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mostCommon(values: number[]): number | null {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: number | null = null;
  let bestN = 0;
  for (const [v, n] of counts) {
    if (n > bestN || (n === bestN && best !== null && v > best)) {
      best = v;
      bestN = n;
    }
  }
  return best;
}

function questionIssues(q: ParsedQuestion, commonOptionCount: number | null): Issue[] {
  const out: Issue[] = [];
  const manual = q.detectionReason === MANUAL_REASON;

  // detection-time issues are kept, except when the user fixed the answer by hand
  for (const i of q.issues) {
    if (!DETECTION_CODES.has(i.code)) continue;
    if (manual) continue;
    if (i.code === 'MULTIPLE_ANSWERS' && q.correctKeys.length > 0) continue;
    out.push(i);
  }

  if (q.stem.trim() === '') out.push(issue('EMPTY_STEM', 'error', 'Câu hỏi không có nội dung'));

  const n = q.options.length;
  if (n < 2) out.push(issue('TOO_FEW_OPTIONS', 'error', `Câu này chỉ có ${n} phương án`, { count: n }));
  else if (commonOptionCount !== null && n !== commonOptionCount) {
    out.push(
      issue('UNUSUAL_OPTION_COUNT', 'warning', `Câu này có ${n} phương án (các câu khác có ${commonOptionCount})`, {
        count: n,
        common: commonOptionCount,
      }),
    );
  }

  // duplicated / missing letters
  const seen = new Map<string, number>();
  for (const o of q.options) seen.set(o.key, (seen.get(o.key) ?? 0) + 1);
  const dups = [...seen.entries()].filter(([, c]) => c > 1).map(([k]) => k);
  for (const k of dups) {
    out.push(
      issue('DUPLICATE_OPTION_LETTER', 'error', `Có ${seen.get(k)} phương án cùng là ${k} — có thể 2 câu bị dính nhau`, {
        key: k,
      }),
    );
  }
  const keys = [...seen.keys()].filter((k) => LETTERS.includes(k));
  if (keys.length > 0) {
    const max = Math.max(...keys.map((k) => LETTERS.indexOf(k)));
    const missing: string[] = [];
    for (let i = 0; i < max; i++) if (!seen.has(LETTERS[i])) missing.push(LETTERS[i]);
    if (missing.length > 0) {
      out.push(
        issue(
          'MISSING_OPTION_LETTER',
          'warning',
          `Thiếu phương án ${missing.join(', ')} — có thể bị dính vào phương án khác`,
          { missing },
        ),
      );
    }
  }

  // an option much longer than the others that looks like it swallowed the next question
  if (n >= 2) {
    const lengths = q.options.map((o) => o.text.length);
    const med = median(lengths);
    const suspect = q.options.find(
      (o) => med > 0 && o.text.length > 3 * med && o.text.length > 40 && (o.text.includes('?') || o.text.includes('\n')),
    );
    if (suspect) {
      out.push(
        issue('LONG_OPTION_SUSPECT', 'warning', 'Phương án dài bất thường — có thể đã dính nội dung câu sau', {
          key: suspect.key,
        }),
      );
    }
  }

  if (looksLegacyEncoded([q.stem, ...q.options.map((o) => o.text)].join(' '))) {
    out.push(issue('ENCODING_SUSPECT', 'warning', 'Chữ có thể bị lỗi font'));
  }

  const validKeys = q.correctKeys.filter((k) => q.options.some((o) => o.key === k));
  if (validKeys.length === 0) {
    out.push(issue('NO_ANSWER', 'error', 'Không tìm thấy đáp án được đánh dấu'));
  } else if (q.confidence === 'low') {
    out.push(issue('LOW_CONFIDENCE', 'warning', 'Đáp án nhận diện chưa chắc chắn'));
  }
  return out;
}

function chapterNumberIssues(ch: ParsedChapter): Map<ParsedQuestion, Issue[]> {
  const map = new Map<ParsedQuestion, Issue[]>();
  const add = (q: ParsedQuestion, i: Issue) => {
    const list = map.get(q);
    if (list) list.push(i);
    else map.set(q, [i]);
  };
  let prev: ParsedQuestion | null = null;
  for (const q of ch.questions) {
    if (q.originalNumber === null) continue;
    if (prev && prev.originalNumber !== null) {
      const p = prev.originalNumber;
      const c = q.originalNumber;
      if (c === p) {
        add(q, issue('NUMBER_DUPLICATE', 'warning', `Có 2 câu cùng số ${c}`, { number: c }));
      } else if (c > p + 1) {
        add(q, issue('NUMBER_GAP', 'warning', `Sau Câu ${p} là Câu ${c} — có thể thiếu Câu ${p + 1}`, { from: p, to: c }));
      } else if (c < p) {
        if (c === 1) {
          add(
            q,
            issue('NUMBER_RESTART', 'warning', 'Số câu bắt đầu lại từ 1 — có thể đây là chương mới.', {
              from: p,
              to: c,
            }),
          );
        } else {
          add(q, issue('NUMBER_RESTART', 'warning', `Số câu quay lại ${c} sau Câu ${p} — thứ tự có thể bị đảo`, { from: p, to: c }));
        }
      }
    }
    prev = q;
  }
  return map;
}

/**
 * Recomputes every derived Issue (answers, option letters, numbering, duplicates, chapter counts).
 * Pure: returns new chapter/question objects, the input is left untouched.
 */
export function revalidate(chapters: ParsedChapter[]): ParsedChapter[] {
  // duplicates across the whole deck
  const firstSeen = new Map<string, { number: number | null; chapter: string }>();

  return chapters.map((ch) => {
    const common = mostCommon(ch.questions.map((q) => q.options.length).filter((n) => n >= 2));
    const numberIssues = chapterNumberIssues(ch);

    const questions = ch.questions.map((q) => {
      const issues = questionIssues(q, common);
      const extra = numberIssues.get(q);
      if (extra) issues.push(...extra);

      const key = normalizeForCompare(q.stem);
      if (key.length >= 12) {
        const first = firstSeen.get(key);
        if (first) {
          issues.push(
            issue(
              'DUPLICATE_QUESTION',
              'info',
              `Trùng với Câu ${first.number ?? '?'} ở ${first.chapter}`,
              { number: first.number, chapter: first.chapter },
            ),
          );
        } else {
          firstSeen.set(key, { number: q.originalNumber, chapter: ch.title });
        }
      }
      return { ...q, issues };
    });

    // chapter-level issues: keep the informational ones from parsing, recompute the count check
    const chapterIssues = ch.issues.filter((i) => i.code !== 'COUNT_MISMATCH');
    if (ch.expectedCount !== null && ch.expectedCount !== questions.length) {
      chapterIssues.push(
        issue('COUNT_MISMATCH', 'warning', `Tiêu đề ghi ${ch.expectedCount} câu nhưng đọc được ${questions.length} câu`, {
          expected: ch.expectedCount,
          actual: questions.length,
        }),
      );
    }
    return { ...ch, questions, issues: chapterIssues };
  });
}

export function countIssues(chapters: ParsedChapter[]): Partial<Record<IssueCode, number>> {
  const counts: Partial<Record<IssueCode, number>> = {};
  const bump = (i: Issue) => {
    counts[i.code] = (counts[i.code] ?? 0) + 1;
  };
  for (const ch of chapters) {
    ch.issues.forEach(bump);
    for (const q of ch.questions) q.issues.forEach(bump);
  }
  return counts;
}

export interface IssueTotals {
  errors: number;
  warnings: number;
  /** questions that have at least one error / warning */
  questionsWithErrors: number;
  questionsWithWarnings: number;
}

export function issueTotals(chapters: ParsedChapter[]): IssueTotals {
  const t: IssueTotals = { errors: 0, warnings: 0, questionsWithErrors: 0, questionsWithWarnings: 0 };
  for (const ch of chapters) {
    for (const i of ch.issues) {
      if (i.severity === 'error') t.errors++;
      else if (i.severity === 'warning') t.warnings++;
    }
    for (const q of ch.questions) {
      const e = q.issues.filter((i) => i.severity === 'error').length;
      const w = q.issues.filter((i) => i.severity === 'warning').length;
      t.errors += e;
      t.warnings += w;
      if (e > 0) t.questionsWithErrors++;
      else if (w > 0) t.questionsWithWarnings++;
    }
  }
  return t;
}
