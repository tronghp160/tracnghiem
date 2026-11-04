import { describe, expect, it } from 'vitest';
import {
  buildNavChunks,
  gradeAnswer,
  navFill,
  pageCount,
  pageOfSlot,
  remainingSeconds,
  scoreOn10,
  slotsOfPage,
} from './pure';

describe('pure attempt logic', () => {
  describe('gradeAnswer', () => {
    it('grades single correct answer', () => {
      expect(gradeAnswer(['A'], 'A')).toBe(true);
      expect(gradeAnswer(['A'], 'B')).toBe(false);
      expect(gradeAnswer(['B'], ['b'])).toBe(true);
      expect(gradeAnswer(['B'], null)).toBe(false);
    });

    it('grades multi-answer question strictly (all matching)', () => {
      expect(gradeAnswer(['A', 'C'], 'A,C')).toBe(true);
      expect(gradeAnswer(['A', 'C'], ['C', 'A'])).toBe(true);
      expect(gradeAnswer(['A', 'C'], 'A')).toBe(false); // partial is false
      expect(gradeAnswer(['A', 'C'], 'A,B,C')).toBe(false); // extra is false
      expect(gradeAnswer(['A', 'C'], ['A', 'D'])).toBe(false);
    });
  });

  describe('scoreOn10', () => {
    it('computes scale 10 score rounded to 2 decimals', () => {
      expect(scoreOn10(32, 40)).toBe(8);
      expect(scoreOn10(33, 40)).toBe(8.25);
      expect(scoreOn10(0, 40)).toBe(0);
      expect(scoreOn10(1, 3)).toBe(3.33);
      expect(scoreOn10(0, 0)).toBe(0);
    });
  });

  describe('pagination helpers', () => {
    it('computes pageCount', () => {
      expect(pageCount(40, 1)).toBe(40);
      expect(pageCount(40, 5)).toBe(8);
      expect(pageCount(43, 10)).toBe(5);
      expect(pageCount(40, 0)).toBe(1); // 0 = all on 1 page
      expect(pageCount(0, 10)).toBe(1);
    });

    it('computes pageOfSlot (1-indexed slot -> 0-indexed page)', () => {
      expect(pageOfSlot(1, 1)).toBe(0);
      expect(pageOfSlot(5, 1)).toBe(4);
      expect(pageOfSlot(1, 5)).toBe(0);
      expect(pageOfSlot(5, 5)).toBe(0);
      expect(pageOfSlot(6, 5)).toBe(1);
      expect(pageOfSlot(12, 10)).toBe(1);
      expect(pageOfSlot(15, 0)).toBe(0);
    });

    it('computes slotsOfPage', () => {
      expect(slotsOfPage(0, 1, 40)).toEqual([1]);
      expect(slotsOfPage(1, 1, 40)).toEqual([2]);
      expect(slotsOfPage(0, 5, 12)).toEqual([1, 2, 3, 4, 5]);
      expect(slotsOfPage(1, 5, 12)).toEqual([6, 7, 8, 9, 10]);
      expect(slotsOfPage(2, 5, 12)).toEqual([11, 12]);
      expect(slotsOfPage(0, 0, 5)).toEqual([1, 2, 3, 4, 5]);
      expect(slotsOfPage(5, 5, 10)).toEqual([]);
    });
  });

  describe('navFill', () => {
    it('computes fill for exam mode', () => {
      expect(navFill({ mode: 'exam', answered: false })).toBe('empty');
      expect(navFill({ mode: 'exam', answered: true })).toBe('answered');
      // in exam, checked/isCorrect are ignored while exam is running
      expect(navFill({ mode: 'exam', answered: true, checked: true, isCorrect: true })).toBe('answered');
    });

    it('computes fill for practice mode', () => {
      expect(navFill({ mode: 'practice', answered: false })).toBe('empty');
      expect(navFill({ mode: 'practice', answered: true, checked: false })).toBe('answered');
      expect(navFill({ mode: 'practice', answered: true, checked: true, isCorrect: true })).toBe('correct');
      expect(navFill({ mode: 'practice', answered: true, checked: true, isCorrect: false })).toBe('wrong');
    });
  });

  describe('remainingSeconds', () => {
    it('calculates remaining seconds with server clock compensation', () => {
      const startedAt = 1000000;
      const limitSec = 600; // 10 minutes
      const serverNow = 1000000 + 120000; // 2 minutes passed on server
      const clientNow = 1000000 + 115000; // client is 5s behind
      // skew = 5000, adjusted = 1000000 + 120000
      expect(remainingSeconds(startedAt, limitSec, serverNow, clientNow)).toBe(480);
    });

    it('returns null when no time limit', () => {
      expect(remainingSeconds(1000, null, 2000, 2000)).toBeNull();
    });

    it('returns 0 when overdue', () => {
      expect(remainingSeconds(1000, 60, 200000, 200000)).toBe(0);
    });
  });

  describe('buildNavChunks', () => {
    it('returns empty array when total questions <= 60', () => {
      expect(buildNavChunks(10)).toEqual([]);
      expect(buildNavChunks(40)).toEqual([]);
      expect(buildNavChunks(60)).toEqual([]);
    });

    it('splits large question sets into chunks of 50 with merged small remainder', () => {
      const chunks80 = buildNavChunks(80);
      expect(chunks80).toEqual([
        { label: '1–50', start: 1, end: 50 },
        { label: '51–80', start: 51, end: 80 },
      ]);

      const chunks252 = buildNavChunks(252);
      expect(chunks252).toEqual([
        { label: '1–50', start: 1, end: 50 },
        { label: '51–100', start: 51, end: 100 },
        { label: '101–150', start: 101, end: 150 },
        { label: '151–200', start: 151, end: 200 },
        { label: '201–252', start: 201, end: 252 },
      ]);
    });
  });
});
