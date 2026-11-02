export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** An expected failure whose (Vietnamese) message is shown to the user as-is. */
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionError';
  }
}

export const GENERIC_ERROR = 'Đã có lỗi xảy ra. Vui lòng thử lại.';
