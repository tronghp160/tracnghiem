import { expect, test, type Page } from '@playwright/test';
import { register, uploadAndRead } from './helpers';

async function importFixture(page: Page, name: string) {
  await uploadAndRead(page, name);
  await page.getByTestId('save-deck').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+\/review/);
  await expect(page.getByTestId('review-counts')).toBeVisible();
}

async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-status')).toBeVisible({ timeout: 15_000 });
}

test.describe('review screen', () => {
  test('fixture 01: change an answer with one tap, undo, reload keeps the change', async ({ page }) => {
    await register(page);
    await importFixture(page, '01-highlight-yellow.docx');
    await expect(page.getByTestId('review-counts')).toContainText('30 câu · 3 chương');
    await expect(page.getByTestId('badge-no-errors')).toBeVisible();

    const q1 = page.getByTestId('question-1');
    await expect(q1.getByTestId('option-letter-B')).toHaveAttribute('aria-pressed', 'true');
    await q1.getByTestId('option-letter-C').click();
    await expect(q1.getByTestId('option-letter-C')).toHaveAttribute('aria-pressed', 'true');
    await expect(q1.getByTestId('option-letter-B')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText('Đã đổi đáp án Câu 1: B → C')).toBeVisible();
    await expect(q1.getByText('Bạn đã chọn', { exact: true })).toBeVisible();

    // undo from the toolbar, then change again and let autosave run
    await page.getByTestId('undo').click();
    await expect(q1.getByTestId('option-letter-B')).toHaveAttribute('aria-pressed', 'true');
    await q1.getByTestId('option-letter-D').click();
    await waitSaved(page);

    await page.reload();
    await expect(page.getByTestId('question-1').getByTestId('option-letter-D')).toHaveAttribute('aria-pressed', 'true');
  });

  test('"Xem đoạn gốc" shows the original colours', async ({ page }) => {
    await register(page);
    await importFixture(page, '01-highlight-yellow.docx');
    const q = page.getByTestId('question-2');
    await q.getByRole('button', { name: 'Xem đoạn gốc' }).click();
    const marked = q.getByTestId('source-preview').locator('span[style*="background-color"]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveCSS('background-color', 'rgb(255, 255, 0)');
  });

  test('fixture 13: see all problems, fix them, reload, finish', async ({ page }) => {
    await register(page);
    await importFixture(page, '13-problems.docx');
    await expect(page.getByTestId('badge-errors')).toContainText('2 lỗi');

    // finishing is blocked while errors remain
    await page.getByTestId('finish-review').click();
    await expect(page.getByRole('heading', { name: 'Còn câu chưa xử lý xong' })).toBeVisible();
    await page.getByRole('button', { name: 'Đi tới câu lỗi đầu tiên' }).click();
    await expect(page.getByTestId('question-3')).toBeVisible();

    // fix Câu 3 (no answer) and Câu 5 (two answers) by picking an option
    await page.getByTestId('question-3').getByTestId('option-letter-A').click();
    await page.getByTestId('question-5').getByTestId('option-letter-B').click();
    await expect(page.getByTestId('badge-no-errors')).toBeVisible();
    await expect(page.getByTestId('question-5').getByTestId('issues')).toHaveCount(0);

    // warnings: gap 12→14 and the duplicate are still listed
    await page.getByTestId('filter-warnings').click();
    await expect(page.getByTestId('question-14')).toContainText('Sau Câu 12 là Câu 14');
    await expect(page.getByTestId('question-7')).toContainText('Thiếu phương án C');
    await page.getByTestId('filter-all').click();

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('badge-no-errors')).toBeVisible();
    await expect(page.getByTestId('question-3').getByTestId('option-letter-A')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('finish-review').click();
    await page.getByTestId('confirm-finalize').click();
    await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
    await expect(page.getByTestId('deck-title')).toContainText('13-problems');
  });

  test('fixture 13: finishing can skip the broken questions', async ({ page }) => {
    await register(page);
    await importFixture(page, '13-problems.docx');
    await page.getByTestId('finish-review').click();
    await page.getByRole('button', { name: /Bỏ qua 2 câu lỗi và hoàn tất/ }).click();
    await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
    await expect(page.getByTestId('total-questions')).toHaveText('14');
  });

  test('fixture 11: rename, split and merge chapters; edit a question', async ({ page }) => {
    await register(page);
    await importFixture(page, '11-no-chapter-restart.docx');
    await expect(page.getByTestId('review-counts')).toContainText('30 câu · 3 chương');

    // rename the first chapter
    await page.getByTestId('chapter-menu').click();
    await page.getByRole('menuitem', { name: 'Đổi tên chương' }).click();
    await page.getByRole('textbox', { name: 'Tên chương' }).fill('Triết học');
    await page.getByRole('button', { name: 'Lưu tên' }).click();
    await expect(page.getByTestId('chapter-title')).toHaveText('Triết học');

    // merge chapter 2 into "Triết học"
    await page.getByTestId('chapter-item-1').click();
    await page.getByTestId('chapter-menu').click();
    await page.getByRole('menuitem', { name: 'Gộp với chương trước' }).click();
    await expect(page.getByTestId('review-counts')).toContainText('30 câu · 2 chương');
    await expect(page.getByTestId('chapter-stats')).toContainText('22 câu');
    await expect(page.getByRole('menu')).toBeHidden(); // wait until the previous dropdown has fully closed

    // split it again at Câu 5 (which is the 5th question of the merged chapter)
    await page.getByTestId('chapter-menu').click();
    await page.getByRole('menuitem', { name: 'Tách chương tại câu…' }).click();
    await page.getByLabel('Chương mới bắt đầu từ').click();
    await page.getByRole('option', { name: /^Câu 5 —/ }).first().click();
    await page.getByRole('textbox', { name: 'Tên chương mới' }).fill('Phần tách');
    await page.getByRole('button', { name: 'Tách chương' }).click();
    await expect(page.getByTestId('review-counts')).toContainText('30 câu · 3 chương');
    await expect(page.getByTestId('chapter-title')).toHaveText('Phần tách');

    // edit a question's text
    const first = page.locator('[data-testid^="question-"]').first();
    await first.getByTestId('qmenu').click();
    await page.getByRole('menuitem', { name: /Sửa nội dung/ }).click();
    await page.getByLabel('Phương án A', { exact: true }).fill('Phương án A đã sửa');
    await page.getByTestId('edit-save').click();
    await expect(first).toContainText('Phương án A đã sửa');
    await expect(first).toContainText('Đã sửa');

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('review-counts')).toContainText('30 câu · 3 chương');
    await page.getByTestId('chapter-item-1').click();
    await expect(page.getByTestId('chapter-title')).toHaveText('Phần tách');
    await expect(page.getByText('Phương án A đã sửa')).toBeVisible();
  });

  test('search by "Câu N", compact list and answer-sheet views', async ({ page }) => {
    await register(page);
    await importFixture(page, '01-highlight-yellow.docx');
    await page.getByTestId('search').fill('Câu 7');
    await expect(page.getByTestId('filter-info')).toContainText('3');
    await expect(page.locator('[data-testid^="question-"]')).toHaveCount(3);
    await page.getByTestId('search').fill('');

    await page.getByTestId('view-sheet').click();
    await expect(page.getByTestId('answer-sheet')).toContainText('1-B');
    await page.getByTestId('view-compact').click();
    await page.getByLabel('Chọn Câu 1', { exact: true }).click();
    await page.getByLabel('Chọn Câu 2', { exact: true }).click();
    await page.getByRole('button', { name: 'Bỏ qua các câu này' }).click();
    await page.getByTestId('view-detail').click();
    await expect(page.getByTestId('question-1')).toContainText('Đã bỏ qua');
  });

  test('another user cannot open the review page of someone else\'s deck', async ({ page, browser }) => {
    await register(page);
    await importFixture(page, '01-highlight-yellow.docx');
    const url = page.url();
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await register(other);
    const res = await other.goto(url);
    expect(res?.status()).toBe(404);
    await ctx.close();
  });
});
