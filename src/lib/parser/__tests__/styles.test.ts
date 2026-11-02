import { describe, expect, it } from 'vitest';
import { StyleResolver, mergeRPr, readRPr, toRunFormat } from '../docx/styles';
import { parseXml } from '../docx/xml';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const styles = (inner: string) => `<w:styles ${NS}>${inner}</w:styles>`;
const rpr = (inner: string) => readRPr(parseXml(`<w:rPr ${NS}>${inner}</w:rPr>`).documentElement);

describe('readRPr', () => {
  it('reads highlight / colour / bold / underline / italic', () => {
    const r = rpr('<w:highlight w:val="yellow"/><w:color w:val="ff0000"/><w:b/><w:u w:val="single"/><w:i/>');
    expect(toRunFormat(r)).toEqual({
      highlight: 'yellow',
      color: 'FF0000',
      bold: true,
      underline: true,
      italic: true,
    });
  });

  it('treats val=0/false/off and none/auto as switched off', () => {
    const r = rpr('<w:highlight w:val="none"/><w:color w:val="auto"/><w:b w:val="0"/><w:u w:val="none"/><w:i w:val="false"/>');
    expect(toRunFormat(r)).toEqual({});
    expect(r.bold).toBe(false);
    expect(r.highlight).toBeNull();
  });

  it('ignores white / auto shading fills but keeps real fills', () => {
    expect(toRunFormat(rpr('<w:shd w:val="clear" w:fill="FFFFFF"/>'))).toEqual({});
    expect(toRunFormat(rpr('<w:shd w:val="clear" w:fill="auto"/>'))).toEqual({});
    expect(toRunFormat(rpr('<w:shd w:val="clear" w:fill="ffff00"/>'))).toEqual({ shading: 'FFFF00' });
  });

  it('keeps theme colours as theme:<name>', () => {
    expect(toRunFormat(rpr('<w:color w:val="auto" w:themeColor="accent1"/>'))).toEqual({ color: 'theme:accent1' });
  });

  it('falls back to bCs / iCs', () => {
    expect(toRunFormat(rpr('<w:bCs/><w:iCs/>'))).toEqual({ bold: true, italic: true });
  });

  it('handles an empty / missing rPr', () => {
    expect(readRPr(null)).toEqual({});
    expect(mergeRPr({ bold: true }, {})).toEqual({ bold: true });
  });
});

describe('StyleResolver', () => {
  const xml = styles(`
    <w:docDefaults><w:rPrDefault><w:rPr><w:color w:val="333333"/></w:rPr></w:rPrDefault></w:docDefaults>
    <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
    <w:style w:type="paragraph" w:styleId="Base"><w:name w:val="Base"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:highlight w:val="green"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="Derived"><w:name w:val="Derived"/><w:basedOn w:val="Base"/><w:rPr><w:b w:val="0"/><w:i/></w:rPr></w:style>
    <w:style w:type="character" w:styleId="Red"><w:name w:val="Red"/><w:rPr><w:color w:val="FF0000"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>
    <w:style w:type="paragraph" w:styleId="H3"><w:name w:val="heading 3"/></w:style>
    <w:style w:type="paragraph" w:styleId="TitleS"><w:name w:val="Title"/></w:style>
    <w:style w:type="paragraph" w:styleId="Numbered"><w:name w:val="Numbered"/><w:pPr><w:numPr><w:numId w:val="3"/></w:numPr></w:pPr></w:style>
    <w:style w:type="paragraph" w:styleId="LoopA"><w:name w:val="LoopA"/><w:basedOn w:val="LoopB"/><w:rPr><w:u/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="LoopB"><w:name w:val="LoopB"/><w:basedOn w:val="LoopA"/></w:style>`);
  const r = new StyleResolver(xml);

  it('starts from docDefaults and the default paragraph style', () => {
    expect(r.runFormat(r.paragraphBase(undefined), undefined, {})).toEqual({ color: '333333' });
  });

  it('inherits through basedOn and lets derived styles switch properties off', () => {
    const base = r.paragraphBase('Derived');
    expect(r.runFormat(base, undefined, {})).toEqual({ color: '333333', highlight: 'green', italic: true });
    expect(r.runFormat(r.paragraphBase('Base'), undefined, {})).toMatchObject({ bold: true });
  });

  it('applies character styles over the paragraph style and direct formatting over both', () => {
    const base = r.paragraphBase('Base');
    expect(r.runFormat(base, 'Red', {}).color).toBe('FF0000');
    expect(r.runFormat(base, 'Red', { color: '00FF00' }).color).toBe('00FF00');
    expect(r.runFormat(base, undefined, { bold: false }).bold).toBeUndefined();
  });

  it('survives circular basedOn chains', () => {
    expect(() => r.paragraphBase('LoopA')).not.toThrow();
    expect(r.runFormat(r.paragraphBase('LoopA'), undefined, {}).underline).toBe(true);
  });

  it('resolves outline levels from explicit values and built-in names', () => {
    expect(r.outlineLevel('Heading1')).toBe(0);
    expect(r.outlineLevel('H3')).toBe(2);
    expect(r.outlineLevel('TitleS')).toBe(0);
    expect(r.outlineLevel('Base')).toBeUndefined();
    expect(r.outlineLevel(undefined)).toBeUndefined();
  });

  it('exposes style names and style-level numbering', () => {
    expect(r.styleName('Heading1')).toBe('heading 1');
    expect(r.styleName('nope')).toBeUndefined();
    expect(r.styleNumPr('Numbered')).toEqual({ numId: '3', ilvl: undefined });
    expect(r.styleNumPr('Base')).toBeUndefined();
  });

  it('works without a styles part', () => {
    const empty = new StyleResolver(null);
    expect(empty.runFormat(empty.paragraphBase('X'), undefined, { bold: true })).toEqual({ bold: true });
  });
});
