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
  await page.waitForURL(/\/study\?session=/);
}

test.describe('study', () => {
  test('practice chapter 1: instant feedback, finish, results, redo the wrong ones', async ({ page }) => {
    await register(page);
    await readyDeck(page);
    await expect(page.getByTestId('total-questions')).toHaveText('30');
    await expect(page.getByTestId('mode-wrong')).toBeDisabled();

    await startPractice(page, { chapterIndex: 0 });
    await expect(page.getByTestId('position')).toHaveText('Câu 1/10');

    // Câu 1's answer is B (index 1). Answer 1 wrongly (A) then everything else correctly.
    const answerIndex = [1, 2, 3, 0, 1, 2, 3, 0, 1, 2]; // fixture 01: (n*5 + 8*3) % 4 … verified through the UI below
    for (let n = 0; n < 10; n++) {
      const stem = await page.getByTestId('stem').innerText();
      expect(stem).toContain(`câu ${n + 1})`);
      if (n === 0) {
        await page.getByTestId('option-0').click(); // A → wrong
        await expect(page.getByTestId('option-0')).toHaveAttribute('data-state', 'wrong');
        await expect(page.getByTestId('option-1')).toHaveAttribute('data-state', 'missed');
        await expect(page.getByTestId('feedback')).toContainText('Chưa đúng');
        await expect(page.getByTestId('option-2')).toBeDisabled(); // locked after answering
      } else {
        await page.getByTestId(`option-${answerIndex[n]}`).click();
        await expect(page.getByTestId(`option-${answerIndex[n]}`)).toHaveAttribute('data-state', 'correct');
        await expect(page.getByTestId('feedback')).toContainText('Chính xác');
      }
      await page.getByTestId('next').click();
    }
    await page.waitForURL(/\/results\//);
    await expect(page.getByTestId('score')).toHaveText('9/10 đúng');
    await expect(page.getByTestId('percent')).toHaveText('90%');
    await expect(page.getByText('Các câu cần xem lại (1)')).toBeVisible();

    // redo the wrong ones
    await page.getByTestId('redo-wrong').click();
    await page.waitForURL(/\/study\?session=/);
    await expect(page.getByTestId('position')).toHaveText('Câu 1/1');
    await page.getByTestId('option-1').click();
    await expect(page.getByTestId('option-1')).toHaveAttribute('data-state', 'correct');
    await page.getByTestId('next').click();
    await page.waitForURL(/\/results\//);
    await expect(page.getByTestId('score')).toHaveText('1/1 đúng');

    // deck progress reflects both sessions; the wrong list is empty again
    await page.getByRole('link', { name: 'Về bộ đề' }).click();
    await expect(page.getByTestId('done-percent')).toHaveText('33%');
    await expect(page.getByTestId('correct-percent')).toHaveText('100%');
    await expect(page.getByTestId('mode-wrong')).toBeDisabled();
  });

  test('refreshing in the middle keeps the progress, then "Tiếp tục phiên dở" resumes', async ({ page }) => {
    await register(page);
    await readyDeck(page);
    await startPractice(page, { count: 10 });
    await page.getByTestId('option-1').click();
    await page.getByTestId('next').click();
    await page.getByTestId('option-0').click();
    await expect(page.getByTestId('position')).toHaveText('Câu 2/10');
    await expect(page.getByTestId('option-0')).toHaveAttribute('data-state', /wrong|correct/);

    await page.waitForTimeout(1000); // let the answers reach the server
    await page.reload();
    await expect(page.getByTestId('position')).toHaveText('Câu 3/10'); // resumes at the first unanswered question
    await page.getByTestId('prev').click();
    await expect(page.getByTestId('option-1')).toBeDisabled(); // answered questions stay locked
    await page.getByTestId('exit-study').click();
    await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
    await expect(page.getByTestId('resume')).toContainText('Tiếp tục phiên dở (2/10)');
    await page.getByTestId('resume').click();
    await page.waitForURL(/\/study\?session=/);
    await expect(page.getByTestId('position')).toHaveText('Câu 3/10');
  });

  test('exam: options can be changed, navigator, unanswered warning, grading only at the end', async ({ page }) => {
    await register(page);
    await readyDeck(page);
    await page.getByTestId('mode-exam').click();
    await page.getByRole('button', { name: '10', exact: true }).click();
    await page.getByTestId('start-session').click();
    await page.waitForURL(/\/study\?session=/);
    await expect(page.getByTestId('timer')).toBeVisible();
    await expect(page.getByTestId('timer')).toContainText(/(10:00|09:5[0-9])/);

    // no instant feedback; choose, then change mind
    await page.getByTestId('option-0').click();
    await expect(page.getByTestId('option-0')).toHaveAttribute('data-state', 'selected');
    await page.getByTestId('option-1').click();
    await expect(page.getByTestId('option-1')).toHaveAttribute('data-state', 'selected');
    await expect(page.getByTestId('option-0')).toHaveAttribute('data-state', 'idle');
    await expect(page.getByTestId('feedback')).toHaveCount(0);

    // jump through the navigator, star a question
    await page.getByTestId('open-navigator').click();
    await expect(page.getByTestId('navigator').getByRole('button')).toHaveCount(10);
    await page.getByRole('button', { name: 'Câu 5', exact: true }).click();
    await expect(page.getByTestId('position')).toHaveText('Câu 5/10');
    await page.getByTestId('star').click();
    await expect(page.getByTestId('star')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('submit-exam').click();
    await expect(page.getByText('Bạn còn 9 câu chưa trả lời')).toBeVisible();
    await page.getByTestId('confirm-submit').click();
    await page.waitForURL(/\/results\//);
    await expect(page.getByTestId('score')).toContainText('/10 đúng');

    // the starred question shows up in "Câu đánh dấu ★"
    await page.getByRole('link', { name: 'Về bộ đề' }).click();
    await expect(page.getByTestId('mode-starred')).toBeEnabled();
    await page.getByTestId('mode-starred').click();
    await page.getByTestId('start-session').click();
    await page.waitForURL(/\/study\?session=/);
    await expect(page.getByTestId('position')).toHaveText('Câu 1/1');
  });

  test('shuffled options keep their order after a refresh and are graded by the original key', async ({ page }) => {
    await register(page);
    await readyDeck(page);
    await page.getByTestId('mode-practice').click();
    await page.getByRole('button', { name: '10', exact: true }).click();
    await page.getByRole('checkbox', { name: /Trộn phương án/ }).click();
    await page.getByTestId('start-session').click();
    await page.waitForURL(/\/study\?session=/);

    const texts = await page.locator('[data-testid^="option-"]').allInnerTexts();
    await page.reload();
    expect(await page.locator('[data-testid^="option-"]').allInnerTexts()).toEqual(texts);

    // find the correct option by clicking each in a fresh question until feedback says "Chính xác" is reachable:
    // the correct text for Câu 1 contains "thứ 2" (answer B = "Nhận định thứ 2 …") whatever its displayed letter
    const correctIndex = texts.findIndex((t) => t.includes('Nhận định thứ 2'));
    expect(correctIndex).toBeGreaterThanOrEqual(0);
    await page.getByTestId(`option-${correctIndex}`).click();
    await expect(page.getByTestId('feedback')).toContainText('Chính xác');
  });

  test('keyboard shortcuts: letters choose, Enter goes next, S stars', async ({ page }) => {
    await register(page);
    await readyDeck(page);
    await startPractice(page, { count: 10 });
    await page.keyboard.press('b');
    await expect(page.getByTestId('option-1')).toHaveAttribute('data-state', 'correct');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('position')).toHaveText('Câu 2/10');
    await page.keyboard.press('s');
    await expect(page.getByTestId('star')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('position')).toHaveText('Câu 1/10');
  });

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
