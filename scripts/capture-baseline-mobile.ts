import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

async function main() {
  const screenshotDir = path.join(process.cwd(), 'docs', 'screenshots', 'baseline');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  // Mobile context
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    locale: 'vi-VN',
  });
  const page = await mobileContext.newPage();

  const email = `mobile-base-${Date.now()}@example.com`;
  const password = 'matkhau-12345';

  console.log('1. Mobile: Registering user...');
  await page.goto('http://localhost:3000/register');
  await page.getByLabel('Họ tên').fill('Mobile User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)').fill(password);
  await page.getByLabel('Nhập lại mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.waitForURL('**/dashboard');

  console.log('2. Mobile: Importing sample fixture...');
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

  console.log('3. Mobile: Capturing Deck Page...');
  await page.screenshot({ path: path.join(screenshotDir, '06-deck-mobile.png') });

  console.log('4. Mobile: Starting Practice Session...');
  await page.getByTestId('mode-practice').click();
  await page.waitForSelector('[data-testid="setup-dialog"]');
  await page.getByTestId('start-session').click();
  await page.waitForURL(/\/study\?session=/);

  await page.screenshot({ path: path.join(screenshotDir, '07-practice-mobile.png') });

  // Answer 1 question wrongly
  console.log('5. Mobile: Answering question...');
  await page.getByTestId('option-0').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(screenshotDir, '08-practice-answered-mobile.png') });

  await browser.close();
  console.log('Done capturing mobile baseline!');
}

main().catch((err) => {
  console.error('Error capturing mobile baseline:', err);
  process.exit(1);
});
