import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { login, register, uniqueEmail, uploadAndRead } from './helpers';

/** Imports a fixture, finishes the review and lands on the deck page. */
async function readyDeck(page: Page, file = '01-highlight-yellow.docx') {
  await uploadAndRead(page, file);
  await page.getByTestId('save-deck').click();
  await page.waitForURL(/\/review/);
  await page.getByTestId('finish-review').click();
  await page.getByTestId('confirm-finalize').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
  return page.url().split('/').pop()!;
}

test.describe('public pages and error pages', () => {
  test('guide page, landing links and SEO basics', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/ÔnNhanh/);
    expect(await page.locator('html').getAttribute('lang')).toBe('vi');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /đề cương/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /ÔnNhanh/);
    await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /icon/);
    await page.getByRole('link', { name: 'Hướng dẫn' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Chuẩn bị đề cương');
    await expect(page.getByText('.docx').first()).toBeVisible();
    expect((await page.request.get('/robots.txt')).status()).toBe(200);
    expect((await page.request.get('/sitemap.xml')).status()).toBe(200);
  });

  test('unknown pages show a Vietnamese 404 with a way back', async ({ page }) => {
    const res = await page.goto('/khong-co-trang-nay');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Không tìm thấy trang này' })).toBeVisible();
    await page.getByRole('link', { name: 'Về trang chủ' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('protected pages redirect to login and come back after signing in', async ({ page }) => {
    await page.goto('/import');
    await expect(page).toHaveURL(/\/login\?next=%2Fimport/);
    const email = uniqueEmail('auth');
    await page.goto('/register?next=%2Fimport');
    await page.getByLabel('Họ tên').fill('Người Dùng Thử');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)').fill('matkhau-12345');
    await page.getByLabel('Nhập lại mật khẩu').fill('matkhau-12345');
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await page.waitForURL('**/import');
    // sign out and sign in again
    await page.getByRole('button', { name: 'Menu tài khoản' }).click();
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
    await page.waitForURL('**/login');
    await login(page, email);
    await page.waitForURL('**/dashboard');
    // the open-redirect guard ignores external targets
    await page.goto('/login?next=https%3A%2F%2Fevil.example');
    await page.waitForURL('**/dashboard');
  });

  test('form validation messages are in Vietnamese', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(page.getByText('Họ tên phải có ít nhất 2 ký tự.')).toBeVisible();
    await expect(page.getByText('Email không hợp lệ.')).toBeVisible();
    await page.getByLabel('Họ tên').fill('Ai Đó');
    await page.getByLabel('Email').fill('ai-do@example.com');
    await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)').fill('12345678');
    await page.getByLabel('Nhập lại mật khẩu').fill('khac-nhau');
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(page.getByText('Mật khẩu nhập lại không khớp.')).toBeVisible();

    await page.goto('/login');
    await page.getByLabel('Email').fill('khong-ton-tai@example.com');
    await page.getByLabel('Mật khẩu').fill('sai-mat-khau-1');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByText('Email hoặc mật khẩu không đúng.')).toBeVisible();
  });
});

test.describe('replace a deck with a new file', () => {
  test('keeps statistics of unchanged questions and asks for a new review', async ({ page }) => {
    await register(page);
    const deckId = await readyDeck(page);

    // study: answer Câu 1 wrongly
    await page.getByTestId('mode-practice').click();
    await page.getByRole('button', { name: '10', exact: true }).click();
    await page.getByTestId('start-session').click();
    await page.waitForURL(/\/study\?session=/);
    await page.getByTestId('option-0').click();
    await page.waitForTimeout(800);
    await page.getByTestId('exit-study').click();
    await page.waitForURL(/\/decks\/[0-9a-f-]+$/);

    // replace with the same file (all questions unchanged)
    await page.getByTestId('deck-menu').click();
    await page.getByTestId('replace-deck').click();
    await page.waitForURL(/\/import\?replace=/);
    await expect(page.getByTestId('replace-banner')).toContainText('01-highlight-yellow');
    await page.getByTestId('file-input').setInputFiles('fixtures/generated/01-highlight-yellow.docx');
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('summary-headline')).toContainText('30 câu', { timeout: 60_000 });
    await page.getByTestId('save-deck').click();
    await page.waitForURL(new RegExp(`/decks/${deckId}/review`));
    await expect(page.getByTestId('review-counts')).toContainText('30 câu');

    await page.getByTestId('finish-review').click();
    await page.getByTestId('confirm-finalize').click();
    await page.waitForURL(new RegExp(`/decks/${deckId}$`));
    await expect(page.getByTestId('mode-wrong')).toBeEnabled(); // the wrong Câu 1 survived the replacement
    await expect(page.getByTestId('done-percent')).toHaveText('3%');
    await expect(page.getByTestId('resume')).toHaveCount(0); // old sessions are gone
  });
});

const VIEWPORTS = [
  { name: '375px', width: 375, height: 800 },
  { name: '768px', width: 768, height: 900 },
  { name: '1280px', width: 1280, height: 800 },
];

test.describe('responsive layout and accessibility', () => {
  for (const vp of VIEWPORTS) {
    test(`no horizontal scrolling on any page at ${vp.name}`, async ({ page, browser }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const noOverflow = async (label: string) => {
        await page.waitForLoadState('networkidle');
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(over, `${label} overflows horizontally by ${over}px`).toBeLessThanOrEqual(1);
      };

      for (const path of ['/', '/login', '/register', '/huong-dan']) {
        await page.goto(path);
        await noOverflow(path);
      }
      await register(page);
      await noOverflow('/dashboard (empty)');
      await page.goto('/import');
      await noOverflow('/import');
      await uploadAndRead(page, '13-problems.docx');
      await noOverflow('/import (summary)');
      await page.getByTestId('save-deck').click();
      await page.waitForURL(/\/review/);
      await page.getByTestId('review-counts').waitFor();
      await noOverflow('review (detail)');
      await page.getByTestId('view-compact').click();
      await noOverflow('review (compact)');
      await page.getByTestId('view-sheet').click();
      await noOverflow('review (sheet)');
      const reviewUrl = page.url();

      await page.goto(`${reviewUrl.replace('/review', '')}/answer-sheet`);
      await noOverflow('answer sheet');

      await page.goto(reviewUrl);
      await page.getByTestId('finish-review').click();
      await page.getByRole('button', { name: /Bỏ qua 2 câu lỗi và hoàn tất/ }).click();
      await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
      await noOverflow('deck page');
      await page.getByTestId('mode-practice').click();
      await page.getByTestId('start-session').click();
      await page.waitForURL(/\/study\?session=/);
      await noOverflow('study');
      await page.getByTestId('option-0').click();
      await noOverflow('study (answered)');
      await page.getByTestId('open-navigator').click();
      await noOverflow('navigator');
      await page.keyboard.press('Escape');
      await page.getByTestId('exit-study').click();
      await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
      await page.goto('/settings');
      await noOverflow('settings');
      await page.goto('/reports');
      await noOverflow('reports');
      await page.goto('/dashboard');
      await noOverflow('/dashboard (with a deck)');

      // admin pages
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const admin = await ctx.newPage();
      await login(admin, 'admin-e2e@onnhanh.test');
      try {
        await admin.waitForURL('**/dashboard', { timeout: 4000 });
      } catch {
        await register(admin, { name: 'Quản Trị Viên', email: 'admin-e2e@onnhanh.test' });
      }
      for (const path of ['/admin', '/admin/users', '/admin/decks', '/admin/reports', '/admin/import-logs', '/admin/settings']) {
        await admin.goto(path);
        await admin.waitForLoadState('networkidle');
        const over = await admin.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(over, `${path} overflows horizontally by ${over}px`).toBeLessThanOrEqual(1);
      }
      await ctx.close();
    });
  }

  test('axe: no serious accessibility violations on the main screens', async ({ page }) => {
    test.setTimeout(180_000);
    const check = async (label: string) => {
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        // the Next.js dev overlay is not part of the product
        .exclude('nextjs-portal')
        // toasts are transient and fade in / out (contrast is measured mid-animation)
        .exclude('[data-sonner-toaster]')
        .analyze();
      const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(
        bad.map((v) => `${label}: ${v.id} — ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`),
      ).toEqual([]);
    };

    await page.goto('/');
    await check('landing');
    await page.goto('/login');
    await check('login');
    await page.goto('/huong-dan');
    await check('guide');
    await register(page);
    await check('dashboard (empty)');
    await page.goto('/import');
    await check('import');
    await uploadAndRead(page, '13-problems.docx');
    await check('import summary');
    await page.getByTestId('save-deck').click();
    await page.waitForURL(/\/review/);
    await page.getByTestId('review-counts').waitFor();
    await check('review');
    await page.getByTestId('finish-review').click();
    await page.getByRole('button', { name: /Bỏ qua 2 câu lỗi và hoàn tất/ }).click();
    await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
    await check('deck page');
    await page.getByTestId('mode-practice').click();
    await page.getByTestId('start-session').click();
    await page.waitForURL(/\/study\?session=/);
    await page.getByTestId('option-0').click();
    await check('study');
  });
});
