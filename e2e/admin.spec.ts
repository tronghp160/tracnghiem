import { expect, test, type Page } from '@playwright/test';
import { PASSWORD, login, register, uniqueEmail, uploadAndRead } from './helpers';

const ADMIN_EMAIL = 'admin-e2e@onnhanh.test';

/** The first run creates the admin through the normal sign-up (ADMIN_EMAILS makes it an admin); later runs log in. */
async function asAdmin(page: Page) {
  await login(page, ADMIN_EMAIL);
  try {
    await page.waitForURL('**/dashboard', { timeout: 4000 });
  } catch {
    await register(page, { name: 'Quản Trị Viên', email: ADMIN_EMAIL });
  }
}

test.describe('admin area', () => {
  test('normal users get a 404; the admin sees the overview', async ({ page, browser }) => {
    await register(page);
    expect((await page.goto('/admin'))?.status()).toBe(404);
    expect((await page.goto('/admin/users'))?.status()).toBe(404);

    const ctx = await browser.newContext();
    const adminPage = await ctx.newPage();
    await asAdmin(adminPage);
    await adminPage.goto('/admin');
    await expect(adminPage.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
    await expect(adminPage.getByTestId('stat-users')).toContainText(/\d+/);
    await expect(adminPage.getByText('Phiên học theo ngày (14 ngày gần nhất)')).toBeVisible();
    await adminPage.getByRole('link', { name: 'Người dùng' }).click();
    await expect(adminPage.getByRole('heading', { name: 'Người dùng' })).toBeVisible();
    await ctx.close();
  });

  test('ban a user: they are signed out and cannot log in; unban restores access', async ({ page, browser }) => {
    const victimEmail = await register(page, { name: 'Bị Khoá' });
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await asAdmin(admin);

    await admin.goto(`/admin/users?q=${encodeURIComponent(victimEmail)}`);
    await admin.getByTestId(`user-menu-${victimEmail}`).click();
    await admin.getByRole('menuitem', { name: /Khoá tài khoản/ }).click();
    await admin.getByLabel('Lý do (tuỳ chọn)').fill('Vi phạm quy định');
    await admin.getByRole('button', { name: 'Khoá tài khoản' }).click();
    await expect(admin.getByTestId(`user-row-${victimEmail}`)).toContainText('Đã khoá');

    // the victim's existing session no longer works
    await page.goto('/dashboard');
    await page.waitForURL(/\/login/);
    // and a fresh login is refused with a clear message
    await login(page, victimEmail);
    await expect(page.getByText('Tài khoản của bạn đã bị khoá')).toBeVisible();

    await admin.getByTestId(`user-menu-${victimEmail}`).click();
    await admin.getByRole('menuitem', { name: 'Mở khoá' }).click();
    await expect(admin.getByTestId(`user-row-${victimEmail}`)).toContainText('Hoạt động');
    await login(page, victimEmail);
    await page.waitForURL('**/dashboard');
    await ctx.close();
  });

  test('reset a password: a temporary password is shown once and works', async ({ page, browser }) => {
    const email = await register(page, { name: 'Quên Mật Khẩu' });
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await asAdmin(admin);
    await admin.goto(`/admin/users?q=${encodeURIComponent(email)}`);
    await admin.getByTestId(`user-menu-${email}`).click();
    await admin.getByRole('menuitem', { name: /Đặt lại mật khẩu/ }).click();
    await admin.getByTestId('confirm-reset-password').click();
    const temp = (await admin.getByTestId('temp-password').innerText()).trim();
    expect(temp).toHaveLength(12);

    const ctx2 = await browser.newContext();
    const user = await ctx2.newPage();
    await login(user, email, PASSWORD);
    await expect(user.getByText('Email hoặc mật khẩu không đúng.')).toBeVisible();
    await login(user, email, temp);
    await user.waitForURL('**/dashboard');
    await ctx.close();
    await ctx2.close();
  });

  test('closing registration blocks sign-ups; reopening allows them again', async ({ page, browser }) => {
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await asAdmin(admin);
    await admin.goto('/admin/settings');
    await admin.getByTestId('registration-open').click();
    await admin.getByTestId('save-settings').click();
    await expect(admin.getByText('Đã lưu cài đặt')).toBeVisible();

    await page.goto('/register');
    await expect(page.getByText('Hệ thống đang tạm đóng đăng ký')).toBeVisible();
    // the API refuses too, not only the form
    const res = await page.request.post('/api/auth/sign-up/email', {
      data: { name: 'Lách Luật', email: uniqueEmail('bypass'), password: PASSWORD },
      headers: { origin: 'http://localhost:3100' },
    });
    expect(res.status()).toBe(403);

    await admin.getByTestId('registration-open').click();
    await admin.getByTestId('save-settings').click();
    await expect(admin.getByText('Đã lưu cài đặt').last()).toBeVisible();
    await register(page);
    await ctx.close();
  });

  test('decks list, details with parse summary, delete; import logs with filters', async ({ page, browser }) => {
    const email = await register(page, { name: 'Chủ Bộ Đề' });
    await uploadAndRead(page, '13-problems.docx');
    await page.getByTestId('save-deck').click();
    await page.waitForURL(/\/review/);
    // a failed import shows up in the logs too
    await page.goto('/import');
    await page.getByTestId('file-input').setInputFiles({
      name: 'hong-nang.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('not a zip'),
    });
    await page.getByTestId('start-import').click();
    await expect(page.getByTestId('import-error')).toBeVisible();

    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await asAdmin(admin);

    await admin.goto('/admin/import-logs?filter=failed');
    await expect(admin.getByTestId('import-log-row').filter({ hasText: 'hong-nang.docx' })).toContainText('Thất bại');
    await admin.goto('/admin/import-logs');
    await expect(admin.getByTestId('import-log-row').filter({ hasText: '13-problems.docx' })).toContainText('Thành công');

    await admin.goto(`/admin/decks?q=${encodeURIComponent(email)}`);
    const row = admin.getByTestId('deck-row-13-problems');
    await expect(row).toContainText('Nháp');
    await row.getByRole('link', { name: 'Xem 13-problems' }).click();
    await expect(admin.getByRole('heading', { name: '13-problems' })).toBeVisible();
    await expect(admin.getByText('Kết quả đọc file (parseSummary)')).toBeVisible();
    await expect(admin.getByText('tô nền (highlight) màu vàng')).toBeVisible();
    await expect(admin.getByText('NO_ANSWER×2')).toBeVisible();

    await admin.goto(`/admin/decks?q=${encodeURIComponent(email)}`);
    await admin.getByRole('button', { name: 'Xoá 13-problems' }).click();
    await admin.getByRole('button', { name: 'Xoá bộ đề' }).click();
    await expect(admin.getByText('Không có bộ đề nào.')).toBeVisible();
    await ctx.close();
  });

  test('delete a user account after typing the email', async ({ page, browser }) => {
    const email = await register(page, { name: 'Sẽ Bị Xoá' });
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await asAdmin(admin);
    await admin.goto(`/admin/users?q=${encodeURIComponent(email)}`);
    await admin.getByTestId(`user-menu-${email}`).click();
    await admin.getByRole('menuitem', { name: /Xoá tài khoản/ }).click();
    const confirm = admin.getByRole('button', { name: 'Xoá tài khoản' });
    await expect(confirm).toBeDisabled();
    await admin.getByLabel('Nhập email của tài khoản').fill(email);
    await confirm.click();
    await expect(admin.getByText('Không có người dùng nào khớp.')).toBeVisible();
    await ctx.close();
  });

  test('user 360 profile, impersonation banner, sessions monitor and audit logs work end-to-end', async ({
    page,
    browser,
  }) => {
    const email = await register(page, { name: 'Học Viên Giám Sát 360' });
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await asAdmin(admin);

    await admin.goto(`/admin/users?q=${encodeURIComponent(email)}`);
    await admin.getByRole('link', { name: 'Học Viên Giám Sát 360' }).click();
    await expect(admin.getByRole('heading', { name: 'Học Viên Giám Sát 360' })).toBeVisible();
    await expect(admin.getByText('Thiết bị & Phiên đăng nhập', { exact: false })).toBeVisible();

    // Impersonate and return to admin
    await admin.getByTestId('impersonate-user-btn').click();
    await expect(admin.getByTestId('impersonation-banner')).toContainText('Học Viên Giám Sát 360');
    await admin.getByRole('button', { name: /Thoát & Về Quản trị/ }).click();
    await expect(admin.getByRole('heading', { name: 'Học Viên Giám Sát 360' })).toBeVisible();

    // Visit live sessions & audit logs
    await admin.goto('/admin/sessions');
    await expect(admin.getByRole('heading', { name: /Phòng thi & Lượt làm bài/ })).toBeVisible();
    await admin.goto('/admin/audit-logs');
    await expect(admin.getByRole('heading', { name: /Nhật ký quản trị/ })).toBeVisible();
    await expect(admin.getByTestId('audit-log-row').first()).toBeVisible();
    await ctx.close();
  });
});
