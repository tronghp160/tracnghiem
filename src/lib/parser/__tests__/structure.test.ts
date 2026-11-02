import { describe, expect, it } from 'vitest';
import { parsePlainText, reparse, type ParseOptions, type ParseResult } from '../index';
import { L, LS, indexed, questionBlock } from './helpers';
import type { Line } from '../types';

const opts: ParseOptions = { fileName: 'test.docx' };
const run = (ls: Line[], o: Partial<ParseOptions> = {}): ParseResult => reparse(indexed(ls), { ...opts, ...o });
const answers = (r: ParseResult) => r.chapters.map((c) => c.questions.map((q) => q.correctKeys.join('')));

describe('chapters', () => {
  it('detects chapter headings (with expected counts) and strips the count from the title', () => {
    const r = run([
      L('Chương 1: Nhập môn (3 câu)'),
      ...questionBlock(1, 0),
      ...questionBlock(2, 1),
      L('Chương II. Kinh tế - 2 câu hỏi'),
      ...questionBlock(1, 2),
      ...questionBlock(2, 3),
    ]);
    expect(r.chapters.map((c) => c.title)).toEqual(['Chương 1: Nhập môn', 'Chương II. Kinh tế']);
    expect(r.chapters[0].expectedCount).toBe(3);
    expect(r.chapters[0].issues[0].code).toBe('COUNT_MISMATCH');
    expect(r.chapters[0].issues[0].message).toContain('Tiêu đề ghi 3 câu nhưng đọc được 2 câu');
    expect(r.chapters[1].issues).toEqual([]);
  });

  it('merges a bare "Chương 1" with the subtitle on the next line', () => {
    const r = run([L('CHƯƠNG 1'), L('NHẬP MÔN'), ...questionBlock(1, 0)]);
    expect(r.chapters[0].title).toBe('CHƯƠNG 1: NHẬP MÔN');
  });

  it('does not treat lower-case roman words ("Bài viết") or long sentences as headings', () => {
    const r = run([
      L('Chương 1'),
      L('Câu 1: Bài viết nào sau đây là đúng?'),
      L('A. Bài viết một'),
      L('B. Bài viết hai', { highlight: 'yellow' }),
      L('Bài viết tiếp theo không phải tiêu đề'),
    ]);
    expect(r.chapters).toHaveLength(1);
  });

  it('keeps "Chương 2 của Hiến pháp…" inside the stem', () => {
    const r = run([
      L('Chương 1: Hiến pháp'),
      L('Câu 1: Theo Hiến pháp,'),
      L('Chương 2 của Hiến pháp quy định nội dung nào dưới đây'),
      L('A. Quyền công dân', {}),
      L('B. Bộ máy nhà nước', { highlight: 'yellow' }),
    ]);
    expect(r.chapters).toHaveLength(1);
    expect(r.chapters[0].questions[0].stem).toContain('Chương 2 của Hiến pháp');
  });

  it('accepts a heading-styled line even in the middle of a stem', () => {
    const r = run([
      L('Câu 1: Câu hỏi không có phương án'),
      L('Chương 2: Phần mới', {}, { outlineLevel: 0 }),
      ...questionBlock(2, 1),
    ]);
    expect(r.chapters.map((c) => c.title)).toEqual(['Câu hỏi chưa thuộc chương nào', 'Chương 2: Phần mới']);
  });

  it('puts questions before the first heading into their own chapter', () => {
    const r = run([...questionBlock(1, 0), L('Chương 1: Có tiêu đề'), ...questionBlock(1, 1)]);
    expect(r.chapters.map((c) => c.title)).toEqual(['Câu hỏi chưa thuộc chương nào', 'Chương 1: Có tiêu đề']);
  });

  it('splits at number restarts when there are no headings and flags it', () => {
    const r = run([...questionBlock(1, 0), ...questionBlock(2, 0), ...questionBlock(3, 0), ...questionBlock(1, 1), ...questionBlock(2, 1)]);
    expect(r.chapters.map((c) => c.title)).toEqual(['Phần 1', 'Phần 2']);
    expect(r.chapters[0].detectedFrom).toBe('numberRestart');
    expect(r.chapters[0].issues[0].code).toBe('AUTO_CHAPTER');
  });

  it('chapterMode "none" ignores headings; "perFile" too (headings are counted for a warning)', () => {
    const ls = [L('Chương 1: A'), ...questionBlock(1, 0), L('Chương 2: B'), ...questionBlock(2, 0)];
    const none = run(ls, { chapterMode: 'none' });
    expect(none.chapters).toHaveLength(1);
    const perFile = run(ls, { chapterMode: 'perFile' });
    expect(perFile.chapters).toHaveLength(1);
    expect(perFile.summary.warnings.join(' ')).toContain('2 tiêu đề chương');
  });

  it('drops empty chapters but keeps ones that announce a question count', () => {
    const r = run([L('Phần I'), L('Chương 1: Có câu'), ...questionBlock(1, 0), L('Chương 2: Rỗng (5 câu)')]);
    expect(r.chapters.map((c) => c.title)).toEqual(['Chương 1: Có câu', 'Chương 2: Rỗng']);
  });
});

describe('questions and options', () => {
  it('reads "Câu N" in several punctuation styles', () => {
    const r = run([
      L('Câu 1. Một'),
      L('A. a'),
      L('B. b', { bold: true }),
      L('Câu 2) Hai'),
      L('A. a', { bold: true }),
      L('B. b'),
      L('Câu hỏi 3 - Ba'),
      L('A. a'),
      L('B. b', { bold: true }),
      L('Question 4: Four'),
      L('A. a', { bold: true }),
      L('B. b'),
    ]);
    expect(r.chapters[0].questions.map((q) => q.originalNumber)).toEqual([1, 2, 3, 4]);
    expect(answers(r)).toEqual([['B', 'A', 'B', 'A']]);
  });

  it('uses "12. text" style only when the document has no "Câu N" lines', () => {
    const plain = run([L('1. Câu một'), L('A. a'), L('B. b', { bold: true }), L('2. Câu hai'), L('A. a', { bold: true }), L('B. b')]);
    expect(plain.chapters[0].questions).toHaveLength(2);

    const withCau = run([
      ...questionBlock(1, 0),
      L('Câu 2: Có danh sách'),
      L('1. ý thứ nhất'),
      L('2. ý thứ hai'),
      L('A. a'),
      L('B. b', { bold: true }),
      ...questionBlock(3, 1),
      ...questionBlock(4, 2),
    ]);
    expect(withCau.chapters[0].questions.map((q) => q.originalNumber)).toEqual([1, 2, 3, 4]);
    expect(withCau.chapters[0].questions[1].stem).toContain('ý thứ hai');
  });

  it('guards "1." inside a stem when the numbers are not consecutive (B style)', () => {
    const r = run([
      L('1. Câu hỏi đầu tiên có danh sách:'),
      L('1. mục một'),
      L('2. mục hai'),
      L('A. a'),
      L('B. b', { bold: true }),
      L('2. Câu thứ hai'),
      L('A. a', { bold: true }),
      L('B. b'),
    ]);
    expect(r.chapters[0].questions.map((q) => q.originalNumber)).toEqual([1, 2]);
  });

  it('takes decimal list labels as question numbers', () => {
    const r = run([
      L('Nội dung câu một', {}, { listLabel: { text: '1', fmt: {}, kind: 'decimal' } }),
      L('Phương án', {}, { listLabel: { text: 'A', fmt: {}, kind: 'upperLetter' } }),
      L('Phương án', { bold: true }, { listLabel: { text: 'B', fmt: {}, kind: 'upperLetter' } }),
    ]);
    expect(r.chapters[0].questions[0].originalNumber).toBe(1);
    expect(r.chapters[0].questions[0].options.map((o) => o.key)).toEqual(['A', 'B']);
    expect(r.chapters[0].questions[0].correctKeys).toEqual(['B']);
  });

  it('keeps stems and options that span several lines', () => {
    const r = run([
      L('Câu 1: Dòng một của câu hỏi'),
      L('dòng hai của câu hỏi'),
      L('A. Phương án dài'),
      L('tiếp tục ở dòng sau'),
      L('B. Ngắn', { bold: true }),
    ]);
    const q = r.chapters[0].questions[0];
    expect(q.stem).toBe('Dòng một của câu hỏi\ndòng hai của câu hỏi');
    expect(q.options[0].text).toBe('Phương án dài\ntiếp tục ở dòng sau');
    expect(q.source.lines).toHaveLength(5);
  });

  it('reports text after an empty paragraph as an orphan instead of swallowing it', () => {
    const r = run([...questionBlock(1, 0), L('Hết phần một', {}, { blankBefore: true })]);
    expect(r.chapters[0].questions[0].options[3].text).toBe('Phương án D của câu 1');
    expect(r.summary.orphanLines).toBe(1);
    expect(r.orphans?.[0].text).toBe('Hết phần một');
    expect(r.summary.warnings.join(' ')).toContain('1 đoạn văn');
  });

  it('collects intro text outside questions as orphans', () => {
    const r = run([L('ĐỀ CƯƠNG ÔN TẬP'), L('Sinh viên chọn đáp án đúng nhất'), ...questionBlock(1, 0)]);
    expect(r.summary.orphanLines).toBe(2);
  });

  it('tags lines after an answer line as trailing source, not options', () => {
    const r = run([
      L('Câu 1: Hỏi'),
      L('A. a'),
      L('B. b'),
      L('Đáp án: B'),
      L('Giải thích: vì b đúng'),
      ...questionBlock(2, 0),
    ]);
    const q = r.chapters[0].questions[0];
    expect(q.correctKeys).toEqual(['B']);
    expect(q.options).toHaveLength(2);
    expect(q.source.lines.map((l) => l.segments[0].text)).toContain('Giải thích: vì b đúng');
  });

  it('keeps options when the first one is not A only if there is no better reading', () => {
    // a stem line that merely starts with "B." must not become an option before A exists
    const r = run([L('Câu 1: Chọn'), L('B. là chữ cái thứ hai'), L('A. Một'), L('B. Hai', { bold: true })]);
    const q = r.chapters[0].questions[0];
    expect(q.stem).toContain('B. là chữ cái thứ hai');
    expect(q.options.map((o) => o.key)).toEqual(['A', 'B']);
  });

  it('splits inline options on the question line and on stem continuation lines', () => {
    const r = run([
      L('Câu 1: Thủ đô là gì? A. Huế B. Hà Nội C. Đà Nẵng D. Cần Thơ'),
      L('Câu 2: Hai chữ số'),
      L('Chọn đáp án đúng? A. Một B. Hai C. Ba D. Bốn'),
    ]);
    expect(r.chapters[0].questions.map((q) => q.options.length)).toEqual([4, 4]);
    expect(r.chapters[0].questions[1].stem).toBe('Hai chữ số\nChọn đáp án đúng?');
  });

  it('keeps per-option formats for inline options on one line', () => {
    const r = run([
      L('Câu 1: Chọn'),
      LS([['A. một\t'], ['B. hai', { highlight: 'yellow' }]]),
      LS([['C. ba\t'], ['D. bốn']]),
    ]);
    const q = r.chapters[0].questions[0];
    expect(q.options.map((o) => o.text)).toEqual(['một', 'hai', 'ba', 'bốn']);
    expect(q.correctKeys).toEqual(['B']);
  });
});

describe('answer lines and keys', () => {
  it('reads "Đáp án: B" (also with several letters and without a colon) and ignores look-alikes', () => {
    const r = run([
      L('Câu 1: Một'), L('A. a'), L('B. b'), L('C. c'), L('Đáp án: B'),
      L('Câu 2: Hai'), L('A. a'), L('B. b'), L('C. c'), L('Đáp án B, C'),
      L('Câu 3: Ba'), L('A. a'), L('B. b'), L('C. c'), L('Đa dạng sinh học là gì'),
      L('Câu 4: Bốn'), L('A. a'), L('B. b'), L('C. c'), L('Đáp án: F'),
      L('Câu 5: Năm'), L('A. a'), L('B. b'), L('C. c'), L('ĐA: a'),
    ]);
    expect(answers(r)).toEqual([['B', 'BC', '', '', 'A']]);
    const q4 = r.chapters[0].questions[3];
    expect(q4.issues.map((i) => i.code)).toContain('ANSWER_KEY_CONFLICT');
    expect(r.chapters[0].questions[2].source.lines.map((l) => l.segments[0].text)).toContain(
      'Đa dạng sinh học là gì',
    );
  });

  it('reads answer keys at the end of a chapter ("Đáp án chương 1: 1-A 2-C") and after a header', () => {
    const r = run([
      L('Chương 1: Một'),
      ...questionBlock(1, null),
      ...questionBlock(2, null),
      L('Đáp án chương 1: 1-B 2.D'),
      L('Chương 2: Hai'),
      ...questionBlock(1, null),
      ...questionBlock(2, null),
      L('Bảng đáp án'),
      L('1-C'),
      L('2 - A'),
    ]);
    expect(answers(r)).toEqual([['B', 'D'], ['C', 'A']]);
    expect(r.chapters[0].questions[0].detectionReason).toContain('bảng đáp án');
    expect(r.summary.markingMethod.feature).toBe('answerKey');
  });

  it('uses an explicit "chương N" hint when the key is not next to its chapter', () => {
    const r = run([
      L('Chương 1: Một'),
      ...questionBlock(1, null),
      L('Chương 2: Hai'),
      ...questionBlock(1, null),
      L('Đáp án chương 1: 1-D'),
      L('Đáp án chương 2: 1-A'),
    ]);
    expect(answers(r)).toEqual([['D'], ['A']]);
  });

  it('falls back to an unambiguous number from a file-level key', () => {
    const r = run([
      L('Chương 1: Một'),
      ...questionBlock(1, null),
      ...questionBlock(2, null),
      L('Chương 2: Hai'),
      ...questionBlock(3, null),
      L('Bảng đáp án'),
      L('1-A 2-B 3-C 4-D 5-A'),
    ]);
    expect(answers(r)).toEqual([['A', 'B'], ['C']]);
  });

  it('never mistakes a stem with numbers for an answer key', () => {
    const r = run([L('Câu 1: Cho 1. A 2. B 3. C 4. D 5. A thì sao'), L('A. a'), L('B. b', { bold: true })]);
    expect(r.chapters[0].questions).toHaveLength(1);
  });
});

describe('tables', () => {
  const cell = (text: string, row: number, col: number, extra: Partial<Line> = {}, fmt = {}): Line =>
    L(text, fmt, { inTable: { tableIndex: 0, row, col }, ...extra });

  it('reads a question table with A/B/C/D columns and an optional answer column', () => {
    const header = ['STT', 'Câu hỏi', 'A', 'B', 'C', 'Đáp án'].map((t, c) => cell(t, 0, c));
    const row = (n: number, ans: string) =>
      ['' + n, `Hỏi số ${n}`, 'x', 'y', 'z', ans].map((t, c) => cell(t, n, c));
    const r = run([L('Chương 1: Bảng'), ...header, ...row(1, 'B'), ...row(2, 'C')]);
    const q = r.chapters[0].questions;
    expect(q.map((x) => x.originalNumber)).toEqual([1, 2]);
    expect(q.map((x) => x.correctKeys)).toEqual([['B'], ['C']]);
    expect(q[0].options.map((o) => o.text)).toEqual(['x', 'y', 'z']);
  });

  it('skips repeated header rows and empty rows', () => {
    const hdr = (r: number) => ['STT', 'Câu hỏi', 'A', 'B'].map((t, c) => cell(t, r, c));
    const row = (r: number, n: number) => [String(n), `Hỏi ${n}`, 'x', 'y'].map((t, c) => cell(t, r, c, c === 3 ? { cellShading: 'FFFF00' } : {}));
    const r = run([...hdr(0), ...row(1, 1), ...hdr(2), ...row(3, 2)]);
    expect(r.chapters[0].questions).toHaveLength(2);
    expect(answers(r)).toEqual([['B', 'B']]);
  });

  it('reads an answer-key table (vertical and horizontal layouts)', () => {
    const vertical = [
      ...[1, 2, 3, 4].flatMap((n, i) => [cell(String(n), i, 0), cell('ABCD'[i], i, 1)]),
    ];
    const r = run([...questionBlock(1, null), ...questionBlock(2, null), ...vertical]);
    expect(answers(r)).toEqual([['A', 'B']]);

    const horizontal = [
      ...['Câu', '1', '2'].map((t, c) => cell(t, 0, c)),
      ...['Đáp án', 'C', 'D'].map((t, c) => cell(t, 1, c)),
    ];
    const r2 = run([...questionBlock(1, null), ...questionBlock(2, null), ...horizontal]);
    expect(answers(r2)).toEqual([['C', 'D']]);
  });

  it('leaves ordinary layout tables as plain lines', () => {
    const r = run([cell('Câu 1: Trong bảng', 0, 0), cell('A. a', 1, 0), cell('B. b', 2, 0, {}, { bold: true })]);
    expect(r.chapters[0].questions).toHaveLength(1);
  });
});

describe('parsePlainText', () => {
  it('reads * markers and answer lines from pasted text', () => {
    const text = [
      'Chương 1: Dán văn bản',
      'Câu 1: Một cộng một bằng mấy?',
      'A. 1',
      '*B. 2',
      'C. 3',
      '',
      'Câu 2: Hai nhân hai?',
      'A. 2',
      'B. 3',
      'C. 4 *',
      'D. 5 (x)',
      'Câu 3: Chọn',
      'A. a',
      'B. b',
      'Đáp án: B',
    ].join('\r\n');
    const r = parsePlainText(text, { fileName: 'dán' });
    expect(r.chapters[0].title).toBe('Chương 1: Dán văn bản');
    const qs = r.chapters[0].questions;
    expect(qs[0].correctKeys).toEqual(['B']);
    expect(qs[0].options[1].text).toBe('2');
    expect(qs[1].issues.map((i) => i.code)).toContain('MULTIPLE_ANSWERS');
    expect(qs[1].options[2].text).toBe('4');
    expect(qs[2].correctKeys).toEqual(['B']);
  });
});
