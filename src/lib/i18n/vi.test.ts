import { describe, expect, it } from 'vitest';
import { displayLetter, formatDateTimeVi, formatDurationVi, formatScore, formatTimer, LMS_I18N } from './vi';

describe('LMS i18n and formatters', () => {
  it('formats score with comma and 2 decimals', () => {
    expect(formatScore(8.5)).toBe('8,50');
    expect(formatScore(1)).toBe('1,00');
    expect(formatScore(0)).toBe('0,00');
    expect(formatScore(null)).toBe('0,00');
  });

  it('formats duration in Vietnamese text', () => {
    expect(formatDurationVi(2292)).toBe('38 phút 12 giây');
    expect(formatDurationVi(3665)).toBe('1 giờ 1 phút 5 giây');
    expect(formatDurationVi(45)).toBe('45 giây');
    expect(formatDurationVi(0)).toBe('0 giây');
  });

  it('formats timer countdown to H:MM:SS', () => {
    expect(formatTimer(2535)).toBe('0:42:15');
    expect(formatTimer(3600)).toBe('1:00:00');
    expect(formatTimer(0)).toBe('0:00:00');
  });

  it('formats date and time in Vietnamese timezone Asia/Ho_Chi_Minh', () => {
    const d = new Date('2026-11-03T08:00:00.000Z'); // 15:00 UTC+7
    const str = formatDateTimeVi(d);
    expect(str).toContain('2026');
    expect(str).toContain('15:00');
  });

  it('converts option index to lower case letter', () => {
    expect(displayLetter(0)).toBe('a');
    expect(displayLetter(1)).toBe('b');
    expect(displayLetter(2)).toBe('c');
    expect(displayLetter(3)).toBe('d');
  });

  it('provides correct static and dynamic strings', () => {
    expect(LMS_I18N.attempt(3)).toBe('Lượt làm bài 3');
    expect(LMS_I18N.navigationTitle).toBe('Điều hướng bài thi');
    expect(LMS_I18N.flagQuestion).toBe('Đặt cờ');
    expect(LMS_I18N.unflagQuestion).toBe('Bỏ đặt cờ');
    expect(LMS_I18N.clearChoice).toBe('Xoá lựa chọn của tôi');
    expect(LMS_I18N.checkAnswer).toBe('Kiểm tra');
  });
});
