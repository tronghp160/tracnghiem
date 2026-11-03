import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

async function main() {
  const screenshotDir = path.join(process.cwd(), 'docs', 'screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  // 1. Mobile context 375x812
  console.log('1. Setting up mobile context (375x812)...');
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    locale: 'vi-VN',
  });
  const page = await mobileContext.newPage();

  const email = `r4-${Date.now()}@example.com`;
  const password = 'matkhau-12345';

  console.log('2. Registering user on mobile...');
  await page.goto('http://localhost:3000/register');
  await page.getByLabel('Họ tên').fill('Nguyễn Văn A');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)').fill(password);
  await page.getByLabel('Nhập lại mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.waitForURL('**/dashboard');

  console.log('3. Importing sample fixture...');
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

  console.log('4. Starting Practice Session...');
  await page.getByTestId('mode-practice').click();
  await page.waitForSelector('[data-testid="start-session"]');
  await page.getByTestId('start-session').click();

  await page.waitForURL(/\/attempts\/[0-9a-f-]+/);
  console.log('Practice Attempt URL:', page.url());

  // Navigate to Question 3
  console.log('5. Navigating to question 3...');
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q2');
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q3');

  // Question 3: deliberately pick option c (wrong answer)
  console.log('6. Picking wrong option (c) on question 3...');
  const radioC = page.locator('input[type="radio"]').nth(2);
  await radioC.click();
  await page.waitForTimeout(500);

  // Click "Kiểm tra"
  console.log('7. Clicking "Kiểm tra"...');
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await page.waitForTimeout(1000);

  console.log('8. Capturing mobile screenshot at Question 3 (matching Appendix A.2)...');
  await page.screenshot({
    path: path.join(screenshotDir, 'r4-practice-mobile-q3.png'),
    fullPage: false,
  });

  // Open mobile Navigation Sheet
  console.log('9. Opening mobile navigation sheet...');
  await page.getByRole('button', { name: 'Điều hướng' }).click();
  await page.waitForSelector('[data-slot="sheet-content"]');
  await page.waitForTimeout(500);

  console.log('10. Capturing mobile navigation sheet (6 columns, red bottom on Q3)...');
  await page.screenshot({
    path: path.join(screenshotDir, 'r4-practice-mobile-navsheet.png'),
    fullPage: false,
  });

  // Tap Question 1 from the sheet
  console.log('11. Selecting Question 1 from mobile sheet...');
  const q1Button = page.locator('[data-slot="sheet-content"]').getByRole('button', { name: /^Câu 1,/ });
  await q1Button.click();
  await page.waitForSelector('#q1');
  await page.waitForTimeout(500);

  // On Question 1, pick correct answer (option b) and click "Kiểm tra"
  console.log('12. Answering Question 1 correctly and clicking "Kiểm tra"...');
  const radioQ1B = page.locator('input[type="radio"]').nth(1);
  await radioQ1B.click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await page.waitForTimeout(1000);

  // 2. Desktop context to capture the dual green/red grid
  console.log('13. Capturing desktop view (1280x800) showing practice feedback & sidebar colors...');
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'vi-VN',
    storageState: await mobileContext.storageState(),
  });
  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto(page.url());
  await desktopPage.waitForSelector('#q1');
  await desktopPage.waitForTimeout(500);

  await desktopPage.screenshot({
    path: path.join(screenshotDir, 'r4-practice-desktop-checked.png'),
    fullPage: false,
  });

  await browser.close();
  console.log('Step R4 tests and screenshots captured successfully!');
}

main().catch((err) => {
  console.error('Error in R4 capture:', err);
  process.exit(1);
});
