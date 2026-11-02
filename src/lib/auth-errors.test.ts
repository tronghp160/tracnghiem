import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './auth-errors';

describe('authErrorMessage', () => {
  it('maps known codes to Vietnamese', () => {
    expect(authErrorMessage({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toMatch(/không đúng/);
    expect(authErrorMessage({ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' })).toMatch(/đã được đăng ký/);
    expect(authErrorMessage({ code: 'BANNED_USER' })).toMatch(/bị khoá/);
  });
  it('falls back to message matching and 429', () => {
    expect(authErrorMessage({ message: 'Invalid email or password' })).toMatch(/không đúng/);
    expect(authErrorMessage({ status: 429 })).toMatch(/quá nhanh/);
    expect(authErrorMessage({ message: 'REGISTRATION_CLOSED' })).toMatch(/đóng đăng ký/);
  });
  it('uses a generic message otherwise', () => {
    expect(authErrorMessage({ code: 'WHATEVER' })).toMatch(/Đã có lỗi/);
    expect(authErrorMessage(null)).toMatch(/Đã có lỗi/);
  });
});
