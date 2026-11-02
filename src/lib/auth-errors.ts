/** Maps Better Auth error codes / messages to Vietnamese text for display. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Email hoặc mật khẩu không đúng.',
  INVALID_PASSWORD: 'Mật khẩu không đúng.',
  INVALID_EMAIL: 'Email không hợp lệ.',
  USER_NOT_FOUND: 'Không tìm thấy tài khoản với email này.',
  USER_ALREADY_EXISTS: 'Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    'Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác.',
  PASSWORD_TOO_SHORT: 'Mật khẩu phải có ít nhất 8 ký tự.',
  PASSWORD_TOO_LONG: 'Mật khẩu quá dài.',
  BANNED_USER: 'Tài khoản của bạn đã bị khoá. Vui lòng liên hệ quản trị viên.',
  REGISTRATION_CLOSED: 'Hệ thống đang tạm đóng đăng ký tài khoản mới.',
  EMAIL_NOT_VERIFIED: 'Email chưa được xác minh.',
  FAILED_TO_CREATE_USER: 'Không tạo được tài khoản. Vui lòng thử lại.',
  TOO_MANY_REQUESTS: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  SESSION_EXPIRED: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  CREDENTIAL_ACCOUNT_NOT_FOUND: 'Tài khoản này không đăng nhập bằng mật khẩu.',
};

const GENERIC = 'Đã có lỗi xảy ra. Vui lòng thử lại.';

interface MaybeAuthError {
  code?: string;
  message?: string;
  status?: number;
}

export function authErrorMessage(error: MaybeAuthError | null | undefined): string {
  if (!error) return GENERIC;
  if (error.status === 429) return MESSAGES.TOO_MANY_REQUESTS;
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  const msg = (error.message ?? '').toUpperCase().replace(/[^A-Z]+/g, '_');
  // longest codes first so USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL wins over USER_ALREADY_EXISTS
  const codes = Object.keys(MESSAGES).sort((a, b) => b.length - a.length);
  for (const code of codes) {
    if (msg.includes(code)) return MESSAGES[code];
  }
  return GENERIC;
}
