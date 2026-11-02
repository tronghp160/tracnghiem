// Generates a realistic sample exam outline for manual testing:  pnpm exec tsx scripts/make-sample.ts
import fs from 'node:fs';
import path from 'node:path';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { chapters } from './sample-content';

const LETTERS = ['A', 'B', 'C', 'D'];
const children: Paragraph[] = [];
for (const ch of chapters) {
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(ch.title)] }));
  ch.questions.forEach((q, i) => {
    children.push(new Paragraph({ children: [new TextRun({ text: `Câu ${i + 1}: ${q.stem}`, bold: true })] }));
    q.options.forEach((o, k) => {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `${LETTERS[k]}. ${o}`, ...(k === q.answer ? { highlight: 'yellow' as const } : {}) })],
        }),
      );
    });
  });
}

const outDir = path.join(process.cwd(), 'samples');
fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, 'De-cuong-CNXHKH-mau.docx');
Packer.toBuffer(new Document({ sections: [{ children }] })).then((buf) => {
  fs.writeFileSync(file, buf);
  console.log(`Đã tạo ${file} (${chapters.reduce((n, c) => n + c.questions.length, 0)} câu, ${chapters.length} chương)`);
});
