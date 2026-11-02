// Generates PDF fixtures (and *.expected.json) for the experimental PDF import.
// Run with: pnpm fixtures:pdf   (needs Arial from the Windows font folder, only when regenerating)
import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFName, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  LETTERS,
  chapterTitles,
  expectedFrom,
  makeChapter,
  type Ch,
  type Expected,
} from './fixture-content';

const OUT_DIR = path.join(process.cwd(), 'fixtures', 'generated-pdf');
const FONT_DIR = process.env.PDF_FONT_DIR ?? 'C:/Windows/Fonts';

type RGB = [number, number, number];
const YELLOW: RGB = [1, 1, 0];
const RED: RGB = [1, 0, 0];

interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: RGB;
  bg?: RGB;
  underline?: boolean;
  /** horizontal gap (pt) inserted before this run */
  gap?: number;
}
interface PLine {
  runs: Run[];
  size?: number;
  /** extra vertical space before the line (paragraph spacing) */
  before?: number;
}

const run = (text: string, extra: Partial<Run> = {}): Run => ({ text, ...extra });
const plain = (text: string, size?: number, before?: number): PLine => ({ runs: [run(text)], size, before });

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

interface RenderOptions {
  header?: string;
  pageNumbers?: boolean;
  /** called for every page right after it is created */
  onPage?: (page: PDFPage, index: number) => void;
}

async function render(lines: PLine[], opts: RenderOptions = {}): Promise<{ doc: PDFDocument; pages: PDFPage[]; positions: Map<number, { page: number; x: number; y: number; width: number; size: number }[]> }> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fonts: Fonts = {
    regular: await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, 'arial.ttf')), { subset: true }),
    bold: await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, 'arialbd.ttf')), { subset: true }),
    italic: await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, 'ariali.ttf')), { subset: true }),
  };
  const W = 595;
  const H = 842;
  const margin = 56;
  const pages: PDFPage[] = [];
  const positions = new Map<number, { page: number; x: number; y: number; width: number; size: number }[]>();

  const newPage = () => {
    const p = doc.addPage([W, H]);
    pages.push(p);
    if (opts.header) p.drawText(opts.header, { x: margin, y: H - 32, size: 9, font: fonts.regular, color: rgb(0.35, 0.35, 0.35) });
    if (opts.pageNumbers) {
      p.drawText(`Trang ${pages.length}`, { x: W / 2 - 18, y: 28, size: 10, font: fonts.regular });
    }
    opts.onPage?.(p, pages.length - 1);
    return p;
  };

  let page = newPage();
  let y = H - margin - 10;
  lines.forEach((line, lineIndex) => {
    const size = line.size ?? 12;
    y -= size * 1.5 + (line.before ?? 0);
    if (y < margin + 20) {
      page = newPage();
      y = H - margin - 10 - size * 1.5;
    }
    let x = margin;
    const placed: { page: number; x: number; y: number; width: number; size: number }[] = [];
    for (const r of line.runs) {
      x += r.gap ?? 0;
      const font = r.bold ? fonts.bold : r.italic ? fonts.italic : fonts.regular;
      const width = font.widthOfTextAtSize(r.text, size);
      if (r.bg) page.drawRectangle({ x: x - 1, y: y - size * 0.25, width: width + 2, height: size * 1.2, color: rgb(...r.bg) });
      page.drawText(r.text, { x, y, size, font, color: r.color ? rgb(...r.color) : rgb(0, 0, 0) });
      if (r.underline) page.drawRectangle({ x, y: y - size * 0.14, width, height: 0.7, color: r.color ? rgb(...r.color) : rgb(0, 0, 0) });
      placed.push({ page: pages.length - 1, x, y, width, size });
      x += width;
    }
    positions.set(lineIndex, placed);
  });
  return { doc, pages, positions };
}

// ---------------------------------------------------------------------------------------
// layouts
// ---------------------------------------------------------------------------------------

type Marking = 'highlight' | 'colorBold' | 'underline' | 'none';

function markedRun(text: string, marking: Marking, marked: boolean): Run {
  if (!marked) return run(text);
  switch (marking) {
    case 'highlight':
      return run(text, { bg: YELLOW });
    case 'colorBold':
      return run(text, { color: RED, bold: true });
    case 'underline':
      return run(text, { underline: true });
    default:
      return run(text);
  }
}

function standardLines(chapters: Ch[], marking: Marking, extra: { answerLine?: boolean } = {}): PLine[] {
  const out: PLine[] = [];
  for (const ch of chapters) {
    if (ch.title) out.push({ runs: [run(ch.title, { bold: true })], size: 15, before: 10 });
    for (const q of ch.qs) {
      out.push({ runs: [run(`Câu ${q.n}: ${q.stem}`, { bold: true })], before: 4 });
      q.opts.forEach((o, k) => out.push({ runs: [markedRun(`${LETTERS[k]}. ${o}`, marking, q.ans.includes(k))] }));
      if (extra.answerLine) out.push(plain(`Đáp án: ${q.ans.map((i) => LETTERS[i]).join(', ')}`));
    }
  }
  return out;
}

function threeChapters(): Ch[] {
  return chapterTitles.map((t, i) => makeChapter(i + 1, t, 8));
}

interface PdfFixture {
  name: string;
  build: () => Promise<{ bytes: Uint8Array; expected?: Expected }>;
}
const fixtures: PdfFixture[] = [];
const add = (name: string, build: PdfFixture['build']) => fixtures.push({ name, build });

const common = { header: 'ĐỀ CƯƠNG ÔN TẬP — CHỦ NGHĨA XÃ HỘI KHOA HỌC', pageNumbers: true };

add('p01-highlight', async () => {
  const chs = threeChapters();
  const { doc } = await render(standardLines(chs, 'highlight'), common);
  return {
    bytes: await doc.save(),
    expected: expectedFrom(chs, { description: 'PDF nhiều trang, đáp án nền tô vàng (hình chữ nhật), có số trang và tiêu đề lặp lại', markingFeature: 'shading' }),
  };
});

add('p02-color-bold', async () => {
  const chs = threeChapters();
  const { doc } = await render(standardLines(chs, 'colorBold'), common);
  return { bytes: await doc.save(), expected: expectedFrom(chs, { description: 'Đáp án chữ đỏ + in đậm', markingFeature: 'color' }) };
});

add('p03-underline', async () => {
  const chs = threeChapters();
  const { doc } = await render(standardLines(chs, 'underline'), common);
  return { bytes: await doc.save(), expected: expectedFrom(chs, { description: 'Đáp án gạch chân', markingFeature: 'underline' }) };
});

add('p04-answer-line', async () => {
  const chs = [makeChapter(1, chapterTitles[0], 10), makeChapter(2, chapterTitles[1], 10)];
  const { doc } = await render(standardLines(chs, 'none', { answerLine: true }), common);
  return { bytes: await doc.save(), expected: expectedFrom(chs, { description: 'Không tô màu, có dòng "Đáp án: B"', markingFeature: 'answerLine' }) };
});

add('p05-inline-options', async () => {
  const chs = [makeChapter(1, chapterTitles[0], 8), makeChapter(2, chapterTitles[1], 6)];
  const out: PLine[] = [];
  for (const ch of chs) {
    out.push({ runs: [run(ch.title!, { bold: true })], size: 15, before: 10 });
    for (const q of ch.qs) {
      out.push({ runs: [run(`Câu ${q.n}: ${q.stem}`, { bold: true })], before: 4 });
      const part = (k: number, gap = 0) => ({ ...markedRun(`${LETTERS[k]}. ${q.opts[k].slice(0, 28)}`, 'highlight', q.ans.includes(k)), gap });
      out.push({ runs: [part(0), part(1, 40)] });
      out.push({ runs: [part(2), part(3, 40)] });
    }
  }
  // options are shortened to fit two per line: the expected texts are not asserted, only answers
  const { doc } = await render(out, common);
  return { bytes: await doc.save(), expected: expectedFrom(chs, { description: 'Hai phương án trên một dòng (cách nhau khoảng trắng lớn), chỉ tô một phần dòng', markingFeature: 'shading' }) };
});

add('p06-wrapped', async () => {
  const chs = [makeChapter(1, chapterTitles[0], 8)];
  const out: PLine[] = [{ runs: [run(chs[0].title!, { bold: true })], size: 15, before: 10 }];
  for (const q of chs[0].qs) {
    // stems and options wrap onto a second visual line; paragraphs are separated by extra spacing
    const stem = `Câu ${q.n}: ${q.stem}`;
    const cut = stem.lastIndexOf(' ', 45);
    out.push({ runs: [run(stem.slice(0, cut), { bold: true })], before: 8 });
    out.push({ runs: [run(stem.slice(cut + 1), { bold: true })], before: -4 });
    q.opts.forEach((o, k) => {
      const text = `${LETTERS[k]}. ${o}`;
      const c = text.lastIndexOf(' ', 40);
      const marked = q.ans.includes(k);
      out.push({ runs: [markedRun(text.slice(0, c), 'highlight', marked)], before: 2 });
      out.push({ runs: [markedRun(text.slice(c + 1), 'highlight', marked)], before: -4 });
    });
  }
  const { doc } = await render(out, common);
  return { bytes: await doc.save(), expected: expectedFrom(chs, { description: 'Câu hỏi và phương án xuống dòng (wrap), đáp án tô nền trên hai dòng', markingFeature: 'shading' }) };
});

add('p07-scanned', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  page.drawRectangle({ x: 50, y: 50, width: 495, height: 740, color: rgb(0.9, 0.9, 0.9) }); // an "image" with no text
  return { bytes: await doc.save() };
});

add('p08-annotation', async () => {
  const chs = [makeChapter(1, chapterTitles[0], 6)];
  const { doc, pages, positions } = await render(standardLines(chs, 'none')); // one page, no header / numbers
  // highlight annotations (what a PDF reader's highlighter adds) over the correct options
  const context = doc.context;
  const byPage = new Map<number, ReturnType<typeof context.register>[]>();
  let lineNo = 1; // line 0 is the chapter title
  for (const q of chs[0].qs) {
    lineNo++; // the stem
    for (let k = 0; k < q.opts.length; k++, lineNo++) {
      if (!q.ans.includes(k)) continue;
      const placed = positions.get(lineNo)![0];
      const rect = [placed.x - 1, placed.y - placed.size * 0.25, placed.x + placed.width + 1, placed.y + placed.size * 0.95];
      const annot = context.obj({
        Type: 'Annot',
        Subtype: 'Highlight',
        Rect: rect,
        QuadPoints: [rect[0], rect[3], rect[2], rect[3], rect[0], rect[1], rect[2], rect[1]],
        C: [1, 0.92, 0.2],
        F: 4,
      });
      const list = byPage.get(placed.page) ?? [];
      list.push(context.register(annot));
      byPage.set(placed.page, list);
    }
  }
  for (const [pageIndex, refs] of byPage) {
    pages[pageIndex].node.set(PDFName.of('Annots'), context.obj(refs));
  }
  return { bytes: await doc.save(), expected: expectedFrom(chs, { description: 'Không tô trong nội dung; đáp án được đánh dấu bằng chú thích Highlight', markingFeature: 'shading' }) };
});

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const f of fixtures) {
    const { bytes, expected } = await f.build();
    fs.writeFileSync(path.join(OUT_DIR, `${f.name}.pdf`), bytes);
    if (expected) fs.writeFileSync(path.join(OUT_DIR, `${f.name}.expected.json`), JSON.stringify(expected, null, 2) + '\n');
    console.log(`✓ ${f.name}.pdf${expected ? ` (${expected.totalQuestions} câu)` : ''}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
