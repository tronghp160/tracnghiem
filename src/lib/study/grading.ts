// Pure scoring helpers (used by the server and unit-tested on their own).

/** A single chosen option is correct when its ORIGINAL key is one of the question's correct keys. */
export function isAnswerCorrect(correctKeys: readonly string[], chosenKey: string | null): boolean {
  return chosenKey !== null && correctKeys.includes(chosenKey);
}

export interface ScoreInput {
  total: number;
  correct: number;
}

export function percent({ total, correct }: ScoreInput): number {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}

/** Remaining seconds of a timed exam, never negative; null when the exam has no time limit. */
export function remainingSeconds(startedAt: number, timeLimitSec: number | null, now: number): number | null {
  if (timeLimitSec === null) return null;
  return Math.max(0, Math.ceil((startedAt + timeLimitSec * 1000 - now) / 1000));
}

/** 75 → "01:15", 3725 → "1:02:05" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Default exam length: one minute per question (rounded up to whole minutes). */
export function defaultExamMinutes(questionCount: number): number {
  return Math.max(1, Math.ceil(questionCount));
}
