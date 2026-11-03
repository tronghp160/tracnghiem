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

  const email = `r5-${Date.now()}@example.com`;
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

  const deckUrl = page.url();
  console.log('Deck URL:', deckUrl);

  // 3. Capture Deck page before starting attempts (matching Appendix A.5)
  console.log('3. Capturing Deck Page (matching Appendix A.5)...');
  await page.screenshot({
    path: path.join(screenshotDir, 'r5-deck-page-a5.png'),
    fullPage: false,
  });

  // 4. Click "Thi thử" and configure in dialog
  console.log('4. Opening setup dialog for Exam...');
  await page.getByTestId('mode-exam').click();
  await page.waitForSelector('[data-testid="setup-dialog"]');

  // Choose 10 questions
  await page.getByRole('button', { name: '10' }).click();
  await page.waitForTimeout(300);
  await page.getByTestId('start-session').click();

  await page.waitForURL(/\/attempts\/[0-9a-f-]+/);
  console.log('Attempt URL:', page.url());

  // 5. In Attempt: answer Q1, Q2, flag Q3
  console.log('5. Answering Q1, Q2 and flagging Q3...');
  await page.waitForSelector('#q1');
  // Answer Q1
  await page.locator('input[type="radio"]').nth(1).click();
  await page.waitForTimeout(600);

  // Next page -> Q2
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q2');
  await page.locator('input[type="radio"]').nth(2).click();
  await page.waitForTimeout(600);

  // Next page -> Q3
  await page.getByRole('button', { name: 'Trang tiếp' }).click();
  await page.waitForSelector('#q3');
  await page.getByRole('button', { name: /Đặt cờ/ }).click();
  await page.waitForTimeout(600);

  // 6. Go to Summary page via "Kết thúc bài làm…" in sidebar
  console.log('6. Navigating to Summary page...');
  await page.getByRole('button', { name: 'Kết thúc bài làm…' }).click();
  await page.waitForURL(/\/summary$/);
  await page.waitForTimeout(600);

  console.log('7. Capturing Summary Page (matching Appendix A.3)...');
  await page.screenshot({
    path: path.join(screenshotDir, 'r5-summary-desktop-a3.png'),
    fullPage: false,
  });

  // 7. Click "Nộp bài và kết thúc" -> open AlertDialog
  console.log('8. Clicking "Nộp bài và kết thúc" to trigger AlertDialog...');
  await page.getByRole('button', { name: 'Nộp bài và kết thúc' }).first().click();
  await page.waitForSelector('[role="alertdialog"]');
  await page.waitForTimeout(300);

  // Confirm submit in AlertDialog
  console.log('9. Confirming submit in AlertDialog...');
  const confirmBtn = page.locator('[role="alertdialog"]').getByRole('button', { name: 'Nộp bài và kết thúc' });
  await confirmBtn.click();

  // 8. Wait for Review page
  await page.waitForURL(/\/review$/);
  console.log('Review URL:', page.url());
  await page.waitForTimeout(800);

  console.log('10. Capturing Review Page (matching Appendix A.4)...');
  await page.screenshot({
    path: path.join(screenshotDir, 'r5-review-desktop-a4.png'),
    fullPage: false,
  });

  // 9. Test "Làm lại các câu sai"
  console.log('11. Testing "Làm lại các câu sai"...');
  const redoBtn = page.getByRole('button', { name: 'Làm lại các câu sai' });
  if (await redoBtn.isVisible()) {
    await redoBtn.click();
    await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=0$/);
    console.log('Created redo wrong attempt successfully, URL:', page.url());
  }

  // 10. Return to Deck Page to verify past attempts summary
  console.log('12. Returning to Deck Page to verify past attempts table...');
  await page.goto(deckUrl);
  await page.waitForSelector('[data-testid="deck-title"]');
  await page.waitForTimeout(500);

  await page.screenshot({
    path: path.join(screenshotDir, 'r5-deck-with-past-attempts.png'),
    fullPage: false,
  });

  await browser.close();
  console.log('Step R5 end-to-end verification completed successfully!');
}

main().catch((err) => {
  console.error('Error during R5 capture:', err);
  process.exit(1);
});
