import { expect, test } from '@playwright/test';
import { register } from './helpers';

// the PDF reader runs pdf.js inside the parser Web Worker: this checks it bundles and works in a real browser
test.describe('PDF import (experimental)', () => {
  test('a highlighted PDF is read, flagged as experimental, saved and studied', async ({ page }) => {
    await register(page);
    await page.goto('/import');
    await page.getByTestId('file-input').setInputFiles('fixtures/generated-pdf/p01-highlight.pdf');
    await expect(page.getByText('Thử nghiệm', { exact: true })).toBeVisible();
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('summary-headline')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('summary-headline')).toContainText('24 câu');
    await expect(page.getByTestId('summary-headline')).toContainText('3 chương');
    await expect(page.getByTestId('summary-marking')).toContainText('tô nền (shading) màu vàng');
    await expect(page.getByTestId('summary-marking')).toContainText('24/24');
    await expect(page.getByText('File PDF được đọc ở chế độ thử nghiệm')).toBeVisible();
    await expect(page.getByTestId('summary-issues')).toContainText('Không có câu nào lỗi');

    // forcing another marking method re-reads the cached lines (no second parse of the PDF)
    await page.getByLabel('Đáp án không đúng kiểu này?').click();
    await page.getByRole('option', { name: 'Gạch chân' }).click();
    await expect(page.getByTestId('summary-issues')).toContainText('24 câu cần bạn kiểm tra');
    await page.getByLabel('Đáp án không đúng kiểu này?').click();
    await page.getByRole('option', { name: /Tự động/ }).click();
    await expect(page.getByTestId('summary-issues')).toContainText('Không có câu nào lỗi');

    await page.getByTestId('save-deck').click();
    await page.waitForURL(/\/review/);
    await expect(page.getByTestId('review-counts')).toContainText('24 câu · 3 chương');
    // the source view shows the shading read from the PDF
    const q = page.getByTestId('question-1');
    await expect(q.getByTestId('option-letter-B')).toHaveAttribute('aria-pressed', 'true');
    await q.getByRole('button', { name: 'Xem đoạn gốc' }).click();
    await expect(q.getByTestId('source-preview').locator('span[style*="background-color"]')).toHaveCount(1);
  });

  test('the other PDF fixtures (colour+bold, underline, answer lines, inline options, wrapped lines, annotations)', async ({ page }) => {
    await register(page);
    const expectations: [string, string, RegExp][] = [
      ['p02-color-bold.pdf', '24 câu', /chữ màu đỏ/],
      ['p03-underline.pdf', '24 câu', /gạch chân/],
      ['p04-answer-line.pdf', '20 câu', /Đáp án:/],
      ['p05-inline-options.pdf', '14 câu', /tô nền/],
      ['p06-wrapped.pdf', '8 câu', /tô nền/],
      ['p08-annotation.pdf', '6 câu', /tô nền/],
    ];
    for (const [file, count, marking] of expectations) {
      await page.goto('/import');
      await page.getByTestId('file-input').setInputFiles(`fixtures/generated-pdf/${file}`);
      await page.getByTestId('start-import').click();
      await expect(page.getByTestId('summary-headline'), file).toContainText(count, { timeout: 90_000 });
      await expect(page.getByTestId('summary-marking'), file).toContainText(marking);
      await expect(page.getByTestId('summary-issues'), file).toContainText('Không có câu nào lỗi');
    }
  });

  test('a scanned PDF and a broken PDF show friendly errors', async ({ page }) => {
    await register(page);
    await page.goto('/import');
    await page.getByTestId('file-input').setInputFiles('fixtures/generated-pdf/p07-scanned.pdf');
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('import-error')).toContainText('bản scan', { timeout: 90_000 });

    await page.getByRole('button', { name: 'Bỏ p07-scanned.pdf' }).click(); // files accumulate in the list
    await page.getByTestId('file-input').setInputFiles({
      name: 'hong.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 this is not really a pdf'),
    });
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('import-error')).toContainText('không phải PDF hợp lệ', { timeout: 90_000 });
  });

  test('a Word file and a PDF can be imported together (one chapter per file)', async ({ page }) => {
    await register(page);
    await page.goto('/import');
    await page.getByTestId('file-input').setInputFiles(['fixtures/generated/09-answer-line.docx', 'fixtures/generated-pdf/p04-answer-line.pdf']);
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('summary-headline')).toContainText('40 câu', { timeout: 90_000 });
    await expect(page.getByTestId('summary-headline')).toContainText('2 chương');
    await expect(page.getByText('File PDF được đọc ở chế độ thử nghiệm')).toBeVisible();
  });
});

