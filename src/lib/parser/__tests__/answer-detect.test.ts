import { describe, expect, it } from 'vitest';
import { reparse, type ParseOptions, type ParseResult, type Line, type RunFormat } from '../index';
import { L, LS, indexed, questionBlock } from './helpers';

const run = (ls: Line[], o: Partial<ParseOptions> = {}): ParseResult =>
  reparse(indexed(ls), { fileName: 't.docx', ...o });
const keys = (r: ParseResult) => r.chapters.flatMap((c) => c.questions.map((q) => q.correctKeys.join('')));
const codes = (r: ParseResult, i = 0) => r.chapters[0].questions[i].issues.map((x) => x.code);

describe('baseline and discriminative features', () => {
  it('ignores a feature that is present on (almost) every option', () => {
    // every option is bold; only the answers are also highlighted
    const bold: RunFormat = { bold: true };
    const ls: Line[] = [];
    for (let n = 1; n <= 6; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      ['A', 'B', 'C', 'D'].forEach((k, i) =>
        ls.push(L(`${k}. đáp ${k}`, i === n % 4 ? { bold: true, highlight: 'yellow' } : bold)),
      );
    }
    const r = run(ls);
    expect(keys(r)).toEqual(['B', 'C', 'D', 'A', 'B', 'C']);
    expect(r.summary.markingMethod.feature).toBe('highlight');
  });

  it('does not let bold stems or chapter headings influence option detection', () => {
    const ls: Line[] = [L('Chương 1: Một', { bold: true })];
    for (let n = 1; n <= 4; n++) {
      ls.push(L(`Câu ${n}: Hỏi`, { bold: true }));
      ['A', 'B', 'C', 'D'].forEach((k, i) => ls.push(L(`${k}. x`, i === 2 ? { underline: true } : {})));
    }
    const r = run(ls);
    expect(keys(r)).toEqual(['C', 'C', 'C', 'C']);
    expect(r.summary.markingMethod.feature).toBe('underline');
  });

  it('measures colours against the dominant document colour', () => {
    const body: RunFormat = { color: '1F2937' };
    const ls: Line[] = [];
    for (let n = 1; n <= 4; n++) {
      ls.push(L(`Câu ${n}: Hỏi`, body));
      ['A', 'B', 'C', 'D'].forEach((k, i) => ls.push(L(`${k}. x`, i === 1 ? { color: 'C00000' } : body)));
    }
    const r = run(ls);
    expect(keys(r)).toEqual(['B', 'B', 'B', 'B']);
    expect(r.summary.markingMethod.label).toBe('chữ màu đỏ');
  });

  it('treats a coloured label ("C.") as a fully marked option', () => {
    const ls: Line[] = [];
    for (let n = 1; n <= 4; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      ['A', 'B', 'C', 'D'].forEach((k, i) =>
        ls.push(LS([[`${k}.`, i === 2 ? { highlight: 'green' } : {}], [' nội dung dài của phương án']])),
      );
    }
    const r = run(ls);
    expect(keys(r)).toEqual(['C', 'C', 'C', 'C']);
    expect(r.summary.markingMethod.label).toBe('tô nền (highlight) màu xanh lá');
  });

  it('needs at least half of an option to carry the format', () => {
    const ls = [
      L('Câu 1: Hỏi'),
      LS([['A. một từ ', {}], ['đậm', { bold: true }], [' rồi rất nhiều chữ thường theo sau']]),
      L('B. hai'),
      ...questionBlock(2, 1),
    ];
    const r = run(ls);
    expect(r.chapters[0].questions[0].correctKeys).toEqual([]);
  });
});

describe('decision rules', () => {
  it('gives high / medium / low confidence by feature weight', () => {
    const mk = (fmt: RunFormat) => run([...questionBlock(1, 1, fmt), ...questionBlock(2, null)]).chapters[0].questions[0];
    expect(mk({ highlight: 'yellow' }).confidence).toBe('high');
    expect(mk({ bold: true }).confidence).toBe('medium');
    const low = mk({ italic: true });
    expect(low.confidence).toBe('low');
    expect(low.issues.map((i) => i.code)).toContain('LOW_CONFIDENCE');
  });

  it('picks the clear winner among several formatted options and warns', () => {
    const r = run([
      L('Câu 1: Hỏi'),
      L('A. a'),
      L('B. b', { bold: true, color: 'FF0000' }),
      L('C. c', { bold: true }),
      L('D. d'),
      ...questionBlock(2, 0),
      ...questionBlock(3, 1),
      ...questionBlock(4, 2),
    ]);
    const q = r.chapters[0].questions[0];
    expect(q.correctKeys).toEqual(['B']);
    expect(q.confidence).toBe('medium');
    expect(q.issues.map((i) => i.code)).toContain('MULTI_ANSWER_PICKED');
  });

  it('reports MULTIPLE_ANSWERS when candidates tie', () => {
    const r = run([
      L('Câu 1: Hỏi'),
      L('A. a', { highlight: 'yellow' }),
      L('B. b'),
      L('C. c', { highlight: 'yellow' }),
      L('D. d'),
      ...questionBlock(2, 1),
      ...questionBlock(3, 1),
    ]);
    const q = r.chapters[0].questions[0];
    expect(q.correctKeys).toEqual([]);
    expect(q.confidence).toBe('none');
    expect(q.issues.find((i) => i.code === 'MULTIPLE_ANSWERS')?.message).toBe('Có nhiều phương án được đánh dấu: A, C');
  });

  it('reports NO_ANSWER when nothing is marked or every option carries the same format', () => {
    const r = run([...questionBlock(1, null), ...questionBlock(2, 1)]);
    expect(codes(r, 0)).toContain('NO_ANSWER');
    const all = run([L('Câu 1: x'), L('A. a', { bold: true }), L('B. b', { bold: true }), ...questionBlock(2, 1)]);
    expect(codes(all, 0)).toContain('NO_ANSWER');
  });

  it('prefers an explicit answer line over formatting and flags the conflict', () => {
    const r = run([
      L('Câu 1: Hỏi'),
      L('A. a'),
      L('B. b'),
      L('C. c', { highlight: 'yellow' }),
      L('Đáp án: B'),
      ...questionBlock(2, 0),
      ...questionBlock(3, 1),
    ]);
    const q = r.chapters[0].questions[0];
    expect(q.correctKeys).toEqual(['B']);
    expect(q.confidence).toBe('high');
    const conflict = q.issues.find((i) => i.code === 'ANSWER_KEY_CONFLICT')!;
    expect(conflict.severity).toBe('error');
    expect(conflict.message).toBe('Dòng "Đáp án: B" khác với phương án được tô màu (C)');
  });

  it('does not flag a conflict when the line agrees with the formatting', () => {
    const r = run([
      L('Câu 1: Hỏi'),
      L('A. a'),
      L('B. b', { highlight: 'yellow' }),
      L('Đáp án: B'),
      ...questionBlock(2, 1),
      ...questionBlock(3, 1),
    ]);
    expect(codes(r)).not.toContain('ANSWER_KEY_CONFLICT');
  });

  it('supports several correct answers from an answer line', () => {
    const r = run([L('Câu 1: Hỏi'), L('A. a'), L('B. b'), L('C. c'), L('Đáp án: A, C')]);
    expect(r.chapters[0].questions[0].correctKeys).toEqual(['A', 'C']);
  });
});

describe('markingHint', () => {
  const doc = () => {
    const ls: Line[] = [];
    for (let n = 1; n <= 4; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      ['A', 'B', 'C', 'D'].forEach((k, i) =>
        ls.push(L(`${k}. x`, i === 1 ? { bold: true } : i === 2 ? { underline: true } : {})),
      );
    }
    return ls;
  };

  it('auto: two competing features → ambiguous/low-priority resolution', () => {
    const r = run(doc());
    // bold (2) and underline (2) tie → MULTIPLE_ANSWERS
    expect(codes(r)).toContain('MULTIPLE_ANSWERS');
  });

  it('forces a single feature when the user chooses it', () => {
    expect(keys(run(doc(), { markingHint: 'underline' }))).toEqual(['C', 'C', 'C', 'C']);
    expect(keys(run(doc(), { markingHint: 'bold' }))).toEqual(['B', 'B', 'B', 'B']);
    const forced = run(doc(), { markingHint: 'bold' });
    expect(forced.chapters[0].questions[0].confidence).toBe('high');
  });

  it('forced feature is used even when it marks a large share of options', () => {
    const ls: Line[] = [];
    for (let n = 1; n <= 3; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      ['A', 'B', 'C', 'D'].forEach((k, i) => ls.push(L(`${k}. x`, i < 2 ? {} : { bold: true })));
    }
    // 50 % bold → rejected in auto mode, but valid with a hint when only one is bold per question
    const r = run(ls, { markingHint: 'bold' });
    expect(codes(r)).toContain('MULTIPLE_ANSWERS');
  });

  it('answerLine hint ignores formatting completely', () => {
    const r = run([...questionBlock(1, 1), ...questionBlock(2, 2)], { markingHint: 'answerLine' });
    expect(keys(r)).toEqual(['', '']);
  });
});

describe('marker symbols', () => {
  it('reads a leading *, a symbol after the label and trailing markers, and removes them from the text', () => {
    const ls = [
      L('Câu 1: Hỏi'),
      L('A. một'),
      L('*B. hai'),
      L('C. ba'),
      L('Câu 2: Hỏi'),
      L('A. một'),
      L('B. hai'),
      L('C. * ba'),
      L('Câu 3: Hỏi'),
      L('A. một ✓'),
      L('B. hai'),
      L('C. ba'),
      L('Câu 4: Hỏi'),
      L('A. một'),
      L('B. hai (đ)'),
      L('C. ba'),
    ];
    const r = run(ls);
    expect(keys(r)).toEqual(['B', 'C', 'A', 'B']);
    const q = r.chapters[0].questions;
    expect(q[0].options[1].text).toBe('hai');
    expect(q[1].options[2].text).toBe('ba');
    expect(q[2].options[0].text).toBe('một');
    expect(q[3].options[1].text).toBe('hai');
    expect(r.summary.markingMethod.feature).toBe('symbol');
  });
});

describe('shading features and noShuffle', () => {
  it('uses paragraph shading', () => {
    const ls: Line[] = [];
    for (let n = 1; n <= 4; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      ['A', 'B', 'C', 'D'].forEach((k, i) => ls.push(L(`${k}. x`, {}, i === 3 ? { paraShading: 'FFFF00' } : {})));
    }
    const r = run(ls);
    expect(keys(r)).toEqual(['D', 'D', 'D', 'D']);
    expect(r.summary.markingMethod.feature).toBe('paraShading');
    expect(r.chapters[0].questions[0].detectionReason).toBe('D có đoạn văn được tô nền');
  });

  it('uses run shading with a colour name', () => {
    const ls: Line[] = [];
    for (let n = 1; n <= 3; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      ['A', 'B', 'C', 'D'].forEach((k, i) => ls.push(L(`${k}. x`, i === 0 ? { shading: '00B050' } : {})));
    }
    const r = run(ls);
    expect(r.summary.markingMethod.label).toBe('tô nền (shading) màu xanh lá');
  });

  it('flags "Cả A và B" style options as noShuffle', () => {
    const r = run([
      L('Câu 1: Hỏi'),
      L('A. một'),
      L('B. hai'),
      L('C. Cả A và B đều đúng', { highlight: 'yellow' }),
      L('D. Không có đáp án nào đúng'),
      ...questionBlock(2, 1),
    ]);
    expect(r.chapters[0].questions.map((q) => q.noShuffle)).toEqual([true, false]);
  });

  it('summarises mixed marking methods', () => {
    const ls: Line[] = [];
    for (let n = 1; n <= 6; n++) {
      ls.push(L(`Câu ${n}: Hỏi`));
      const fmt: RunFormat = n % 2 ? { highlight: 'yellow' } : { color: 'FF0000' };
      ['A', 'B', 'C', 'D'].forEach((k, i) => ls.push(L(`${k}. x`, i === 1 ? fmt : {})));
    }
    const r = run(ls);
    expect(keys(r)).toEqual(Array(6).fill('B'));
    expect(r.summary.markingMethod.feature).toBe('mixed');
  });

  it('records source blocks with formatting for "Xem đoạn gốc"', () => {
    const r = run(questionBlock(1, 2));
    const src = r.chapters[0].questions[0].source;
    expect(src.lines).toHaveLength(5);
    expect(src.lines[3].segments[0].fmt).toEqual({ highlight: 'yellow' });
  });
});
