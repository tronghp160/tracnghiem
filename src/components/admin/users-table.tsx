'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { KeyRound, Loader2, MoreHorizontal, ShieldCheck, ShieldOff, Trash2, UserCheck, UserX } from 'lucide-react';
import { adminBanUser, adminDeleteUser, adminResetPassword, adminSetRole, adminUnbanUser } from '@/actions/admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface UserRowData {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: boolean;
  banReason: string | null;
  deckCount: number;
  createdAt: string;
}

type Dialog = { kind: 'ban' | 'delete' | 'password'; user: UserRowData; password?: string } | null;

export function UsersTable({ rows, currentUserId }: { rows: UserRowData[]; currentUserId: string }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function run<T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, success: string) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return null;
    }
    toast.success(success);
    router.refresh();
    return res.data;
  }

  function open(kind: 'ban' | 'delete' | 'password', user: UserRowData) {
    setText('');
    setDialog({ kind, user });
  }

  return (
    <>
      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tên</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Vai trò</TableHead>
              <TableHead className="text-right">Bộ đề</TableHead>
              <TableHead>Ngày tạo</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((u) => (
              <TableRow key={u.id} data-testid={`user-row-${u.email}`}>
                <TableCell className="font-medium">{u.name}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>
                  {u.role === 'admin' ? (
                    <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100">Admin</Badge>
                  ) : (
                    <Badge variant="secondary">Người dùng</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{u.deckCount}</TableCell>
                <TableCell className="whitespace-nowrap text-slate-600">{new Date(u.createdAt).toLocaleDateString('vi-VN')}</TableCell>
                <TableCell>
                  {u.banned ? (
                    <span title={u.banReason ?? undefined}>
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Đã khoá</Badge>
                    </span>
                  ) : (
                    <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Hoạt động</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-9" aria-label={`Thao tác với ${u.email}`} data-testid={`user-menu-${u.email}`}>
                        <MoreHorizontal aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {u.role === 'admin' ? (
                        <DropdownMenuItem className="h-10" onSelect={() => void run(() => adminSetRole(u.id, 'user'), 'Đã hạ xuống người dùng thường')}>
                          <ShieldOff aria-hidden /> Hạ xuống người dùng
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem className="h-10" onSelect={() => void run(() => adminSetRole(u.id, 'admin'), 'Đã cấp quyền admin')}>
                          <ShieldCheck aria-hidden /> Cấp quyền admin
                        </DropdownMenuItem>
                      )}
                      {u.banned ? (
                        <DropdownMenuItem className="h-10" onSelect={() => void run(() => adminUnbanUser(u.id), 'Đã mở khoá tài khoản')}>
                          <UserCheck aria-hidden /> Mở khoá
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem className="h-10" disabled={u.id === currentUserId} onSelect={() => open('ban', u)}>
                          <UserX aria-hidden /> Khoá tài khoản…
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem className="h-10" onSelect={() => open('password', u)}>
                        <KeyRound aria-hidden /> Đặt lại mật khẩu…
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="h-10 text-red-600 focus:text-red-700" disabled={u.id === currentUserId} onSelect={() => open('delete', u)}>
                        <Trash2 aria-hidden /> Xoá tài khoản…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-slate-600">
                  Không có người dùng nào khớp.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      {dialog?.kind === 'ban' ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Khoá {dialog.user.email}?</DialogTitle>
              <DialogDescription>Người này sẽ bị đăng xuất khỏi mọi thiết bị và không đăng nhập lại được cho tới khi bạn mở khoá.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="ban-reason">Lý do (tuỳ chọn)</Label>
              <Input id="ban-reason" className="h-11 text-base" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={async () => {
                  if ((await run(() => adminBanUser(dialog.user.id, text), 'Đã khoá tài khoản')) !== null) setDialog(null);
                }}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null} Khoá tài khoản
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {dialog?.kind === 'delete' ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Xoá vĩnh viễn {dialog.user.email}?</DialogTitle>
              <DialogDescription>
                Toàn bộ bộ đề, câu hỏi và lịch sử học của tài khoản này sẽ bị xoá và không thể khôi phục. Gõ lại email để xác nhận.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm">Nhập email của tài khoản</Label>
              <Input id="delete-confirm" className="h-11 text-base" value={text} onChange={(e) => setText(e.target.value)} placeholder={dialog.user.email} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                variant="destructive"
                disabled={busy || text.trim().toLowerCase() !== dialog.user.email.toLowerCase()}
                onClick={async () => {
                  if ((await run(() => adminDeleteUser(dialog.user.id, text), 'Đã xoá tài khoản')) !== null) setDialog(null);
                }}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null} Xoá tài khoản
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {dialog?.kind === 'password' ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Đặt lại mật khẩu cho {dialog.user.email}</DialogTitle>
              <DialogDescription>
                Hệ thống tạo một mật khẩu tạm thời, hiển thị <b>một lần duy nhất</b>. Người dùng sẽ bị đăng xuất khỏi mọi thiết bị.
              </DialogDescription>
            </DialogHeader>
            {dialog.password ? (
              <div className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-center">
                <p className="text-sm text-slate-600">Mật khẩu tạm thời (hãy gửi cho người dùng ngay):</p>
                <p className="mt-1 select-all font-mono text-2xl font-bold tracking-wider" data-testid="temp-password">
                  {dialog.password}
                </p>
              </div>
            ) : null}
            <DialogFooter>
              {dialog.password ? (
                <Button onClick={() => setDialog(null)}>Đã chép, đóng</Button>
              ) : (
                <>
                  <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                    Huỷ
                  </Button>
                  <Button
                    disabled={busy}
                    data-testid="confirm-reset-password"
                    onClick={async () => {
                      const data = await run(() => adminResetPassword(dialog.user.id), 'Đã tạo mật khẩu tạm thời');
                      if (data) setDialog({ ...dialog, password: data.temporaryPassword });
                    }}
                  >
                    {busy ? <Loader2 className="animate-spin" aria-hidden /> : null} Tạo mật khẩu tạm
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
