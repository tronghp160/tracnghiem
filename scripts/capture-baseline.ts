import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

async function main() {
  const screenshotDir = path.join(process.cwd(), 'docs', 'screenshots', 'baseline');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  const email = `baseline-${Date.now()}@example.com`;
  const password = 'matkhau-12345';

  console.log('1. Registering user...');
  await page.goto('http://localhost:3000/register');
  await page.getByLabel('Họ tên').fill('Sinh Viên Baseline');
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

  console.log('3. Capturing Deck Page...');
  await page.screenshot({ path: path.join(screenshotDir, '01-deck-desktop.png'), fullPage: true });

  console.log('4. Starting Practice Session...');
  await page.getByTestId('mode-practice').click();
  await page.waitForSelector('[data-testid="setup-dialog"]');
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/study\?session=/);

  await page.screenshot({ path: path.join(screenshotDir, '02-practice-desktop.png') });

  // Answer 1 question
  console.log('5. Answering question in Practice...');
  await page.getByTestId('option-0').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(screenshotDir, '03-practice-answered-desktop.png') });

  // Finish practice session
  console.log('6. Finishing Practice Session...');
  await page.getByTestId('exit-study').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);

  // Start exam session
  console.log('7. Starting Exam Session...');
  await page.getByTestId('mode-exam').click();
  await page.waitForSelector('[data-testid="setup-dialog"]');
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/study\?session=/);

  await page.screenshot({ path: path.join(screenshotDir, '04-exam-desktop.png') });

  // Select an option
  console.log('8. Selecting option in Exam...');
  await page.getByTestId('option-1').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(screenshotDir, '05-exam-selected-desktop.png') });

  await browser.close();
  console.log('Done! Screenshots saved to docs/screenshots/baseline');
}

main().catch((err) => {
  console.error('Error capturing baseline:', err);
  process.exit(1);
});
