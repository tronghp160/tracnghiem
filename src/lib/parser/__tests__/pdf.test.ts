import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDF_WARNING, ParseError, parsePdf, readPdfLines, type ParseResult } from '../index';

const DIR = path.join(process.cwd(), 'fixtures', 'generated-pdf');

interface Expected {
  totalQuestions: number;
  chapters: { title?: string; numbers: number[]; correct: string[][] }[];
  markingFeature?: string;
}

const names = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.pdf') && fs.existsSync(path.join(DIR, f.replace(/\.pdf$/, '.expected.json'))))
  .map((f) => f.replace(/\.pdf$/, ''))
  .sort();

const bytes = (name: string) => new Uint8Array(fs.readFileSync(path.join(DIR, `${name}.pdf`)));

describe('PDF fixtures', () => {
  it('has the generated fixtures', () => {
    expect(names.length).toBeGreaterThanOrEqual(7);
  });

  for (const name of names) {
    const expected = JSON.parse(fs.readFileSync(path.join(DIR, `${name}.expected.json`), 'utf8')) as Expected;
    describe(name, () => {
      let result: ParseResult;
      it('reads chapters, question numbers and answers', async () => {
        result = await parsePdf(bytes(name), { fileName: `${name}.pdf` });
        expect(result.summary.totalQuestions).toBe(expected.totalQuestions);
        expect(result.chapters.length).toBe(expected.chapters.length);
        expected.chapters.forEach((ec, i) => {
          const ch = result.chapters[i];
          if (ec.title) expect(ch.title).toBe(ec.title);
          expect(ch.questions.map((q) => q.originalNumber)).toEqual(ec.numbers);
          expect(ch.questions.map((q) => q.correctKeys)).toEqual(ec.correct);
        });
      });

      it('detects the marking method, reports no problems and carries the experimental notice', async () => {
        result ??= await parsePdf(bytes(name), { fileName: `${name}.pdf` });
        if (expected.markingFeature) expect(result.summary.markingMethod.feature).toBe(expected.markingFeature);
        for (const q of result.chapters.flatMap((c) => c.questions)) {
          expect(q.issues.map((i) => i.code), `Câu ${q.originalNumber}`).toEqual([]);
        }
        expect(result.summary.warnings).toContain(PDF_WARNING);
        expect(result.summary.warnings.filter((w) => w.includes('đoạn văn không thuộc'))).toEqual([]);
      });
    });
  }
});

describe('PDF details', () => {
  it('drops page numbers and the header repeated on every page', async () => {
    const { lines, pages } = await readPdfLines(bytes('p01-highlight'));
    expect(pages).toBe(4);
    expect(lines.some((l) => /^Trang \d+$/.test(l.text))).toBe(false);
    expect(lines.some((l) => l.text.startsWith('ĐỀ CƯƠNG ÔN TẬP'))).toBe(false);
    expect(lines.filter((l) => l.text.startsWith('Chương ')).length).toBe(3);
  });

  it('reads the highlight as shading, the colour as colour and the bold from the font', async () => {
    const hl = (await readPdfLines(bytes('p01-highlight'))).lines.find((l) => l.text.startsWith('B. '))!;
    expect(hl.segments[0].fmt.shading).toBe('FFFF00');
    const cb = (await readPdfLines(bytes('p02-color-bold'))).lines.find((l) => /^[ABCD]\. /.test(l.text) && l.segments[0].fmt.color)!;
    expect(cb.segments[0].fmt).toMatchObject({ color: 'FF0000', bold: true });
    const stem = (await readPdfLines(bytes('p01-highlight'))).lines.find((l) => l.text.startsWith('Câu 1:'))!;
    expect(stem.segments[0].fmt.bold).toBe(true);
    expect(stem.segments[0].fmt.shading).toBeUndefined();
  });

  it('reads underlines drawn as thin rules', async () => {
    const lines = (await readPdfLines(bytes('p03-underline'))).lines;
    const underlined = lines.filter((l) => l.segments.some((s) => s.fmt.underline));
    expect(underlined.length).toBe(24); // one answer per question
    expect(underlined.every((l) => /^[ABCD]\. /.test(l.text))).toBe(true);
  });

  it('splits two options on one line at the big gap (tab) and keeps per-option shading', async () => {
    const line = (await readPdfLines(bytes('p05-inline-options'))).lines.find((l) => l.text.startsWith('A. '))!;
    expect(line.text).toContain('\tB. ');
    expect(new Set(line.segments.map((s) => s.fmt.shading))).toEqual(new Set([undefined, 'FFFF00']));
  });

  it('marks paragraph gaps as blank lines but not wrapped continuation lines', async () => {
    const lines = (await readPdfLines(bytes('p06-wrapped'))).lines;
    const stem = lines.findIndex((l) => l.text.startsWith('Câu 1:'));
    expect(lines[stem].blankBefore).not.toBe(true); // first stem follows a heading with normal spacing
    expect(lines[stem + 1].blankBefore).not.toBe(true); // second visual line of the same stem
  });

  it('gives a helpful error for scans and non-PDF files', async () => {
    await expect(parsePdf(bytes('p07-scanned'), { fileName: 'scan.pdf' })).rejects.toMatchObject({
      name: 'ParseError',
      code: 'EMPTY',
      message: expect.stringContaining('scan'),
    });
    const err = await readPdfLines(new TextEncoder().encode('đây không phải pdf')).catch((e) => e);
    expect(err).toBeInstanceOf(ParseError);
    expect(err.code).toBe('NOT_PDF');
  });

  it('can be re-parsed with another marking hint without reading the file again', async () => {
    const { lines } = await readPdfLines(bytes('p01-highlight'));
    const { reparse } = await import('../index');
    const forced = reparse(lines, { fileName: 'x.pdf', markingHint: 'shading' });
    expect(forced.chapters.flatMap((c) => c.questions).every((q) => q.correctKeys.length === 1)).toBe(true);
    const none = reparse(lines, { fileName: 'x.pdf', markingHint: 'answerLine' });
    expect(none.chapters.flatMap((c) => c.questions).every((q) => q.correctKeys.length === 0)).toBe(true);
  });
});
