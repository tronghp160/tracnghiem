// Chuỗi giao diện tiếng Việt chuẩn LMS & các helper định dạng (Mục 3.0 & 5.4 PLAN-chinh-giao-dien-LMS.md)

export const LMS_I18N = {
  // Tiêu đề & Nhãn chung
  home: 'Trang chủ',
  myDecks: 'Bộ đề của tôi',
  attempt: (n: number | string) => `Lượt làm bài ${n}`,
  navigationTitle: 'Điều hướng bài thi',
  quizNavigation: 'Điều hướng bài thi',
  flagQuestion: 'Đặt cờ',
  unflagQuestion: 'Bỏ đặt cờ',
  flag: 'Đặt cờ',
  unflag: 'Bỏ đặt cờ',
  flagged: 'Đã đặt cờ',
  editQuestion: 'Sửa câu này',
  reportOrEditQuestion: 'Báo lỗi / Sửa câu',
  saveToStarred: 'Lưu vào câu đặt cờ',
  savedToStarred: 'Đã lưu vào câu đặt cờ',
  questionSlot: (slot: number) => `Câu hỏi ${slot}`,
  answeredCount: (answered: number, total: number) => `Đã trả lời ${answered}/${total} câu`,

  // Trạng thái câu hỏi
  statusUnanswered: 'Chưa trả lời',
  statusAnswered: 'Đã trả lời',
  statusSaved: 'Đã lưu câu trả lời',
  statusCorrect: 'Đúng',
  statusWrong: 'Sai',
  statusSkipped: 'Không trả lời',
  answered: 'Đã trả lời',
  notAnswered: 'Chưa trả lời',
  correct: 'Đúng',
  wrong: 'Sai',
  answerSaved: 'Đã lưu câu trả lời',

  // Điểm số
  pointsPending: (pts = '1,00') => `Đạt điểm ${pts}`,
  pointsGraded: (earned: string, max = '1,00') => `Đạt ${earned} trên ${max}`,
  pointsPerQuestion: (pts = '1,00') => `Đạt điểm ${pts}`,
  scoreAchieved: (earned: string, max = '1,00') => `Đạt ${earned} trên ${max}`,

  // Lựa chọn & Phương án
  selectOne: 'Chọn một:',
  selectMultiple: 'Chọn một hoặc nhiều:',
  chooseOne: 'Chọn một:',
  chooseMultiple: 'Chọn một hoặc nhiều:',
  clearChoice: 'Xoá lựa chọn của tôi',
  checkAnswer: 'Kiểm tra',

  // Phản hồi luyện tập
  feedbackCorrect: '✓ Câu trả lời của bạn đúng.',
  feedbackWrong: '✗ Câu trả lời của bạn chưa đúng.',
  answerCorrect: 'Câu trả lời của bạn đúng.',
  answerIncorrect: 'Câu trả lời của bạn chưa đúng.',
  correctAnswerIs: (display: string) => `Câu trả lời đúng là: ${display}`,
  originalQuestionNumber: (num: number) => `Câu số ${num} trong file gốc`,
  sourceLocation: (qNum?: number | null, chapterTitle?: string) => {
    const parts: string[] = [];
    if (qNum) parts.push(`Câu số ${qNum} trong file gốc`);
    if (chapterTitle) parts.push(chapterTitle);
    return parts.join(' · ');
  },

  // Điều hướng trang & nộp bài
  prevPage: 'Trang trước',
  previousPage: 'Trang trước',
  nextPage: 'Trang tiếp',
  finishAttempt: 'Kết thúc bài làm…',
  summaryTitle: 'Tóm tắt bài làm',
  backToAttempt: 'Quay lại bài làm',
  submitAndFinish: 'Nộp bài và kết thúc',
  confirmSubmitTitle: 'Xác nhận',
  confirmSubmitWarning: 'Sau khi nộp, bạn sẽ không thể thay đổi câu trả lời cho lượt làm bài này.',
  unansweredWarning: (count: number) => `Bạn còn ${count} câu chưa trả lời.`,
  flaggedWarning: (count: number) => `${count} câu đang đặt cờ.`,
  cancel: 'Hủy',

  // Xem lại & Kết quả
  reviewTitle: 'Xem lại bài làm',
  finishReview: 'Kết thúc xem lại',
  redoWrong: 'Làm lại các câu sai',
  newAttempt: 'Làm lượt mới',
  backToDeck: 'Về bộ đề',

  // Thời gian
  timeRemaining: 'Thời gian còn lại',
  timeOverNotice: 'Đã hết thời gian. Bài làm đã được nộp tự động.',
  autoSubmitWarning: 'Bài làm sẽ được nộp tự động khi hết thời gian.',
  fiveMinutesLeft: 'Còn 5 phút!',
  offlineNotice: 'Mất kết nối — câu trả lời sẽ được lưu khi có mạng lại.',

  // Review Summary Table labels
  tableStartedAt: 'Bắt đầu vào lúc',
  tableState: 'Trạng thái',
  tableFinishedAt: 'Kết thúc lúc',
  tableDuration: 'Thời gian thực hiện',
  tablePoints: 'Điểm',
  tableScoreOn10: 'Điểm (thang 10)',
  tableFeedback: 'Nhận xét',
  stateFinished: 'Đã xong',

  // Nhận xét theo điểm
  feedbackGreat: 'Rất tốt! Bạn đã nắm chắc phần này.',
  feedbackFair: 'Khá ổn, hãy ôn lại các câu sai.',
  feedbackNeedImprovement: 'Cần ôn thêm. Hãy dùng chế độ Ôn câu sai.',

  // Bộ lọc review
  filterAll: 'Tất cả',
  filterWrongOnly: 'Chỉ câu sai',
  filterFlaggedOnly: 'Chỉ câu đặt cờ',
  filterUnansweredOnly: 'Chỉ câu chưa trả lời',

  // Khối Bắt đầu làm bài (Trang bộ đề)
  btnPractice: 'Luyện tập',
  btnExam: 'Thi thử',
  btnWrongReview: (count: number) => `Ôn câu sai (${count})`,
  btnStarred: (count: number) => `Câu đã đặt cờ (${count})`,
  unfinishedNotice: (desc: string) => `Bạn có một lượt làm bài chưa hoàn thành (${desc}).`,
  btnResumeAttempt: 'Tiếp tục lượt làm bài',
  linkAbandonAttempt: 'Bỏ lượt này',
  highestScore: (score: string) => `Điểm cao nhất: ${score} / 10,00`,
} as const;

/** Format điểm số kiểu Việt Nam dùng dấu phẩy (vd: 8.5 -> "8,50") */
export function formatScore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '0,00';
  return n.toFixed(2).replace('.', ',');
}

/** Chuyển số giây thành chuỗi thời lượng tiếng Việt (vd: 2292 -> "38 phút 12 giây") */
export function formatDurationVi(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds < 0) return '0 giây';
  const sec = Math.floor(totalSeconds);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;

  const parts: string[] = [];
  if (h > 0) parts.push(`${h} giờ`);
  if (m > 0) parts.push(`${m} phút`);
  if (s > 0 || parts.length === 0) parts.push(`${s} giây`);
  return parts.join(' ');
}

/** Chuyển số giây thành định dạng đồng hồ H:MM:SS hoặc MM:SS */
export function formatTimer(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds <= 0) return '0:00:00';
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return `${h}:${mm}:${ss}`;
}

/** Định dạng ngày giờ chuẩn tiếng Việt, múi giờ Việt Nam */
export function formatDateTimeVi(date: Date | string | number | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';

  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

/** Chuyển số thứ tự lựa chọn thành chữ cái thường giống LMS (0 -> 'a', 1 -> 'b', 2 -> 'c', ...) */
export function displayLetter(index: number): string {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  return letters[index] ?? String.fromCharCode(97 + index);
}
