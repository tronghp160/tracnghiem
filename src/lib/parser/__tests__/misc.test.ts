import { describe, expect, it } from 'vitest';
import { classifyKeyLine, buildKeyLookup } from '../answer-key';
import { describeHexColor, highlightNameVi, markingLabel, mergeResults, parsePlainText, reparse } from '../index';
import {
  collapseSpaces,
  documentLooksLegacy,
  looksLegacyEncoded,
  normalizeForCompare,
  normalizeText,
} from '../normalize';
import {
  ANSWER_LINE,
  NO_SHUFFLE,
  QUESTION_A,
  extractKeyPairs,
  matchChapter,
  parseAnswerLetters,
} from '../patterns';
import { combine, concatSegs, nonSpaceChars, sliceSegments, trimSegs } from '../segments';
import { L, indexed, questionBlock } from './helpers';

describe('normalize', () => {
  it('converts NFD to NFC and exotic spaces to spaces', () => {
    expect(normalizeText('Tiếng Việt')).toBe('Tiếng Việt');
    expect(normalizeText('a b​c')).toBe('a b c');
  });
  it('collapses spaces but keeps newlines', () => {
    expect(collapseSpaces('  a   b \t c \n  d  ')).toBe('a b c\nd');
  });
  it('builds a comparison key without diacritics or punctuation', () => {
    expect(normalizeForCompare('Đảng Cộng sản, Việt-Nam?!')).toBe('dang cong san viet nam');
  });
  it('detects legacy TCVN3 text', () => {
    expect(looksLegacyEncoded('¸µ¶·¹¨¾»¼½ abc')).toBe(true);
    expect(looksLegacyEncoded('Tiếng Việt có dấu đầy đủ')).toBe(false);
    expect(documentLooksLegacy(['¸µ¶·¹¨¾»¼½Æ© Ng«êi', '·¸¹ ®'])).toBe(true);
    expect(documentLooksLegacy(['Tiếng Việt', 'Nội dung bình thường'])).toBe(false);
    expect(documentLooksLegacy([])).toBe(false);
  });
});

describe('patterns', () => {
  it('matches chapter headings with arabic and capital roman numerals', () => {
    expect(matchChapter('Chương 3: Kinh tế')?.number).toBe('3');
    expect(matchChapter('PHẦN II - Pháp luật')?.number).toBe('II');
    expect(matchChapter('Bài 12. Giá trị')?.rest).toBe('Giá trị');
    expect(matchChapter('Chủ đề 4')?.prefix).toBe('Chủ đề');
    expect(matchChapter('Bài viết hay')).toBeNull();
    expect(matchChapter('chương ii nhỏ')).toBeNull();
    expect(matchChapter('Câu 3')).toBeNull();
  });
  it('matches question prefixes', () => {
    expect(QUESTION_A.exec('Câu 12. Nội dung')?.[2]).toBe('12');
    expect(QUESTION_A.exec('CÂU HỎI 5: x')?.[2]).toBe('5');
    expect(QUESTION_A.exec('Câu 12345 x')).toBeNull();
    expect(QUESTION_A.exec('Câu hỏi này không có số')).toBeNull();
  });
  it('parses answer letters', () => {
    expect(parseAnswerLetters('B')).toEqual(['B']);
    expect(parseAnswerLetters('(c)')).toEqual(['C']);
    expect(parseAnswerLetters('B, D')).toEqual(['B', 'D']);
    expect(parseAnswerLetters('A và C')).toEqual(['A', 'C']);
    expect(parseAnswerLetters('B. Nội dung')).toEqual(['B']);
    expect(parseAnswerLetters('Bài học')).toBeNull();
    expect(parseAnswerLetters('')).toBeNull();
    expect(ANSWER_LINE.exec('Đáp án đúng là C')?.[1]).toBe('C');
    expect(ANSWER_LINE.exec('Answer: d')?.[1]).toBe('d');
    expect(ANSWER_LINE.exec('Đa dạng sinh học')).toBeNull();
  });
  it('extracts key pairs and the residual text', () => {
    expect(extractKeyPairs('1-A 2.B 3:C 4)D 5 E')).toEqual({
      pairs: [
        { number: 1, letter: 'A' },
        { number: 2, letter: 'B' },
        { number: 3, letter: 'C' },
        { number: 4, letter: 'D' },
        { number: 5, letter: 'E' },
      ],
      residual: '',
    });
    expect(extractKeyPairs('Câu 1: A, Câu 2: B').pairs).toHaveLength(2);
    expect(extractKeyPairs('1-Anh 2-B').pairs).toHaveLength(1);
    expect(extractKeyPairs('xin chào 1-A').residual).toBe('xin chào');
  });
  it('recognises options that should never be shuffled', () => {
    for (const t of ['Cả A và B đều đúng', 'Tất cả các đáp án trên', 'A và C đúng', 'Không có đáp án nào đúng', 'Cả hai đều sai']) {
      expect(NO_SHUFFLE.test(t), t).toBe(true);
    }
    for (const t of ['Nhà nước pháp quyền', 'Giá trị thặng dư', 'Cách mạng tháng Tám']) {
      expect(NO_SHUFFLE.test(t), t).toBe(false);
    }
  });
});

describe('answer keys', () => {
  it('classifies key lines', () => {
    expect(classifyKeyLine('Đáp án', false)).toEqual({ kind: 'header', hint: undefined });
    expect(classifyKeyLine('Bảng đáp án chương 2:', false)).toEqual({ kind: 'header', hint: '2' });
    expect(classifyKeyLine('Đáp án chương 1: 1-A 2-B', false)).toMatchObject({ kind: 'pairs', hint: '1' });
    expect(classifyKeyLine('1-A', false)).toBeNull();
    expect(classifyKeyLine('1-A', true)).toMatchObject({ kind: 'pairs' });
    expect(classifyKeyLine('1A 2B 3C 4D 5A', false)).toMatchObject({ kind: 'pairs' });
    expect(classifyKeyLine('Câu 1. A. Nội dung', true)).toBeNull();
    expect(classifyKeyLine('', true)).toBeNull();
  });

  it('looks up own chapter first, otherwise an unambiguous number', () => {
    const chapters = [
      { title: 'Chương 1', detectedFrom: 'heading' as const, expectedCount: null, questions: [], issues: [] },
      { title: 'Chương 2', detectedFrom: 'heading' as const, expectedCount: null, questions: [], issues: [] },
    ];
    const lookup = buildKeyLookup(chapters, [
      { chapter: chapters[0], questionsBefore: 1, pairs: [{ number: 1, letter: 'A' }, { number: 7, letter: 'D' }] },
      { chapter: null, questionsBefore: 0, hint: '2', pairs: [{ number: 1, letter: 'C' }] },
    ]);
    expect(lookup(0, 1)).toBe('A');
    expect(lookup(1, 1)).toBe('C');
    expect(lookup(1, 7)).toBe('D'); // unambiguous across chapters
    expect(lookup(1, 9)).toBeUndefined();
    expect(lookup(0, null)).toBeUndefined();
  });
});

describe('segments helpers', () => {
  const segs = [
    { text: 'ab', fmt: { bold: true } },
    { text: 'cd', fmt: {} },
  ];
  it('slices across segments', () => {
    expect(sliceSegments(segs, 1, 3)).toEqual([
      { text: 'b', fmt: { bold: true } },
      { text: 'c', fmt: {} },
    ]);
    expect(sliceSegments(segs, 4)).toEqual([]);
    expect(sliceSegments(segs, 0).length).toBe(2);
  });
  it('trims and concatenates', () => {
    expect(trimSegs([{ text: '  a ', fmt: {} }, { text: '  ', fmt: {} }]).map((s) => s.text)).toEqual(['a']);
    expect(concatSegs([[{ text: 'a', fmt: {} }], [{ text: 'b', fmt: {} }]]).map((s) => s.text)).toEqual(['a', '\n', 'b']);
    expect(nonSpaceChars(' a b\t')).toBe(2);
  });
  it('puts the list label in front of the line text', () => {
    const c = combine(L('nội dung', {}, { listLabel: { text: 'Câu 3.', fmt: { bold: true }, kind: 'decimal' } }));
    expect(c.text).toBe('Câu 3. nội dung');
    expect(c.segments[0]).toEqual({ text: 'Câu 3.', fmt: { bold: true } });
    expect(combine(L('x', {}, { listLabel: { text: '•', fmt: {}, kind: 'bullet' } })).text).toBe('x');
  });
});

describe('marking labels', () => {
  it('describes colours and highlight names in Vietnamese', () => {
    expect(highlightNameVi('yellow')).toBe('vàng');
    expect(highlightNameVi('weird')).toBe('weird');
    expect(describeHexColor('FF0000')).toBe('đỏ');
    expect(describeHexColor('0070C0')).toBe('xanh dương');
    expect(describeHexColor('00B050')).toBe('xanh lá');
    expect(describeHexColor('FFC000')).toBe('vàng');
    expect(describeHexColor('FF8000')).toBe('cam');
    expect(describeHexColor('7030A0')).toBe('tím');
    expect(describeHexColor('FF66CC')).toBe('hồng');
    expect(describeHexColor('808080')).toBe('xám');
    expect(describeHexColor('000000')).toBe('đen');
    expect(describeHexColor('FFFFFF')).toBe('trắng');
    expect(describeHexColor('00FFFF')).toBe('xanh ngọc');
    expect(describeHexColor('theme:accent1')).toContain('theme');
    expect(describeHexColor('xyz')).toBe('xyz');
  });
  it('labels each marking method', () => {
    expect(markingLabel('highlight', 'yellow')).toBe('tô nền (highlight) màu vàng');
    expect(markingLabel('bold')).toBe('in đậm');
    expect(markingLabel('underline')).toBe('gạch chân');
    expect(markingLabel('italic')).toBe('in nghiêng');
    expect(markingLabel('cellShading')).toContain('ô trong bảng');
    expect(markingLabel('unknown')).toBe('không xác định');
    for (const f of ['shading', 'paraShading', 'color', 'symbol', 'answerLine', 'answerKey', 'mixed'] as const) {
      expect(markingLabel(f).length).toBeGreaterThan(0);
    }
  });
});

describe('mergeResults', () => {
  const file = (name: string, n: number) =>
    reparse(indexed([L('Chương 1: A'), ...Array.from({ length: n }, (_, i) => questionBlock(i + 1, 1)).flat()]), { fileName: name });

  it('keeps detected chapters in "auto" mode and recomputes duplicates across files', () => {
    const r = mergeResults([{ fileName: 'a.docx', result: file('a.docx', 3) }, { fileName: 'b.docx', result: file('b.docx', 2) }], 'auto');
    expect(r.chapters).toHaveLength(2);
    expect(r.summary.totalQuestions).toBe(5);
    expect(r.summary.issueCounts.DUPLICATE_QUESTION).toBe(2);
  });

  it('makes one chapter per file in "perFile" mode', () => {
    const r = mergeResults([{ fileName: 'Chương 1.docx', result: file('a', 3) }, { fileName: 'Chương 2.docx', result: file('b', 2) }], 'perFile');
    expect(r.chapters.map((c) => [c.title, c.questions.length, c.detectedFrom])).toEqual([
      ['Chương 1', 3, 'file'],
      ['Chương 2', 2, 'file'],
    ]);
    expect(r.summary.markingMethod.coverage).toBe(1);
  });
});

describe('plain text edge cases', () => {
  it('ignores empty input', () => {
    const r = parsePlainText('\n\n  \n', { fileName: 'x' });
    expect(r.summary.totalQuestions).toBe(0);
    expect(r.chapters).toEqual([]);
  });
});
