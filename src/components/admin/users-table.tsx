'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Eye,
  KeyRound,
  Loader2,
  MoreHorizontal,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  adminBanUser,
  adminCreateUser,
  adminDeleteUser,
  adminImpersonateUser,
  adminResetPassword,
  adminSetRole,
  adminUnbanUser,
} from '@/actions/admin';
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
  emailVerified: boolean;
  role: string;
  banned: boolean;
  banReason: string | null;
  banExpires: string | null;
  deckCount: number;
  sessionCount: number;
  activeDeviceCount: number;
  avgScoreOn10: number | null;
  lastActiveAt: string | null;
  createdAt: string;
}

type ModalState =
  | { kind: 'ban'; user: UserRowData }
  | { kind: 'delete'; user: UserRowData }
  | { kind: 'password'; user: UserRowData; password?: string }
  | { kind: 'create' }
  | null;

const BAN_DURATIONS: { label: string; value: string }[] = [
  { label: 'Khoá vĩnh viễn (cho tới khi mở tay)', value: '' },
  { label: 'Tạm khoá 1 giờ', value: '1' },
  { label: 'Tạm khoá 24 giờ', value: '24' },
  { label: 'Tạm khoá 7 ngày', value: '168' },
  { label: 'Tạm khoá 30 ngày', value: '720' },
];

export function UsersTable({ rows, currentUserId }: { rows: UserRowData[]; currentUserId: string }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<ModalState>(null);
  const [text, setText] = useState('');
  const [banDuration, setBanDuration] = useState('');
  const [customPassword, setCustomPassword] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'user' as 'user' | 'admin' });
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
    setBanDuration('');
    setCustomPassword('');
    setDialog({ kind, user });
  }

  async function impersonate(u: UserRowData) {
    setBusy(true);
    const res = await adminImpersonateUser(u.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đang xem dưới tư cách ${u.name}`);
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <>
      <div className="flex justify-end">
        <Button
          onClick={() => {
            setNewUser({ name: '', email: '', password: '', role: 'user' });
            setDialog({ kind: 'create' });
          }}
          className="h-10"
          data-testid="create-user-button"
        >
          <UserPlus className="size-4" aria-hidden /> Tạo tài khoản mới
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Người dùng</TableHead>
              <TableHead>Vai trò</TableHead>
              <TableHead className="text-right">Bộ đề</TableHead>
              <TableHead className="text-right">Lượt thi &amp; ĐTB</TableHead>
              <TableHead>Hoạt động &amp; Thiết bị</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((u) => (
              <TableRow key={u.id} data-testid={`user-row-${u.email}`}>
                <TableCell className="whitespace-normal">
                  <Link href={`/admin/users/${u.id}`} className="font-semibold text-slate-900 hover:text-blue-700 hover:underline">
                    {u.name}
                  </Link>
                  <span className="block text-xs text-slate-600">{u.email}</span>
                  <span className="block text-[11px] text-slate-400">
                    Tạo {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                </TableCell>
                <TableCell>
                  {u.role === 'admin' ? (
                    <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100">Admin</Badge>
                  ) : (
                    <Badge variant="secondary">Người dùng</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{u.deckCount}</TableCell>
                <TableCell className="text-right tabular-nums">
                  <span className="font-medium">{u.sessionCount}</span>
                  <span className="block text-xs text-slate-500">
                    {u.avgScoreOn10 !== null ? `TB ${u.avgScoreOn10.toFixed(2)}/10` : '—'}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-slate-600">
                  {u.activeDeviceCount > 0 ? (
                    <span className="font-medium text-emerald-700">{u.activeDeviceCount} thiết bị đang mở</span>
                  ) : (
                    <span className="text-slate-400">Không có phiên mở</span>
                  )}
                  <span className="block text-slate-500">
                    {u.lastActiveAt ? `Cuối: ${new Date(u.lastActiveAt).toLocaleString('vi-VN')}` : 'Chưa hoạt động'}
                  </span>
                </TableCell>
                <TableCell>
                  {u.banned ? (
                    <span title={u.banReason ?? undefined}>
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Đã khoá</Badge>
                      {u.banExpires ? (
                        <span className="mt-0.5 block text-[11px] text-red-600">
                          đến {new Date(u.banExpires).toLocaleString('vi-VN')}
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Hoạt động</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        aria-label={`Thao tác với ${u.email}`}
                        data-testid={`user-menu-${u.email}`}
                      >
                        <MoreHorizontal aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      <DropdownMenuItem asChild className="h-10 cursor-pointer">
                        <Link href={`/admin/users/${u.id}`}>
                          <UserCog aria-hidden /> Hồ sơ giám sát 360°
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="h-10"
                        disabled={u.id === currentUserId || u.banned}
                        onSelect={() => void impersonate(u)}
                      >
                        <Eye aria-hidden /> Đóng vai người dùng này
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {u.role === 'admin' ? (
                        <DropdownMenuItem
                          className="h-10"
                          onSelect={() => void run(() => adminSetRole(u.id, 'user'), 'Đã hạ xuống người dùng thường')}
                        >
                          <ShieldOff aria-hidden /> Hạ xuống người dùng
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          className="h-10"
                          onSelect={() => void run(() => adminSetRole(u.id, 'admin'), 'Đã cấp quyền admin')}
                        >
                          <ShieldCheck aria-hidden /> Cấp quyền admin
                        </DropdownMenuItem>
                      )}
                      {u.banned ? (
                        <DropdownMenuItem
                          className="h-10"
                          onSelect={() => void run(() => adminUnbanUser(u.id), 'Đã mở khoá tài khoản')}
                        >
                          <UserCheck aria-hidden /> Mở khoá
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          className="h-10"
                          disabled={u.id === currentUserId}
                          onSelect={() => open('ban', u)}
                        >
                          <UserX aria-hidden /> Khoá tài khoản…
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem className="h-10" onSelect={() => open('password', u)}>
                        <KeyRound aria-hidden /> Đặt lại mật khẩu…
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="h-10 text-red-600 focus:text-red-700"
                        disabled={u.id === currentUserId}
                        onSelect={() => open('delete', u)}
                      >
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

      {dialog?.kind === 'create' ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tạo tài khoản mới</DialogTitle>
              <DialogDescription>
                Tạo trực tiếp tài khoản người dùng hoặc quản trị viên không cần qua bước đăng ký công khai.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="new-user-name">Họ và tên</Label>
                <Input
                  id="new-user-name"
                  value={newUser.name}
                  onChange={(e) => setNewUser((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Nguyễn Văn A"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-user-email">Email</Label>
                <Input
                  id="new-user-email"
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser((s) => ({ ...s, email: e.target.value }))}
                  placeholder="sinhvien@example.com"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-user-password">Mật khẩu khởi tạo (tối thiểu 8 ký tự)</Label>
                <Input
                  id="new-user-password"
                  type="text"
                  value={newUser.password}
                  onChange={(e) => setNewUser((s) => ({ ...s, password: e.target.value }))}
                  placeholder="Ví dụ: MatKhau123"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-user-role">Vai trò</Label>
                <select
                  id="new-user-role"
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={newUser.role}
                  onChange={(e) => setNewUser((s) => ({ ...s, role: e.target.value as 'user' | 'admin' }))}
                >
                  <option value="user">Người dùng thường</option>
                  <option value="admin">Quản trị viên (Admin)</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                disabled={busy || !newUser.name.trim() || !newUser.email.trim() || newUser.password.length < 8}
                onClick={async () => {
                  const res = await run(() => adminCreateUser(newUser), 'Đã tạo tài khoản mới');
                  if (res) setDialog(null);
                }}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null} Tạo tài khoản
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {dialog?.kind === 'ban' ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Khoá {dialog.user.email}?</DialogTitle>
              <DialogDescription>
                Người này sẽ bị đăng xuất khỏi mọi thiết bị ngay lập tức và không đăng nhập lại được trong thời gian khoá.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="ban-duration">Thời hạn khoá</Label>
                <select
                  id="ban-duration"
                  className="h-11 w-full rounded-md border bg-white px-3 text-sm"
                  value={banDuration}
                  onChange={(e) => setBanDuration(e.target.value)}
                >
                  {BAN_DURATIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ban-reason">Lý do (tuỳ chọn)</Label>
                <Input
                  id="ban-reason"
                  className="h-11 text-base"
                  value={text}
                  maxLength={300}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={async () => {
                  const hours = banDuration ? Number(banDuration) : null;
                  if ((await run(() => adminBanUser(dialog.user.id, text, hours), 'Đã khoá tài khoản')) !== null) {
                    setDialog(null);
                  }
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
              <Input
                id="delete-confirm"
                className="h-11 text-base"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={dialog.user.email}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                Huỷ
              </Button>
              <Button
                variant="destructive"
                disabled={busy || text.trim().toLowerCase() !== dialog.user.email.toLowerCase()}
                onClick={async () => {
                  if ((await run(() => adminDeleteUser(dialog.user.id, text), 'Đã xoá tài khoản')) !== null) {
                    setDialog(null);
                  }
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
                Để trống ô dưới để hệ thống tự sinh mật khẩu ngẫu nhiên, hoặc nhập mật khẩu cụ thể (≥ 8 ký tự). Người dùng sẽ bị đăng xuất khỏi mọi thiết bị.
              </DialogDescription>
            </DialogHeader>
            {dialog.password ? (
              <div className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-center">
                <p className="text-sm text-slate-600">Mật khẩu mới (hãy gửi cho người dùng ngay):</p>
                <p className="mt-1 select-all font-mono text-2xl font-bold tracking-wider" data-testid="temp-password">
                  {dialog.password}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="custom-pw">Mật khẩu tuỳ chọn (bỏ trống nếu muốn sinh tự động)</Label>
                <Input
                  id="custom-pw"
                  type="text"
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="Để trống để sinh tự động 12 ký tự"
                />
              </div>
            )}
            <DialogFooter>
              {dialog.password ? (
                <Button onClick={() => setDialog(null)}>Đã chép, đóng</Button>
              ) : (
                <>
                  <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                    Huỷ
                  </Button>
                  <Button
                    disabled={busy || (customPassword.trim().length > 0 && customPassword.trim().length < 8)}
                    data-testid="confirm-reset-password"
                    onClick={async () => {
                      const data = await run(
                        () => adminResetPassword(dialog.user.id, customPassword.trim() || undefined),
                        'Đã cập nhật mật khẩu',
                      );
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
