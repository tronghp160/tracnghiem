import { describe, expect, it } from 'vitest';
import { defaultExamMinutes, formatDuration, isAnswerCorrect, percent, remainingSeconds } from './grading';

describe('grading', () => {
  it('grades by the ORIGINAL key, whatever the displayed letter was', () => {
    // options displayed as C, A, D, B → the student taps the 1st row (original key "C")
    expect(isAnswerCorrect(['C'], 'C')).toBe(true);
    expect(isAnswerCorrect(['B'], 'C')).toBe(false);
    expect(isAnswerCorrect(['B', 'D'], 'D')).toBe(true);
    expect(isAnswerCorrect(['B'], null)).toBe(false);
    expect(isAnswerCorrect([], 'A')).toBe(false);
  });

  it('computes percentages', () => {
    expect(percent({ total: 20, correct: 16 })).toBe(80);
    expect(percent({ total: 3, correct: 1 })).toBe(33);
    expect(percent({ total: 0, correct: 0 })).toBe(0);
  });

  it('counts the exam clock from the server start time', () => {
    const start = 1_000_000;
    expect(remainingSeconds(start, null, start + 5000)).toBeNull();
    expect(remainingSeconds(start, 600, start)).toBe(600);
    expect(remainingSeconds(start, 600, start + 59_500)).toBe(541);
    expect(remainingSeconds(start, 600, start + 999_999_999)).toBe(0);
  });

  it('formats durations', () => {
    expect(formatDuration(75)).toBe('01:15');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(-3)).toBe('00:00');
    expect(defaultExamMinutes(20)).toBe(20);
    expect(defaultExamMinutes(0)).toBe(1);
  });
});
