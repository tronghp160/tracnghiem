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
  await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=/);

  // Câu 1: the file says B, but the owner realises it should be A
  await page.locator('#q1 input[type="radio"]').nth(0).check();
  await page.waitForTimeout(600);
  await page.locator('#q1').getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(page.getByText('Câu trả lời của bạn chưa đúng.')).toBeVisible();

  await page.locator('#q1').getByRole('button', { name: 'Sửa câu này' }).click();
  await expect(page.getByTestId('quick-fix')).toBeVisible();
  await page.getByTestId('fix-option-0').click();
  await page.getByTestId('quick-fix-save').click();
  await expect(page.getByText('Câu trả lời của bạn đúng.')).toBeVisible();

  await page.waitForTimeout(800);
  await page.getByRole('link', { name: '01-highlight-yellow' }).click();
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
  const shuffleBox = page.getByRole('checkbox', { name: 'Trộn thứ tự câu hỏi' });
  if (await shuffleBox.isChecked()) {
    await shuffleBox.click();
  }
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=/);
  await page.locator('#q1 input[type="radio"]').nth(3).check(); // Câu 1 → D (wrong, answer is B)
  await page.waitForTimeout(600);
  await page.goto(page.url().replace(/\?page=0.*/, '/summary'));
  await page.waitForURL(/\/summary/);
  await page.getByRole('button', { name: 'Nộp bài và kết thúc' }).first().click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Nộp bài và kết thúc' }).click();
  await page.waitForURL(/\/review/);
  await expect(page.getByText('0,00/10,00')).toBeVisible();

  await page.locator('#q1').getByRole('button', { name: 'Báo lỗi / Sửa câu' }).click();
  await page.getByTestId('fix-option-3').click();
  await page.getByTestId('quick-fix-save').click();
  await expect(page.getByText('1,00/10,00')).toBeVisible();
});

test('settings: rename and change password', async ({ page }) => {
  const email = await register(page, { name: 'Tên Cũ' });
  await page.goto('/settings');
  await page.getByLabel('Tên hiển thị').fill('Tên Mới Của Tôi');
  await page.getByRole('button', { name: 'Lưu tên' }).click();
  await expect(page.getByText('Đã đổi tên hiển thị')).toBeVisible();

  await page.getByLabel('Mật khẩu hiện tại').fill(PASSWORD);
  await page.getByLabel('Mật khẩu mới (tối thiểu 8 ký tự)').fill('matkhau-moi-12345');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('matkhau-moi-12345');
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByText('Đã đổi mật khẩu')).toBeVisible();

  // signs in with the new password
  await page.getByRole('button', { name: 'Menu tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await login(page, email, 'matkhau-moi-12345');
  await page.waitForURL('**/dashboard');
});

test('reports page is reachable and empty for a new user', async ({ page }) => {
  await register(page);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Báo lỗi nhận được' })).toBeVisible();
  await expect(page.getByText('Chưa có báo lỗi nào')).toBeVisible();
});
