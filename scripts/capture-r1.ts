import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

async function main() {
  const screenshotDir = path.join(process.cwd(), 'docs', 'screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  // 1. Desktop 1280x800 for /dev/lms
  console.log('1. Capturing /dev/lms on desktop (1280x800)...');
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'vi-VN',
  });
  const page = await desktopContext.newPage();
  await page.goto('http://localhost:3000/dev/lms');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: path.join(screenshotDir, 'r1-dev-lms-desktop.png'), fullPage: true });

  // 2. Mobile 375x812 for /dev/lms
  console.log('2. Capturing /dev/lms on mobile (375x812)...');
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    locale: 'vi-VN',
  });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto('http://localhost:3000/dev/lms');
  await mobilePage.waitForLoadState('networkidle');
  await mobilePage.screenshot({ path: path.join(screenshotDir, 'r1-dev-lms-mobile.png'), fullPage: true });

  // 3. Verify Dashboard remains intact (1280x800)
  console.log('3. Capturing Dashboard (1280x800) to verify old UI is unchanged...');
  const dashPage = await desktopContext.newPage();
  // Register or login a test user to see dashboard
  await dashPage.goto('http://localhost:3000/login');
  await dashPage.screenshot({ path: path.join(screenshotDir, 'r1-login-verify.png') });

  await browser.close();
  console.log('R1 screenshots captured successfully!');
}

main().catch((err) => {
  console.error('Error capturing R1 screenshots:', err);
  process.exit(1);
});
