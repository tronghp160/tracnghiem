import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';
import { ActionError, GENERIC_ERROR, type ActionResult } from '@/lib/action-error';
import { getSession, isAdminUser, isBanned, type SessionUser } from '@/lib/session';

export { ActionError, GENERIC_ERROR };
export type { ActionResult };

/** Runs a server-action body and converts failures into `{ ok: false, error }`. */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    unstable_rethrow(err); // redirect() / notFound() must keep working
    if (err instanceof ActionError) return { ok: false, error: err.message };
    if (err instanceof ZodError) {
      const first = err.issues[0];
      const where = first?.path.length ? ` (${first.path.join('.')})` : '';
      return { ok: false, error: `Dữ liệu gửi lên không hợp lệ${where}.` };
    }
    console.error('[action] unexpected error', err);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Current user for server actions; throws ActionError instead of redirecting. */
export async function getActionUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new ActionError('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
  if (isBanned(session.user)) throw new ActionError('Tài khoản của bạn đã bị khoá.');
  return session.user;
}

export async function getActionAdmin(): Promise<SessionUser> {
  const user = await getActionUser();
  if (!isAdminUser(user)) throw new ActionError('Bạn không có quyền thực hiện thao tác này.');
  return user;
}
