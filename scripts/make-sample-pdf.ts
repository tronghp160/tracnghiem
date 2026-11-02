// Generates the sample exam outline as a PDF (answers highlighted in yellow):  pnpm exec tsx scripts/make-sample-pdf.ts
import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { chapters } from './sample-content';

const FONT_DIR = process.env.PDF_FONT_DIR ?? 'C:/Windows/Fonts';
const LETTERS = ['A', 'B', 'C', 'D'];

/** Splits text into lines no wider than `maxWidth`. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > maxWidth && current) {
      lines.push(current);
      current = w;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}

async function main() {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, 'arial.ttf')), { subset: true });
  const bold = await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, 'arialbd.ttf')), { subset: true });

  const W = 595;
  const H = 842;
  const margin = 56;
  const maxWidth = W - margin * 2;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - margin;
  let pageNo = 1;
  const footer = () => page.drawText(`Trang ${pageNo}`, { x: W / 2 - 18, y: 28, size: 10, font: regular });
  const ensure = (needed: number) => {
    if (y - needed < margin) {
      footer();
      page = doc.addPage([W, H]);
      pageNo++;
      y = H - margin;
    }
  };

  for (const ch of chapters) {
    ensure(40);
    y -= 14;
    for (const line of wrap(ch.title, bold, 15, maxWidth)) {
      page.drawText(line, { x: margin, y, size: 15, font: bold });
      y -= 22;
    }
    ch.questions.forEach((q, i) => {
      const stem = wrap(`Câu ${i + 1}: ${q.stem}`, bold, 12, maxWidth);
      ensure(stem.length * 18 + 4 * 20);
      y -= 6;
      for (const line of stem) {
        page.drawText(line, { x: margin, y, size: 12, font: bold });
        y -= 18;
      }
      q.options.forEach((o, k) => {
        const lines = wrap(`${LETTERS[k]}. ${o}`, regular, 12, maxWidth - 14);
        for (const line of lines) {
          if (k === q.answer) {
            const w = regular.widthOfTextAtSize(line, 12);
            page.drawRectangle({ x: margin + 14 - 1, y: y - 3, width: w + 2, height: 15, color: rgb(1, 1, 0) });
          }
          page.drawText(line, { x: margin + 14, y, size: 12, font: regular });
          y -= 17;
        }
      });
    });
  }
  footer();

  const outDir = path.join(process.cwd(), 'samples');
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, 'De-cuong-CNXHKH-mau.pdf');
  fs.writeFileSync(file, await doc.save());
  console.log(`Đã tạo ${file} (${pageNo} trang)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
