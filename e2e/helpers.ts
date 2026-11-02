import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export const FIXTURES = path.join(process.cwd(), 'fixtures', 'generated');
export const fixture = (name: string) => path.join(FIXTURES, name);

let counter = 0;
export function uniqueEmail(prefix = 'sv'): string {
  counter++;
  return `${prefix}-${Date.now()}-${counter}@example.com`;
}

export const PASSWORD = 'matkhau-12345';

/** Registers through the UI and lands on the dashboard. */
export async function register(page: Page, opts: { name?: string; email?: string; password?: string } = {}) {
  const email = opts.email ?? uniqueEmail();
  await page.goto('/register');
  await page.getByLabel('Họ tên').fill(opts.name ?? 'Sinh Viên Thử');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)').fill(opts.password ?? PASSWORD);
  await page.getByLabel('Nhập lại mật khẩu').fill(opts.password ?? PASSWORD);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.waitForURL('**/dashboard');
  return email;
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

/** Uploads fixture files in the import wizard and waits for the summary step. */
export async function uploadAndRead(page: Page, ...files: string[]) {
  await page.goto('/import');
  await page.getByTestId('file-input').setInputFiles(files.map(fixture));
  await page.getByTestId('start-import').click();
  await expect(page.getByTestId('summary-headline')).toBeVisible({ timeout: 60_000 });
}
