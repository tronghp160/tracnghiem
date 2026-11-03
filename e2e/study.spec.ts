import { expect, test, type Page } from '@playwright/test';
import { register, uploadAndRead } from './helpers';

/** Imports a fixture, finishes the review and lands on the deck page. */
async function readyDeck(page: Page, file = '01-highlight-yellow.docx') {
  await uploadAndRead(page, file);
  await page.getByTestId('save-deck').click();
  await page.waitForURL(/\/review/);
  await page.getByTestId('finish-review').click();
  await page.getByTestId('confirm-finalize').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
  return page.url();
}

async function startPractice(page: Page, opts: { chapterIndex?: number; count?: number } = {}) {
  if (opts.chapterIndex !== undefined) {
    await page.getByTestId('chapter-practice').nth(opts.chapterIndex).click();
  } else {
    await page.getByTestId('mode-practice').click();
  }
  await expect(page.getByTestId('setup-dialog')).toBeVisible();
  if (opts.count) await page.getByRole('button', { name: String(opts.count), exact: true }).click();
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=/);
}

test.describe('study permissions & deck lifecycle', () => {
  test('another user cannot open or answer my study session', async ({ page, browser }) => {
    await register(page);
    await readyDeck(page);
    await startPractice(page, { count: 10 });
    const url = page.url();
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await register(other);
    expect((await other.goto(url))?.status()).toBe(404);
    await ctx.close();
  });

  test('a draft deck cannot be studied yet and points back to the review', async ({ page }) => {
    await register(page);
    await uploadAndRead(page, '01-highlight-yellow.docx');
    await page.getByTestId('save-deck').click();
    await page.waitForURL(/\/review/);
    const deckUrl = page.url().replace('/review', '');
    await page.goto(deckUrl);
    await expect(page.getByText('Bộ đề chưa đối chiếu xong')).toBeVisible();
    await expect(page.getByTestId('mode-practice')).toHaveCount(0);
  });

  test('rename and delete a deck from its page', async ({ page }) => {
    await register(page);
    await readyDeck(page);
    await page.getByTestId('deck-menu').click();
    await page.getByRole('menuitem', { name: 'Đổi tên' }).click();
    await page.getByRole('textbox', { name: 'Tên bộ đề' }).fill('Triết học – đề cương');
    await page.getByRole('button', { name: 'Lưu' }).click();
    await expect(page.getByTestId('deck-title')).toHaveText('Triết học – đề cương');

    await page.getByTestId('deck-menu').click();
    await page.getByRole('menuitem', { name: 'Xoá bộ đề' }).click();
    await page.getByRole('button', { name: 'Xoá bộ đề' }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByRole('heading', { name: 'Bạn chưa có bộ đề nào' })).toBeVisible();
  });
});
