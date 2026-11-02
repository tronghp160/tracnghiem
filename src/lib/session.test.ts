import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ headers: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock('@/lib/auth', () => ({ getAuth: vi.fn() }));

import { isAdminUser, isBanned, safeNext } from './session';

describe('safeNext', () => {
  it('accepts same-site relative paths', () => {
    expect(safeNext('/decks/1?x=2')).toBe('/decks/1?x=2');
  });
  it('rejects external / protocol-relative targets', () => {
    expect(safeNext('https://evil.com')).toBe('/dashboard');
    expect(safeNext('//evil.com')).toBe('/dashboard');
    expect(safeNext(String.raw`/\evil.com`)).toBe('/dashboard');
    expect(safeNext(undefined)).toBe('/dashboard');
  });
});

describe('isBanned', () => {
  it('is false for normal users', () => {
    expect(isBanned({ banned: false })).toBe(false);
    expect(isBanned({})).toBe(false);
  });
  it('is true for permanent bans and unexpired bans only', () => {
    expect(isBanned({ banned: true })).toBe(true);
    expect(isBanned({ banned: true, banExpires: new Date(Date.now() + 60_000) })).toBe(true);
    expect(isBanned({ banned: true, banExpires: new Date(Date.now() - 60_000) })).toBe(false);
  });
});

describe('isAdminUser', () => {
  it('detects admin among comma separated roles', () => {
    expect(isAdminUser({ role: 'admin' })).toBe(true);
    expect(isAdminUser({ role: 'user,admin' })).toBe(true);
    expect(isAdminUser({ role: 'user' })).toBe(false);
    expect(isAdminUser({ role: null })).toBe(false);
  });
});
