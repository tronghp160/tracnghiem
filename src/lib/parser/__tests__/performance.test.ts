import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocx } from '../index';
import { HL, buildDocx, p } from './helpers';

function bigDocument(questionCount: number): string {
  const parts: string[] = [];
  for (let n = 1; n <= questionCount; n++) {
    if ((n - 1) % 100 === 0) parts.push(p(`Chương ${(n - 1) / 100 + 1}: Phần số ${(n - 1) / 100 + 1}`));
    parts.push(p(`Câu ${n}: Nội dung câu hỏi số ${n} thuộc phần ${Math.ceil(n / 100)}, nhận định nào đúng?`));
    ['A', 'B', 'C', 'D'].forEach((k, i) =>
      parts.push(p([[`${k}. Phương án ${k} của câu ${n} với một đoạn mô tả đủ dài`, i === n % 4 ? HL : '']])),
    );
  }
  return parts.join('');
}

describe('performance', () => {
  it('parses a 1000-question document in under 3 seconds', async () => {
    const data = await buildDocx(bigDocument(1000));
    const t0 = performance.now();
    const result = await parseDocx(data, { fileName: 'big.docx' });
    const elapsed = performance.now() - t0;
    expect(result.summary.totalQuestions).toBe(1000);
    expect(result.summary.totalChapters).toBe(10);
    expect(result.summary.markingMethod.coverage).toBe(1);
    expect(result.chapters[3].questions[5].originalNumber).toBe(306);
    expect(result.chapters[3].questions[5].correctKeys).toEqual(['C']); // 306 % 4 === 2
    expect(elapsed).toBeLessThan(3000);
  });
});

// Real files placed by the project owner in fixtures/real/ are only smoke-tested (summary printed, nothing asserted).
const realDir = path.join(process.cwd(), 'fixtures', 'real');
const realFiles = fs.existsSync(realDir) ? fs.readdirSync(realDir).filter((f) => f.toLowerCase().endsWith('.docx')) : [];

describe.skipIf(realFiles.length === 0)('real files (smoke)', () => {
  for (const f of realFiles) {
    it(`parses ${f} without throwing`, async () => {
      const buf = fs.readFileSync(path.join(realDir, f));
      const r = await parseDocx(new Uint8Array(buf), { fileName: f });
      const answered = r.chapters.reduce((n, c) => n + c.questions.filter((q) => q.correctKeys.length).length, 0);
      console.log(
        `[real] ${f}: ${r.summary.totalQuestions} câu / ${r.summary.totalChapters} chương, ` +
          `đáp án ${answered}/${r.summary.totalQuestions} (${r.summary.markingMethod.label}), ${r.summary.durationMs} ms`,
      );
      expect(r.summary.totalQuestions).toBeGreaterThanOrEqual(0);
    });
  }
});
