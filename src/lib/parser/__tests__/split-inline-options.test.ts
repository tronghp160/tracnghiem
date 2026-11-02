import { describe, expect, it } from 'vitest';
import { splitLineOfOptions, splitStemWithOptions } from '../split-inline-options';
import { sliceSegments } from '../segments';

const contents = (text: string, s: NonNullable<ReturnType<typeof splitLineOfOptions>>) =>
  s.pieces.map((p) => [p.key, text.slice(p.contentStart, p.end)]);

describe('splitLineOfOptions', () => {
  it('splits options separated by a tab', () => {
    const t = 'A. Một\tB. Hai';
    const s = splitLineOfOptions(t)!;
    expect(contents(t, s)).toEqual([
      ['A', 'Một'],
      ['B', 'Hai'],
    ]);
  });

  it('splits options separated by several spaces or a single space', () => {
    const t = 'A. 1945   B. 1946  C. 1975 D. 1976';
    const s = splitLineOfOptions(t)!;
    expect(s.pieces.map((p) => p.key)).toEqual(['A', 'B', 'C', 'D']);
    expect(contents(t, s)[3]).toEqual(['D', '1976']);
  });

  it('returns one piece for a normal option line', () => {
    const t = 'B. Chủ nghĩa duy vật';
    expect(splitLineOfOptions(t)!.pieces).toHaveLength(1);
  });

  it('does not split on a label that is not next in order ("theo mục C. Mác")', () => {
    const t = 'A. Theo mục C. Mác nói rằng';
    const s = splitLineOfOptions(t)!;
    expect(s.pieces).toHaveLength(1);
    expect(contents(t, s)[0]).toEqual(['A', 'Theo mục C. Mác nói rằng']);
  });

  it('starts the chain at the first label (C. D. on the second line)', () => {
    const t = 'C. Ba\tD. Bốn';
    expect(splitLineOfOptions(t)!.pieces.map((p) => p.key)).toEqual(['C', 'D']);
  });

  it('ignores a label with no text before the next label', () => {
    const t = 'A. B. xyz';
    expect(splitLineOfOptions(t)!.pieces).toHaveLength(1);
  });

  it('supports lowercase labels and ")" separators', () => {
    const t = 'a) một\tb) hai';
    expect(splitLineOfOptions(t)!.pieces.map((p) => p.key)).toEqual(['A', 'B']);
  });

  it('returns null when the line does not start with an option', () => {
    expect(splitLineOfOptions('Nội dung A. B.')).toBeNull();
    expect(splitLineOfOptions('Không có nhãn')).toBeNull();
  });

  it('lets callers slice segments so each option keeps its own format', () => {
    const segs = [
      { text: 'A. Một\t', fmt: {} },
      { text: 'B. Hai', fmt: { highlight: 'yellow' } },
    ];
    const t = segs.map((x) => x.text).join('');
    const s = splitLineOfOptions(t)!;
    const b = s.pieces[1];
    expect(sliceSegments(segs, b.contentStart, b.end)).toEqual([{ text: 'Hai', fmt: { highlight: 'yellow' } }]);
  });
});

describe('splitStemWithOptions', () => {
  it('splits a stem followed by four inline options', () => {
    const t = 'Thủ đô của Việt Nam là gì? A. Huế B. Hà Nội C. Đà Nẵng D. Cần Thơ';
    const s = splitStemWithOptions(t)!;
    expect(t.slice(0, s.stemEnd).trim()).toBe('Thủ đô của Việt Nam là gì?');
    expect(s.pieces.map((p) => p.key)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('accepts two options only right after a sentence end or separator', () => {
    expect(splitStemWithOptions('Trái đất quay quanh mặt trời? A. Đúng B. Sai')!.pieces).toHaveLength(2);
    expect(splitStemWithOptions('Nhóm A. Một nhóm B. Khác')).toBeNull();
  });

  it('does not split ordinary sentences', () => {
    expect(splitStemWithOptions('Hãy chọn đáp án phù hợp nhất cho câu hỏi này')).toBeNull();
    expect(splitStemWithOptions('A. đã là phương án đầu dòng')).toBeNull();
  });
});
