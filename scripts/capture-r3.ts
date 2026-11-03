import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

async function main() {
  const screenshotDir = path.join(process.cwd(), 'docs', 'screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  const email = `r3-${Date.now()}@example.com`;
  const password = 'matkhau-12345';

  console.log('1. Registering user...');
  await page.goto('http://localhost:3000/register');
  await page.getByLabel('Họ tên').fill('Nguyễn Văn A');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)').fill(password);
  await page.getByLabel('Nhập lại mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.waitForURL('**/dashboard');

  console.log('2. Importing sample fixture...');
  await page.goto('http://localhost:3000/import');
  const fixtureFile = path.join(process.cwd(), 'fixtures', 'generated', '01-highlight-yellow.docx');
  await page.getByTestId('file-input').setInputFiles(fixtureFile);
  await page.getByTestId('start-import').click();
  await page.waitForSelector('[data-testid="summary-headline"]', { timeout: 60000 });

  await page.getByTestId('save-deck').click();
  await page.waitForURL(/\/review/);
  await page.getByTestId('finish-review').click();
  await page.getByTestId('confirm-finalize').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);

  console.log('3. Starting Exam Session...');
  await page.getByTestId('mode-exam').click();
  await page.waitForSelector('[data-testid="start-session"]');
  await page.getByTestId('start-session').click();

  // Wait for attempts page
  await page.waitForURL(/\/attempts\/[0-9a-f-]+/);
  console.log('Attempt URL:', page.url());

  // Wait for attempt screen to mount
  await page.waitForSelector('#q1');

  console.log('4. Navigating and answering questions...');
  // Answer question 1
  const firstRadioQ1 = page.locator('input[type="radio"]').first();
  await firstRadioQ1.click();
  await page.waitForTimeout(600);

  // Go to question 2
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q2');
  const secondRadioQ2 = page.locator('input[type="radio"]').nth(1);
  await secondRadioQ2.click();
  await page.waitForTimeout(600);

  // Go to question 3
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q3');
  // Select option b (index 1) on question 3
  const radioB = page.locator('input[type="radio"]').nth(1);
  await radioB.click();
  await page.waitForTimeout(600);

  // Flag question 4 (navigate to q4, flag it, navigate back to q3)
  console.log('5. Flagging question 4...');
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q4');
  await page.getByRole('button', { name: /Đặt cờ/ }).click();
  await page.waitForTimeout(600);

  // Go back to question 3
  await page.getByRole('button', { name: 'Trang trước' }).click();
  await page.waitForSelector('#q3');
  await page.waitForTimeout(500);

  console.log('6. Taking desktop screenshot at question 3 (matching Appendix A.1)...');
  await page.screenshot({
    path: path.join(screenshotDir, 'r3-exam-desktop-q3.png'),
    fullPage: false,
  });

  console.log('7. Refreshing page to verify persistence...');
  await page.reload();
  await page.waitForSelector('#q3');
  await page.waitForTimeout(500);

  await page.screenshot({
    path: path.join(screenshotDir, 'r3-exam-refreshed-q3.png'),
    fullPage: false,
  });

  await browser.close();
  console.log('R3 screenshot tests completed successfully!');
}

main().catch((err) => {
  console.error('Error during R3 capture:', err);
  process.exit(1);
});
