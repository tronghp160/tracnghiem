import { describe, expect, it } from 'vitest';
import {
  MANUAL_REASON,
  countIssues,
  issueTotals,
  revalidate,
  type ParsedChapter,
  type ParsedOption,
  type ParsedQuestion,
} from '../index';

function opt(key: string, text = `Phương án ${key}`): ParsedOption {
  return { key, text, features: {}, featureValues: {} };
}

function q(n: number | null, over: Partial<ParsedQuestion> = {}): ParsedQuestion {
  return {
    tempId: `q${n}-${Math.random()}`,
    originalNumber: n,
    stem: `Nội dung câu hỏi số ${n} có đủ dài để so sánh`,
    options: ['A', 'B', 'C', 'D'].map((k) => opt(k)),
    correctKeys: ['B'],
    confidence: 'high',
    detectionReason: 'x',
    issues: [],
    noShuffle: false,
    source: { lines: [] },
    sourceFile: 'f.docx',
    ...over,
  };
}

function ch(questions: ParsedQuestion[], over: Partial<ParsedChapter> = {}): ParsedChapter {
  return { tempId: 'c', title: 'Chương 1', detectedFrom: 'heading', expectedCount: null, questions, issues: [], ...over };
}

const codesOf = (c: ParsedChapter[], i = 0, j = 0) => c[i].questions[j].issues.map((x) => x.code);

describe('revalidate – per question', () => {
  it('returns no issues for a clean question', () => {
    expect(revalidate([ch([q(1), q(2)])])[0].questions.map((x) => x.issues)).toEqual([[], []]);
  });

  it('EMPTY_STEM / NO_ANSWER / LOW_CONFIDENCE', () => {
    const r = revalidate([
      ch([q(1, { stem: '  ' }), q(2, { correctKeys: [], confidence: 'none' }), q(3, { confidence: 'low' }), q(4, { correctKeys: ['Z'] })]),
    ]);
    expect(codesOf(r, 0, 0)).toContain('EMPTY_STEM');
    expect(codesOf(r, 0, 1)).toContain('NO_ANSWER');
    expect(codesOf(r, 0, 2)).toEqual(['LOW_CONFIDENCE']);
    expect(codesOf(r, 0, 3)).toContain('NO_ANSWER'); // answer key not among options
    expect(r[0].questions[1].issues[0].severity).toBe('error');
    expect(r[0].questions[1].issues[0].message).toBe('Không tìm thấy đáp án được đánh dấu');
  });

  it('TOO_FEW_OPTIONS and UNUSUAL_OPTION_COUNT', () => {
    const r = revalidate([
      ch([
        q(1),
        q(2),
        q(3),
        q(4, { options: [opt('A')] }),
        q(5, { options: ['A', 'B', 'C', 'D', 'E'].map((k) => opt(k)) }),
      ]),
    ]);
    expect(codesOf(r, 0, 3)).toContain('TOO_FEW_OPTIONS');
    const unusual = r[0].questions[4].issues.find((i) => i.code === 'UNUSUAL_OPTION_COUNT')!;
    expect(unusual.message).toBe('Câu này có 5 phương án (các câu khác có 4)');
    expect(codesOf(r, 0, 0)).toEqual([]);
  });

  it('MISSING_OPTION_LETTER and DUPLICATE_OPTION_LETTER', () => {
    const r = revalidate([
      ch([
        q(1, { options: ['A', 'B', 'D'].map((k) => opt(k)) }),
        q(2, { options: ['A', 'B', 'B', 'C'].map((k) => opt(k)) }),
        q(3),
        q(4),
      ]),
    ]);
    expect(r[0].questions[0].issues.find((i) => i.code === 'MISSING_OPTION_LETTER')!.message).toBe(
      'Thiếu phương án C — có thể bị dính vào phương án khác',
    );
    expect(r[0].questions[1].issues.find((i) => i.code === 'DUPLICATE_OPTION_LETTER')!.message).toBe(
      'Có 2 phương án cùng là B — có thể 2 câu bị dính nhau',
    );
  });

  it('LONG_OPTION_SUSPECT only for long options with "?" or line breaks', () => {
    const long = 'Rất dài '.repeat(30) + 'liệu đây có phải câu hỏi khác?';
    const r = revalidate([
      ch([
        q(1, { options: [opt('A', 'ngắn'), opt('B', long), opt('C', 'ngắn'), opt('D', 'ngắn')] }),
        q(2, { options: [opt('A', 'ngắn'), opt('B', 'Rất dài '.repeat(40)), opt('C', 'ngắn'), opt('D', 'ngắn')] }),
      ]),
    ]);
    expect(codesOf(r, 0, 0)).toContain('LONG_OPTION_SUSPECT');
    expect(codesOf(r, 0, 1)).not.toContain('LONG_OPTION_SUSPECT');
  });

  it('ENCODING_SUSPECT for TCVN3 mojibake', () => {
    const r = revalidate([ch([q(1, { stem: '¸µ¶·¹ ¨¾»¼½ nôi dung', options: [opt('A', 'µ¶·'), opt('B', 'x'), opt('C', 'y'), opt('D', 'z')] })])]);
    expect(codesOf(r)).toContain('ENCODING_SUSPECT');
    expect(codesOf(revalidate([ch([q(1)])]))).not.toContain('ENCODING_SUSPECT');
  });

  it('DUPLICATE_QUESTION is informational and refers to the first occurrence', () => {
    const same = 'Nội dung giống hệt nhau giữa hai câu hỏi';
    const r = revalidate([ch([q(1, { stem: same })], { title: 'Chương A' }), ch([q(5, { stem: same.toUpperCase() + '?' })], { title: 'Chương B' })]);
    const dup = r[1].questions[0].issues[0];
    expect(dup.code).toBe('DUPLICATE_QUESTION');
    expect(dup.severity).toBe('info');
    expect(dup.message).toBe('Trùng với Câu 1 ở Chương A');
    expect(r[0].questions[0].issues).toEqual([]);
  });
});

describe('revalidate – numbering', () => {
  it('NUMBER_GAP / NUMBER_DUPLICATE / NUMBER_RESTART', () => {
    const r = revalidate([ch([q(1), q(2), q(4), q(4), q(5), q(1), q(6), q(null), q(3)])]);
    const msgs = r[0].questions.map((x) =>
      x.issues.filter((i) => i.code.startsWith('NUMBER')).map((i) => `${i.code}:${i.message}`),
    );
    expect(msgs[2]).toEqual(['NUMBER_GAP:Sau Câu 2 là Câu 4 — có thể thiếu Câu 3']);
    expect(msgs[3]).toEqual(['NUMBER_DUPLICATE:Có 2 câu cùng số 4']);
    expect(msgs[5][0]).toMatch(/^NUMBER_RESTART:Số câu bắt đầu lại từ 1/);
    expect(msgs[6]).toEqual(['NUMBER_GAP:Sau Câu 1 là Câu 6 — có thể thiếu Câu 2']);
    expect(msgs[8][0]).toMatch(/^NUMBER_RESTART:Số câu quay lại 3 sau Câu 6/);
    expect(msgs[7]).toEqual([]);
  });

  it('chapter COUNT_MISMATCH is recomputed and AUTO_CHAPTER info survives', () => {
    const info = { code: 'AUTO_CHAPTER' as const, severity: 'info' as const, message: 'tự chia' };
    const r = revalidate([ch([q(1), q(2)], { expectedCount: 3, issues: [info] })]);
    expect(r[0].issues.map((i) => i.code)).toEqual(['AUTO_CHAPTER', 'COUNT_MISMATCH']);
    const again = revalidate(revalidate(r));
    expect(again[0].issues.map((i) => i.code)).toEqual(['AUTO_CHAPTER', 'COUNT_MISMATCH']);
    const fixed = revalidate([{ ...r[0], questions: [...r[0].questions, q(3)] }]);
    expect(fixed[0].issues.map((i) => i.code)).toEqual(['AUTO_CHAPTER']);
  });
});

describe('revalidate – detection issues', () => {
  const multi = { code: 'MULTIPLE_ANSWERS' as const, severity: 'error' as const, message: 'nhiều' };
  const conflict = { code: 'ANSWER_KEY_CONFLICT' as const, severity: 'error' as const, message: 'xung đột' };

  it('keeps detection issues across revalidation', () => {
    const r = revalidate([ch([q(1, { correctKeys: [], confidence: 'none', issues: [multi] }), q(2, { issues: [conflict] })])]);
    expect(codesOf(r, 0, 0)).toEqual(['MULTIPLE_ANSWERS', 'NO_ANSWER']);
    expect(codesOf(r, 0, 1)).toEqual(['ANSWER_KEY_CONFLICT']);
  });

  it('drops MULTIPLE_ANSWERS once an answer is chosen, and everything after a manual choice', () => {
    const chosen = revalidate([ch([q(1, { correctKeys: ['B'], issues: [multi] })])]);
    expect(codesOf(chosen)).toEqual([]);
    const manual = revalidate([ch([q(1, { detectionReason: MANUAL_REASON, issues: [conflict] })])]);
    expect(codesOf(manual)).toEqual([]);
  });

  it('is pure: does not mutate its input', () => {
    const input = [ch([q(1, { correctKeys: [] })])];
    const snapshot = JSON.stringify(input);
    revalidate(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe('issue summaries', () => {
  it('counts issues by code and totals errors / warnings', () => {
    const r = revalidate([
      ch([q(1, { correctKeys: [], confidence: 'none' }), q(3, { confidence: 'low' }), q(4, { options: [opt('A'), opt('B'), opt('D')] })], { expectedCount: 5 }),
    ]);
    const counts = countIssues(r);
    expect(counts.NO_ANSWER).toBe(1);
    expect(counts.NUMBER_GAP).toBe(1);
    expect(counts.COUNT_MISMATCH).toBe(1);
    const t = issueTotals(r);
    expect(t.errors).toBe(1);
    expect(t.questionsWithErrors).toBe(1);
    expect(t.warnings).toBeGreaterThanOrEqual(4);
    expect(t.questionsWithWarnings).toBe(2);
  });
});
