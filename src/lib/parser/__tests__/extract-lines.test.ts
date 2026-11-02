import { describe, expect, it } from 'vitest';
import { readDocxLines } from '../index';
import { ParseError } from '../types';
import { HL, buildDocx, p } from './helpers';
import JSZip from 'jszip';

async function lines(body: string, parts: Parameters<typeof buildDocx>[1] = {}) {
  return readDocxLines(await buildDocx(body, parts));
}

describe('readDocxLines', () => {
  it('reads runs with their direct formatting and merges equal neighbours', async () => {
    const ls = await lines(
      p([
        ['A. ', ''],
        ['hello ', HL],
        ['world', HL],
        [' plain'],
      ]),
    );
    expect(ls).toHaveLength(1);
    expect(ls[0].text).toBe('A. hello world plain');
    expect(ls[0].segments).toEqual([
      { text: 'A. ', fmt: {} },
      { text: 'hello world', fmt: { highlight: 'yellow' } },
      { text: ' plain', fmt: {} },
    ]);
  });

  it('applies paragraph and character styles', async () => {
    const styles = `
      <w:style w:type="paragraph" w:styleId="Answer"><w:name w:val="Answer"/><w:rPr><w:b/></w:rPr></w:style>
      <w:style w:type="character" w:styleId="Hot"><w:name w:val="Hot"/><w:rPr><w:color w:val="FF0000"/></w:rPr></w:style>`;
    const body =
      `<w:p><w:pPr><w:pStyle w:val="Answer"/></w:pPr><w:r><w:rPr><w:rStyle w:val="Hot"/></w:rPr><w:t>x</w:t></w:r></w:p>`;
    const ls = await lines(body, { styles });
    expect(ls[0].segments[0].fmt).toEqual({ bold: true, color: 'FF0000' });
    expect(ls[0].styleName).toBe('Answer');
  });

  it('converts tabs, drops deleted text, keeps inserted text, and skips field instructions', async () => {
    const body = `<w:p>
      <w:r><w:t>A.</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>one</w:t></w:r>
      <w:del><w:r><w:delText>gone</w:delText></w:r></w:del>
      <w:ins><w:r><w:t> added</w:t></w:r></w:ins>
      <w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>7</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>
    </w:p>`;
    const ls = await lines(body);
    expect(ls[0].text).toBe('A.\tone added7');
  });

  it('reads hyperlinks, smart tags and content controls', async () => {
    const body = `<w:p><w:hyperlink><w:r><w:t>link </w:t></w:r></w:hyperlink><w:smartTag><w:r><w:t>tag </w:t></w:r></w:smartTag><w:sdt><w:sdtContent><w:r><w:t>sdt</w:t></w:r></w:sdtContent></w:sdt></w:p>
      <w:sdt><w:sdtContent>${p('Block level')}</w:sdtContent></w:sdt>`;
    const ls = await lines(body);
    expect(ls.map((l) => l.text)).toEqual(['link tag sdt', 'Block level']);
  });

  it('splits soft line breaks into separate lines and ignores page breaks', async () => {
    const body = `<w:p><w:r><w:t>A. one</w:t></w:r><w:r><w:br/></w:r><w:r><w:t>B. two</w:t></w:r><w:r><w:br w:type="page"/></w:r><w:r><w:cr/></w:r><w:r><w:t>C. three</w:t></w:r></w:p>`;
    const ls = await lines(body);
    expect(ls.map((l) => l.text)).toEqual(['A. one', 'B. two', 'C. three']);
    expect(ls.map((l) => l.index)).toEqual([0, 1, 2]);
  });

  it('keeps the format of each soft-broken part', async () => {
    const body = `<w:p><w:r><w:t>A. one</w:t></w:r><w:r><w:rPr>${HL}</w:rPr><w:br/><w:t>B. two</w:t></w:r></w:p>`;
    const ls = await lines(body);
    expect(ls[0].segments[0].fmt).toEqual({});
    expect(ls[1].segments[0].fmt).toEqual({ highlight: 'yellow' });
  });

  it('flags the first line after an empty paragraph as blankBefore', async () => {
    const ls = await lines(p('one') + '<w:p/>' + p('two') + p('three'));
    expect(ls.map((l) => !!l.blankBefore)).toEqual([false, true, false]);
  });

  it('maps symbols, no-break hyphens and normalises odd spaces and NFD text', async () => {
    const body = `<w:p><w:r><w:sym w:font="Wingdings" w:char="F0FC"/><w:t>Tiế x</w:t><w:noBreakHyphen/><w:sym w:char="F0AA"/></w:r></w:p>`;
    const ls = await lines(body);
    expect(ls[0].text).toBe('✓Tiế x-');
  });

  it('reads paragraph shading, heading levels and tables with cell shading', async () => {
    const styles = `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>`;
    const body =
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chương 1</w:t></w:r></w:p>` +
      p('shaded', '<w:shd w:val="clear" w:fill="ffff00"/><w:outlineLvl w:val="2"/>') +
      `<w:tbl><w:tr>
         <w:tc><w:tcPr><w:shd w:val="clear" w:fill="00FF00"/></w:tcPr>${p('c1')}</w:tc>
         <w:tc>${p('c2')}<w:tbl><w:tr><w:tc>${p('nested')}</w:tc></w:tr></w:tbl></w:tc>
       </w:tr></w:tbl>${p('after')}`;
    const ls = await lines(body, { styles });
    expect(ls[0].outlineLevel).toBe(0);
    expect(ls[1].paraShading).toBe('FFFF00');
    expect(ls[1].outlineLevel).toBe(2);
    const c1 = ls.find((l) => l.text === 'c1')!;
    expect(c1.cellShading).toBe('00FF00');
    expect(c1.inTable).toEqual({ tableIndex: 0, row: 0, col: 0 });
    expect(ls.find((l) => l.text === 'c2')!.inTable).toEqual({ tableIndex: 0, row: 0, col: 1 });
    expect(ls.find((l) => l.text === 'nested')!.inTable?.tableIndex).toBe(1);
    expect(ls.find((l) => l.text === 'after')!.inTable).toBeUndefined();
    expect(ls.find((l) => l.text === 'after')!.blankBefore).toBe(true);
  });

  describe('list labels', () => {
    const numbering = `
      <w:abstractNum w:abstractNumId="0">
        <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="Câu %1."/></w:lvl>
        <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2."/></w:lvl>
      </w:abstractNum>
      <w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
      <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>`;
    const num = (id: number, lvl: number) => `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${id}"/></w:numPr>`;

    it('computes labels for numbered paragraphs, including the paragraph-mark format', async () => {
      const body =
        p('Stem one', num(1, 0)) +
        p('first', num(1, 1) + `<w:rPr>${HL}</w:rPr>`) +
        p('second', num(1, 1)) +
        p('Stem two', num(1, 0)) +
        p('again', num(1, 1));
      const ls = await lines(body, { numbering });
      expect(ls.map((l) => l.listLabel?.text)).toEqual(['Câu 1.', 'A.', 'B.', 'Câu 2.', 'A.']);
      expect(ls[1].listLabel?.fmt).toEqual({ highlight: 'yellow' });
      expect(ls[1].listLabel?.kind).toBe('upperLetter');
    });

    it('counts empty numbered paragraphs and keeps them as lines', async () => {
      const body = `<w:p><w:pPr>${num(1, 0)}</w:pPr></w:p>` + p('real', num(1, 0));
      const ls = await lines(body, { numbering });
      expect(ls.map((l) => l.listLabel?.text)).toEqual(['Câu 1.', 'Câu 2.']);
      expect(ls[0].text).toBe('');
    });

    it('ignores bullets and numId 0', async () => {
      const body = p('bullet', num(2, 0)) + p('off', num(0, 0)) + p('plain');
      const ls = await lines(body, { numbering });
      expect(ls.every((l) => l.listLabel === undefined)).toBe(true);
    });

    it('takes numbering from the paragraph style, using the level bound to that style', async () => {
      const styles = `<w:style w:type="paragraph" w:styleId="Chap"><w:name w:val="Chap"/><w:pPr><w:numPr><w:numId w:val="3"/></w:numPr></w:pPr></w:style>`;
      const numbering2 = `
        <w:abstractNum w:abstractNumId="5">
          <w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
          <w:lvl w:ilvl="1"><w:pStyle w:val="Chap"/><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="Chương %2:"/></w:lvl>
        </w:abstractNum>
        <w:num w:numId="3"><w:abstractNumId w:val="5"/></w:num>`;
      const body = `<w:p><w:pPr><w:pStyle w:val="Chap"/></w:pPr><w:r><w:t>Nhập môn</w:t></w:r></w:p>`;
      const ls = await lines(body, { styles, numbering: numbering2 });
      expect(ls[0].listLabel?.text).toBe('Chương 1:');
    });
  });
});

describe('unzipDocx errors', () => {
  it('rejects a file that is not a zip', async () => {
    await expect(readDocxLines(new TextEncoder().encode('not a zip'))).rejects.toMatchObject({
      name: 'ParseError',
      code: 'NOT_DOCX',
    });
  });

  it('rejects a zip without word/document.xml (e.g. an .xlsx)', async () => {
    const zip = new JSZip();
    zip.file('xl/workbook.xml', '<x/>');
    const buf = await zip.generateAsync({ type: 'uint8array' });
    const err = await readDocxLines(buf).catch((e) => e);
    expect(err).toBeInstanceOf(ParseError);
    expect(err.message).toContain('.docx');
  });

  it('copes with a document without a body', async () => {
    const zip = new JSZip();
    zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>');
    expect(await readDocxLines(await zip.generateAsync({ type: 'uint8array' }))).toEqual([]);
  });
});
