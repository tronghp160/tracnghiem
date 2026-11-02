import { expect, test, type Page } from '@playwright/test';
import { PASSWORD, login, register, uploadAndRead } from './helpers';

async function readyDeck(page: Page) {
  await uploadAndRead(page, '01-highlight-yellow.docx');
  await page.getByTestId('save-deck').click();
  await page.waitForURL(/\/review/);
  await page.getByTestId('finish-review').click();
  await page.getByTestId('confirm-finalize').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
}

test('quick-fix the answer key from the study screen updates grading and statistics', async ({ page }) => {
  await register(page);
  await readyDeck(page);
  await page.getByTestId('mode-practice').click();
  await page.getByRole('button', { name: '10', exact: true }).click();
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/study\?session=/);

  // Câu 1: the file says B, but the owner realises it should be A
  await page.getByTestId('option-0').click();
  await expect(page.getByTestId('option-0')).toHaveAttribute('data-state', 'wrong');
  await page.getByTestId('report').click();
  await expect(page.getByTestId('quick-fix')).toBeVisible();
  await page.getByTestId('fix-option-0').click();
  await page.getByTestId('quick-fix-save').click();
  await expect(page.getByTestId('option-0')).toHaveAttribute('data-state', 'correct');
  await expect(page.getByTestId('feedback')).toContainText('Chính xác');

  await page.waitForTimeout(800);
  await page.getByTestId('exit-study').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
  await expect(page.getByTestId('correct-percent')).toHaveText('100%'); // re-graded with the new key
  await expect(page.getByTestId('mode-wrong')).toBeDisabled();

  // the review screen shows the answer as chosen by hand
  await page.getByTestId('edit-deck').click();
  const q1 = page.getByTestId('question-1');
  await expect(q1.getByTestId('option-letter-A')).toHaveAttribute('aria-pressed', 'true');
  await expect(q1.getByText('Bạn đã chọn', { exact: true })).toBeVisible();
});

test('results page: fix the answer of a wrong question', async ({ page }) => {
  await register(page);
  await readyDeck(page);
  await page.getByTestId('mode-exam').click();
  await page.getByRole('button', { name: '10', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Trộn thứ tự câu hỏi' }).click(); // exams shuffle by default → keep Câu 1 first
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/study\?session=/);
  await page.getByTestId('option-3').click(); // Câu 1 → D (wrong, answer is B)
  await page.getByTestId('submit-exam').click();
  await page.getByTestId('confirm-submit').click();
  await page.waitForURL(/\/results\//);
  await expect(page.getByTestId('score')).toHaveText('0/10 đúng');

  await page.getByRole('button', { name: /^Câu 1 / }).first().click();
  await page.getByTestId('fix-answer').click();
  await page.getByTestId('fix-option-3').click();
  await page.getByTestId('quick-fix-save').click();
  await expect(page.getByTestId('score')).toHaveText('1/10 đúng');
});

test('settings: rename and change password', async ({ page }) => {
  const email = await register(page, { name: 'Tên Cũ' });
  await page.goto('/settings');
  await page.getByLabel('Tên hiển thị').fill('Tên Mới Của Tôi');
  await page.getByRole('button', { name: 'Lưu tên' }).click();
  await expect(page.getByText('Đã đổi tên hiển thị')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Menu tài khoản' })).toContainText('Tên Mới Của Tôi');

  await page.getByLabel('Mật khẩu hiện tại').fill('sai-mat-khau');
  await page.getByLabel('Mật khẩu mới (tối thiểu 8 ký tự)').fill('matkhau-moi-999');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('matkhau-moi-999');
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByText('Mật khẩu không đúng.')).toBeVisible();

  await page.getByLabel('Mật khẩu hiện tại').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByText('Đã đổi mật khẩu')).toBeVisible();

  // sign out, old password fails, new one works
  await page.getByRole('button', { name: 'Menu tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await page.waitForURL('**/login');
  await login(page, email, PASSWORD);
  await expect(page.getByText('Email hoặc mật khẩu không đúng.')).toBeVisible();
  await login(page, email, 'matkhau-moi-999');
  await page.waitForURL('**/dashboard');
});

test('reports page is reachable and empty for a new user', async ({ page }) => {
  await register(page);
  await page.goto('/reports');
  await expect(page.getByText('Chưa có báo lỗi nào')).toBeVisible();
});
