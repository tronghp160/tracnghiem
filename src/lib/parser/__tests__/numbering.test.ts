import { describe, expect, it } from 'vitest';
import { NumberingEngine, formatNumber, toLetters, toRoman } from '../docx/numbering';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function engine(inner: string) {
  return new NumberingEngine(`<w:numbering ${NS}>${inner}</w:numbering>`);
}

const quizList = `
<w:abstractNum w:abstractNumId="0">
  <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="Câu %1."/></w:lvl>
  <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2."/><w:rPr><w:b/><w:color w:val="FF0000"/></w:rPr></w:lvl>
  <w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="lowerRoman"/><w:lvlText w:val="%1.%2.%3)"/></w:lvl>
</w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>`;

describe('NumberingEngine', () => {
  it('counts decimal items and formats "Câu %1."', () => {
    const e = engine(quizList);
    expect(e.next('1', 0)?.text).toBe('Câu 1.');
    expect(e.next('1', 0)?.text).toBe('Câu 2.');
    expect(e.next('1', 0)?.text).toBe('Câu 3.');
  });

  it('restarts deeper levels when a higher level advances', () => {
    const e = engine(quizList);
    e.next('1', 0);
    expect(e.next('1', 1)?.text).toBe('A.');
    expect(e.next('1', 1)?.text).toBe('B.');
    e.next('1', 0);
    expect(e.next('1', 1)?.text).toBe('A.');
  });

  it('reports the label kind and the level run format', () => {
    const e = engine(quizList);
    e.next('1', 0);
    const lab = e.next('1', 1)!;
    expect(lab.kind).toBe('upperLetter');
    expect(lab.fmt).toEqual({ bold: true, color: 'FF0000' });
    expect(e.next('1', 0)?.kind).toBe('decimal');
  });

  it('builds multi-level texts and roman numerals', () => {
    const e = engine(quizList);
    e.next('1', 0);
    e.next('1', 1);
    const l = e.next('1', 2)!;
    expect(l.text).toBe('1.A.i)');
    expect(l.kind).toBe('roman');
  });

  it('uses startOverride as its own sequence per w:num', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
      <w:num w:numId="2"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num>`);
    expect(e.next('1', 0)?.text).toBe('1.');
    expect(e.next('1', 0)?.text).toBe('2.');
    expect(e.next('2', 0)?.text).toBe('5.');
    expect(e.next('2', 0)?.text).toBe('6.');
    expect(e.next('1', 0)?.text).toBe('3.');
  });

  it('shares one sequence between w:num elements of the same abstractNum', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
      <w:num w:numId="2"><w:abstractNumId w:val="0"/></w:num>`);
    e.next('1', 0);
    expect(e.next('2', 0)?.text).toBe('2.');
  });

  it('honours the level start value', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="10"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1)"/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>`);
    expect(e.next('1', 0)?.text).toBe('10)');
  });

  it('returns null for numId 0, unknown ids and missing levels', () => {
    const e = engine(quizList);
    expect(e.next('0', 0)).toBeNull();
    expect(e.next('99', 0)).toBeNull();
    expect(e.next('1', 7)).toBeNull();
    expect(new NumberingEngine(null).next('1', 0)).toBeNull();
    expect(e.hasNum('1')).toBe(true);
    expect(e.hasNum('2')).toBe(false);
  });

  it('flags bullets', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>`);
    expect(e.next('1', 0)?.kind).toBe('bullet');
  });

  it('finds the level bound to a paragraph style', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0">
        <w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
        <w:lvl w:ilvl="1"><w:pStyle w:val="Heading2"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/></w:lvl>
      </w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>`);
    expect(e.levelForStyle('1', 'Heading2')).toBe(1);
    expect(e.levelForStyle('1', 'Other')).toBeUndefined();
    expect(e.levelForStyle('9', 'Heading2')).toBeUndefined();
  });

  it('uses Arabic numerals for earlier levels with w:isLgl', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0">
        <w:lvl w:ilvl="0"><w:numFmt w:val="upperRoman"/><w:lvlText w:val="%1."/></w:lvl>
        <w:lvl w:ilvl="1"><w:isLgl/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/></w:lvl>
      </w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>`);
    e.next('1', 0);
    e.next('1', 0);
    expect(e.next('1', 1)?.text).toBe('2.1');
  });

  it('applies a full lvlOverride definition', () => {
    const e = engine(`
      <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/>
        <w:lvlOverride w:ilvl="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%1)"/></w:lvl></w:lvlOverride>
      </w:num>`);
    expect(e.next('1', 0)?.text).toBe('A)');
  });
});

describe('number formatting', () => {
  it('converts letters like Word (26 → Z, 27 → AA)', () => {
    expect(toLetters(1, true)).toBe('A');
    expect(toLetters(26, true)).toBe('Z');
    expect(toLetters(27, true)).toBe('AA');
    expect(toLetters(2, false)).toBe('b');
    expect(toLetters(0, true)).toBe('0');
  });
  it('converts roman numerals', () => {
    expect(toRoman(4, true)).toBe('IV');
    expect(toRoman(1994, true)).toBe('MCMXCIV');
    expect(toRoman(9, false)).toBe('ix');
    expect(toRoman(0, true)).toBe('0');
  });
  it('formats by numFmt', () => {
    expect(formatNumber(3, 'decimal')).toBe('3');
    expect(formatNumber(3, 'decimalZero')).toBe('03');
    expect(formatNumber(12, 'decimalZero')).toBe('12');
    expect(formatNumber(3, 'upperLetter')).toBe('C');
    expect(formatNumber(3, 'lowerLetter')).toBe('c');
    expect(formatNumber(3, 'upperRoman')).toBe('III');
    expect(formatNumber(3, 'lowerRoman')).toBe('iii');
    expect(formatNumber(3, 'none')).toBe('');
    expect(formatNumber(3, 'vietnameseCounting')).toBe('3');
  });
});
