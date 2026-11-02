import { expect, test } from '@playwright/test';
import { register, uploadAndRead } from './helpers';

test.describe('import wizard', () => {
  test('register → empty dashboard → import fixture 01 → summary → save', async ({ page }) => {
    await register(page);
    await expect(page.getByRole('heading', { name: 'Bạn chưa có bộ đề nào' })).toBeVisible();

    await uploadAndRead(page, '01-highlight-yellow.docx');
    await expect(page.getByTestId('summary-headline')).toContainText('30 câu');
    await expect(page.getByTestId('summary-headline')).toContainText('3 chương');
    await expect(page.getByTestId('summary-marking')).toContainText('tô nền (highlight) màu vàng');
    await expect(page.getByTestId('summary-marking')).toContainText('30/30');
    await expect(page.getByTestId('summary-issues')).toContainText('Không có câu nào lỗi');

    await page.getByTestId('save-deck').click();
    await page.waitForURL(/\/decks\/[0-9a-f-]+\/review/);
    await expect(page.getByRole('heading', { name: '01-highlight-yellow' })).toBeVisible();
    await expect(page.getByText('30 câu · 3 chương')).toBeVisible();

    await page.goto('/dashboard');
    await expect(page.getByText('Cần kiểm tra')).toBeVisible();
    await expect(page.getByText('30 câu hỏi')).toBeVisible();
  });

  test('a .doc file is refused with instructions', async ({ page }) => {
    await register(page);
    await page.goto('/import');
    await page.getByTestId('file-input').setInputFiles({
      name: 'cu.doc',
      mimeType: 'application/msword',
      buffer: Buffer.from('x'),
    });
    await expect(page.getByText('Save As')).toBeVisible();
  });

  test('a file that is not really a docx shows a friendly error', async ({ page }) => {
    await register(page);
    await page.goto('/import');
    await page.getByTestId('file-input').setInputFiles({
      name: 'hong.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('this is not a zip file'),
    });
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('import-error')).toContainText('không phải định dạng .docx');
  });

  test('marking hint re-reads the file without uploading it again', async ({ page }) => {
    await register(page);
    await uploadAndRead(page, '03-bold.docx');
    await expect(page.getByTestId('summary-marking')).toContainText('in đậm');
    await page.getByLabel('Đáp án không đúng kiểu này?').click();
    await page.getByRole('option', { name: 'Gạch chân' }).click();
    await expect(page.getByTestId('summary-issues')).toContainText('30 câu cần bạn kiểm tra');
  });

  test('pasted text works with * markers', async ({ page }) => {
    await register(page);
    await page.goto('/import');
    await page.getByRole('tab', { name: 'Dán văn bản' }).click();
    await page.getByLabel('Nội dung đề cương').fill(
      ['Chương 1: Thử', 'Câu 1: Hai cộng hai?', 'A. 3', '*B. 4', 'C. 5', 'Câu 2: Một cộng một?', 'A. 1', 'B. 2 *', 'C. 3'].join('\n'),
    );
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('summary-headline')).toContainText('2 câu');
    await expect(page.getByTestId('summary-marking')).toContainText('2/2');
  });

  test('many files: one chapter per file', async ({ page }) => {
    await register(page);
    await uploadAndRead(page, '09-answer-line.docx', '12-no-chapter.docx');
    await expect(page.getByTestId('summary-headline')).toContainText('60 câu');
    await expect(page.getByTestId('summary-headline')).toContainText('2 chương');
  });
});
