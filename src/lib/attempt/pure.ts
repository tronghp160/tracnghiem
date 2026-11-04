// Hàm thuần logic học & thi theo phong cách LMS (Mục 5.4 PLAN-chinh-giao-dien-LMS.md)

export {
  displayLetter,
  formatDateTimeVi,
  formatDurationVi,
  formatScore,
  formatTimer,
  LMS_I18N,
} from '@/lib/i18n/vi';

/** Chấm điểm câu trả lời: 1 đáp án đúng khi trùng; nhiều đáp án đúng khi trùng toàn bộ tập */
export function gradeAnswer(
  correctKeys: readonly string[],
  chosenKeys: readonly string[] | string | null | undefined,
): boolean {
  if (!chosenKeys || correctKeys.length === 0) return false;

  const normalizedChosen = Array.isArray(chosenKeys)
    ? chosenKeys.map((k: string) => k.trim().toUpperCase()).filter(Boolean)
    : typeof chosenKeys === 'string'
      ? chosenKeys
          .split(',')
          .map((k: string) => k.trim().toUpperCase())
          .filter(Boolean)
      : [];

  if (normalizedChosen.length === 0) return false;

  const normalizedCorrect = correctKeys.map((k: string) => k.trim().toUpperCase());

  if (normalizedCorrect.length !== normalizedChosen.length) return false;

  const correctSet = new Set(normalizedCorrect);
  return normalizedChosen.every((k: string) => correctSet.has(k));
}

/** Tính điểm theo thang 10, làm tròn 2 chữ số thập phân */
export function scoreOn10(correctCount: number, totalCount: number): number {
  if (totalCount <= 0 || correctCount <= 0) return 0;
  const score = (correctCount / totalCount) * 10;
  return Math.round(score * 100) / 100;
}

/** Tổng số trang dựa theo tổng số câu và số câu mỗi trang (questionsPerPage = 0 nghĩa là tất cả trên 1 trang) */
export function pageCount(totalCount: number, questionsPerPage: number): number {
  if (totalCount <= 0) return 1;
  if (questionsPerPage <= 0) return 1;
  return Math.max(1, Math.ceil(totalCount / questionsPerPage));
}

/** Xác định trang (0-indexed) chứa câu hỏi có slot (1-indexed) */
export function pageOfSlot(slot: number, questionsPerPage: number): number {
  if (questionsPerPage <= 0 || slot <= 1) return 0;
  return Math.max(0, Math.floor((slot - 1) / questionsPerPage));
}

/** Danh sách các slot (1-indexed) thuộc về một trang (0-indexed) */
export function slotsOfPage(
  pageIndex: number,
  questionsPerPage: number,
  totalCount: number,
): number[] {
  if (totalCount <= 0) return [];
  if (questionsPerPage <= 0) {
    return Array.from({ length: totalCount }, (_, i) => i + 1);
  }

  const startSlot = pageIndex * questionsPerPage + 1;
  if (startSlot > totalCount) return [];
  const endSlot = Math.min(totalCount, (pageIndex + 1) * questionsPerPage);

  const slots: number[] = [];
  for (let s = startSlot; s <= endSlot; s++) {
    slots.push(s);
  }
  return slots;
}

export type NavButtonFill = 'empty' | 'answered' | 'correct' | 'wrong';

export interface NavStateInput {
  answered: boolean;
  checked?: boolean;
  isCorrect?: boolean | null;
  mode?: 'practice' | 'exam' | 'wrong_review' | 'starred';
}

/** Xác định màu dải nửa dưới của nút điều hướng câu hỏi */
export function navFill(input: NavStateInput): NavButtonFill {
  const isPracticeLike = input.mode !== 'exam';

  if (isPracticeLike && input.checked) {
    if (input.isCorrect === true) return 'correct';
    if (input.isCorrect === false) return 'wrong';
  }

  if (input.answered) return 'answered';
  return 'empty';
}

/** Tính số giây còn lại có bù trừ lệch đồng hồ máy chủ - trình duyệt */
export function remainingSeconds(
  startedAtMs: number,
  timeLimitSec: number | null,
  serverNowMs: number,
  clientNowMs: number,
): number | null {
  if (timeLimitSec === null) return null;
  const clockSkew = serverNowMs - clientNowMs;
  const adjustedCurrentMs = clientNowMs + clockSkew;
  const elapsedSec = (adjustedCurrentMs - startedAtMs) / 1000;
  return Math.max(0, Math.ceil(timeLimitSec - elapsedSec));
}

export interface NavChunk {
  label: string;
  start: number;
  end: number;
}

/** Phân đoạn lưới ô điều hướng khi tổng số câu lớn (tránh cuộn dài vô tận) */
export function buildNavChunks(total: number, chunkSize = 50): NavChunk[] {
  if (total <= 60) return [];
  const chunks: NavChunk[] = [];
  let currentStart = 1;

  while (currentStart <= total) {
    let currentEnd = currentStart + chunkSize - 1;
    // Nếu phần còn lại sau nhóm này quá ít (<= 15 câu), gộp luôn vào nhóm hiện tại
    if (total - currentEnd <= 15) {
      currentEnd = total;
    }
    chunks.push({
      label: `${currentStart}–${currentEnd}`,
      start: currentStart,
      end: currentEnd,
    });
    currentStart = currentEnd + 1;
  }

  return chunks.length > 1 ? chunks : [];
}
