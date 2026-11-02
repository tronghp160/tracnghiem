import JSZip from 'jszip';
import { expect, test } from '@playwright/test';
import { register } from './helpers';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

async function bigDocx(count: number): Promise<Buffer> {
  const para = (text: string, hl = false) =>
    `<w:p><w:r>${hl ? '<w:rPr><w:highlight w:val="yellow"/></w:rPr>' : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  let body = para('Chương 1: Bộ đề lớn');
  for (let n = 1; n <= count; n++) {
    body += para(`Câu ${n}: Nội dung câu hỏi số ${n} của bộ đề lớn dùng để thử cuộn danh sách?`);
    for (const [i, k] of ['A', 'B', 'C', 'D'].entries()) {
      body += para(`${k}. Phương án ${k} của câu ${n}`, i === n % 4);
    }
  }
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document ${NS}><w:body>${body}</w:body></w:document>`);
  return Buffer.from(await zip.generateAsync({ type: 'uint8array' }));
}

test('a 700-question deck stays smooth: virtualised list, jump to a question, batch save', async ({ page }) => {
  test.setTimeout(180_000);
  await register(page);
  await page.goto('/import');
  await page.getByTestId('file-input').setInputFiles({
    name: 'bo-de-lon.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: await bigDocx(700),
  });
  await page.getByTestId('start-import').click();
  await expect(page.getByTestId('summary-headline')).toContainText('700 câu', { timeout: 60_000 });
  await page.getByTestId('save-deck').click();
  await page.waitForURL(/review/, { timeout: 120_000 });
  await expect(page.getByTestId('review-counts')).toContainText('700 câu');

  // only a window of cards is rendered
  await expect(page.getByTestId('virtual-list')).toBeVisible();
  expect(await page.locator('[data-testid^="question-"]:not([data-testid="qmenu"])').count()).toBeLessThan(60);

  // search jumps to a far question, and its answer can be changed
  await page.getByTestId('search').fill('Câu 650');
  const q = page.getByTestId('question-650');
  await expect(q).toBeVisible();
  await q.getByTestId('option-letter-A').click();
  await expect(q.getByTestId('option-letter-A')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('save-status')).toBeVisible({ timeout: 20_000 });

  await page.reload();
  await page.getByTestId('search').fill('Câu 650');
  await expect(page.getByTestId('question-650').getByTestId('option-letter-A')).toHaveAttribute('aria-pressed', 'true');
});
