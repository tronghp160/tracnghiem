export const SUBJECT_SUGGESTIONS = [
  'Triết học Mác–Lênin',
  'Kinh tế chính trị Mác–Lênin',
  'Chủ nghĩa xã hội khoa học',
  'Tư tưởng Hồ Chí Minh',
  'Lịch sử Đảng Cộng sản Việt Nam',
  'Pháp luật đại cương',
  'Khác',
];

/** Returns a Vietnamese error message when the file can't be imported, otherwise null. */
export function validateImportFile(file: { name: string; size: number }, maxMb: number): string | null {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.doc')) {
    return `"${file.name}" là file Word cũ (.doc). Hãy mở bằng Word, chọn Lưu thành (Save As) → .docx rồi tải lại.`;
  }
  if (!lower.endsWith('.docx') && !lower.endsWith('.pdf')) {
    return `"${file.name}" không phải file Word .docx hoặc PDF. Hiện chỉ hỗ trợ .docx và .pdf (thử nghiệm).`;
  }
  if (lower.startsWith('~$')) {
    return `"${file.name}" là file tạm của Word. Hãy chọn file gốc.`;
  }
  if (file.size === 0) return `"${file.name}" là file rỗng.`;
  if (file.size > maxMb * 1024 * 1024) {
    return `"${file.name}" lớn hơn giới hạn ${maxMb} MB.`;
  }
  return null;
}

export function isPdfFile(file: { name: string }): boolean {
  return file.name.toLowerCase().endsWith('.pdf');
}

export function defaultTitle(files: { name: string }[]): string {
  if (files.length === 0) return '';
  return files[0].name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
