'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Eye,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Save,
  Smartphone,
  Star,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  adminBanUser,
  adminImpersonateUser,
  adminResetPassword,
  adminRevokeAllSessions,
  adminRevokeSession,
  adminUnbanUser,
  adminUpdateUser,
} from '@/actions/admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface User360Props {
  currentAdminId: string;
  data: {
    profile: {
      id: string;
      name: string;
      email: string;
      emailVerified: boolean;
      role: string;
      banned: boolean;
      banReason: string | null;
      banExpires: string | null;
      createdAt: string;
      updatedAt: string;
    };
    accounts: { id: string; providerId: string; hasPassword: boolean; createdAt: string }[];
    sessions: {
      id: string;
      ipAddress: string | null;
      userAgent: string | null;
      deviceLabel: string;
      deviceType: 'mobile' | 'desktop';
      impersonatedBy: string | null;
      isActive: boolean;
      createdAt: string;
      expiresAt: string;
    }[];
    ownedDecks: {
      id: string;
      title: string;
      subject: string | null;
      status: 'draft' | 'ready';
      visibility: 'private' | 'public';
      questionCount: number;
      attemptCount: number;
      createdAt: string;
      updatedAt: string;
    }[];
    attempts: {
      id: string;
      deckId: string;
      deckTitle: string;
      mode: string;
      title: string | null;
      state: string;
      startedAt: string;
      finishedAt: string | null;
      correctCount: number;
      totalCount: number;
      scoreOn10: number | null;
      currentPage: number;
      timeLimitSec: number | null;
    }[];
    learningStats: {
      uniqueQuestions: number;
      totalAnswered: number;
      totalCorrect: number;
      starredCount: number;
      wrongNowCount: number;
    };
    weakQuestions: {
      questionId: string;
      deckId: string;
      deckTitle: string;
      originalNumber: number | null;
      stem: string;
      timesAnswered: number;
      timesCorrect: number;
      lastResult: boolean | null;
    }[];
    starredQuestions: {
      questionId: string;
      deckId: string;
      deckTitle: string;
      originalNumber: number | null;
      stem: string;
    }[];
    imports: {
      id: string;
      deckId: string | null;
      fileNames: string[];
      success: boolean;
      durationMs: number;
      stats: { questions: number; markingMethod: string } | null;
      errorMessage: string | null;
      createdAt: string;
    }[];
    reports: {
      id: string;
      reason: string;
      note: string | null;
      status: string;
      createdAt: string;
      deckId: string;
      deckTitle: string;
      questionId: string;
      originalNumber: number | null;
      stem: string;
    }[];
    audits: {
      id: string;
      actorEmail: string | null;
      action: string;
      targetType: string;
      targetId: string | null;
      metadata: Record<string, unknown>;
      createdAt: string;
    }[];
  };
}

const MODE_LABEL: Record<string, string> = {
  practice: 'Luyện tập',
  exam: 'Thi thử',
  wrong_review: 'Ôn câu sai',
  starred: 'Câu đặt cờ',
};

type TabKey = 'sessions' | 'attempts' | 'decks' | 'analytics' | 'logs';

export function User360Client({ currentAdminId, data }: User360Props) {
  const router = useRouter();
  const p = data.profile;
  const [tab, setTab] = useState<TabKey>('sessions');
  const [form, setForm] = useState({
    name: p.name,
    email: p.email,
    role: p.role as 'user' | 'admin',
    emailVerified: p.emailVerified,
  });
  const [newPassword, setNewPassword] = useState('');
  const [generatedPw, setGeneratedPw] = useState<string | null>(null);
  const [banReason, setBanReason] = useState(p.banReason ?? '');
  const [banHours, setBanHours] = useState('');
  const [busy, setBusy] = useState(false);

  const accuracy =
    data.learningStats.totalAnswered > 0
      ? Math.round((data.learningStats.totalCorrect / data.learningStats.totalAnswered) * 100)
      : null;
  const activeDevices = data.sessions.filter((s) => s.isActive).length;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await adminUpdateUser(p.id, form);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã cập nhật hồ sơ người dùng');
    router.refresh();
  }

  async function impersonate() {
    setBusy(true);
    const res = await adminImpersonateUser(p.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đang đóng vai ${p.name}`);
    router.push('/dashboard');
    router.refresh();
  }

  async function handleResetPw() {
    setBusy(true);
    const res = await adminResetPassword(p.id, newPassword.trim() || undefined);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    setGeneratedPw(res.data.temporaryPassword);
    setNewPassword('');
    toast.success('Đã đặt mật khẩu mới và đăng xuất mọi thiết bị');
    router.refresh();
  }

  async function handleBanToggle() {
    setBusy(true);
    const res = p.banned
      ? await adminUnbanUser(p.id)
      : await adminBanUser(p.id, banReason, banHours ? Number(banHours) : null);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(p.banned ? 'Đã mở khoá tài khoản' : 'Đã khoá tài khoản');
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{p.name}</h1>
            {p.role === 'admin' ? (
              <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100">Admin</Badge>
            ) : (
              <Badge variant="secondary">Người dùng</Badge>
            )}
            {p.banned ? (
              <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Đã khoá</Badge>
            ) : (
              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Hoạt động</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600">
            {p.email} · ID: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{p.id}</code>
          </p>
          <p className="text-xs text-slate-500">
            Đăng ký: {new Date(p.createdAt).toLocaleString('vi-VN')} · Phương thức:{' '}
            {data.accounts.map((a) => (a.providerId === 'credential' ? 'Email/Mật khẩu' : a.providerId)).join(', ') || 'Chưa liên kết'}
          </p>
          {p.banned && p.banReason ? (
            <p className="text-xs font-medium text-red-600">
              Lý do khoá: {p.banReason}
              {p.banExpires ? ` (Hết hạn: ${new Date(p.banExpires).toLocaleString('vi-VN')})` : ' (Vĩnh viễn)'}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="default"
            className="bg-purple-700 hover:bg-purple-800"
            disabled={busy || p.id === currentAdminId || p.banned}
            onClick={impersonate}
            data-testid="impersonate-user-btn"
          >
            <Eye className="size-4" aria-hidden /> Đóng vai người dùng
          </Button>
          <Button
            variant="outline"
            disabled={busy || activeDevices === 0}
            onClick={async () => {
              setBusy(true);
              const res = await adminRevokeAllSessions(p.id);
              setBusy(false);
              if (!res.ok) return void toast.error(res.error);
              toast.success(`Đã đăng xuất ${res.data.revokedCount} thiết bị`);
              router.refresh();
            }}
          >
            <LogOut className="size-4" aria-hidden /> Đăng xuất mọi thiết bị ({activeDevices})
          </Button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Bộ đề sở hữu</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{data.ownedDecks.length}</p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Tổng lượt làm bài</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{data.attempts.length}</p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Độ chính xác tích luỹ</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{accuracy !== null ? `${accuracy}%` : '—'}</p>
          <p className="text-[11px] text-slate-500">
            {data.learningStats.totalCorrect}/{data.learningStats.totalAnswered} lần trả lời
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Câu đang sai / Đặt cờ</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {data.learningStats.wrongNowCount} / {data.learningStats.starredCount} ★
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-3.5">
          <p className="text-xs text-slate-500">Thiết bị đang mở</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{activeDevices}</p>
          <p className="text-[11px] text-slate-500">Tổng {data.sessions.length} phiên gần đây</p>
        </div>
      </div>

      {/* Account Controls Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={saveProfile} className="space-y-3 rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">Chỉnh sửa thông tin tài khoản</h2>
          <div className="space-y-1">
            <Label htmlFor="u-name">Họ và tên</Label>
            <Input
              id="u-name"
              value={form.name}
              onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="u-email">Email</Label>
            <Input
              id="u-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="u-role">Vai trò</Label>
            <select
              id="u-role"
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              value={form.role}
              onChange={(e) => setForm((s) => ({ ...s, role: e.target.value as 'user' | 'admin' }))}
            >
              <option value="user">Người dùng thường</option>
              <option value="admin">Quản trị viên (Admin)</option>
            </select>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={form.emailVerified}
              onCheckedChange={(v) => setForm((s) => ({ ...s, emailVerified: v === true }))}
            />
            <span>Đã xác minh email</span>
          </label>
          <Button type="submit" size="sm" disabled={busy} data-testid="save-user-profile">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
            Lưu thông tin
          </Button>
        </form>

        <div className="space-y-3 rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">Cấp lại mật khẩu</h2>
          <p className="text-xs text-slate-600">
            Nhập mật khẩu mới (≥ 8 ký tự) hoặc để trống để sinh mật khẩu tạm ngẫu nhiên. Mọi thiết bị của user sẽ bị đăng xuất.
          </p>
          <div className="space-y-1">
            <Label htmlFor="u-pw">Mật khẩu mới (tuỳ chọn)</Label>
            <Input
              id="u-pw"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Để trống để sinh tự động"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || (newPassword.trim().length > 0 && newPassword.trim().length < 8)}
            onClick={handleResetPw}
          >
            <KeyRound className="size-4" aria-hidden /> Đặt mật khẩu mới
          </Button>
          {generatedPw ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-center">
              <span className="block text-xs text-slate-600">Mật khẩu hiện hành vừa đặt:</span>
              <span className="select-all font-mono text-lg font-bold">{generatedPw}</span>
            </div>
          ) : null}
        </div>

        <div className="space-y-3 rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">Kiểm soát truy cập (Khoá / Mở khoá)</h2>
          {p.banned ? (
            <>
              <p className="text-xs text-red-700">
                Tài khoản này đang bị khoá{p.banReason ? `: "${p.banReason}"` : '.'}
              </p>
              <Button type="button" size="sm" disabled={busy} onClick={handleBanToggle}>
                <UserCheck className="size-4" aria-hidden /> Mở khoá tài khoản ngay
              </Button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <Label htmlFor="u-ban-hours">Thời hạn khoá</Label>
                <select
                  id="u-ban-hours"
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={banHours}
                  onChange={(e) => setBanHours(e.target.value)}
                >
                  <option value="">Vĩnh viễn</option>
                  <option value="1">1 giờ</option>
                  <option value="24">24 giờ</option>
                  <option value="168">7 ngày</option>
                  <option value="720">30 ngày</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="u-ban-reason">Lý do khoá</Label>
                <Input
                  id="u-ban-reason"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Vi phạm quy chế / nghi vấn đăng nhập lạ…"
                />
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy || p.id === currentAdminId}
                onClick={handleBanToggle}
              >
                <UserX className="size-4" aria-hidden /> Khoá tài khoản
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b pb-2" role="tablist">
        {(
          [
            { key: 'sessions', label: `Thiết bị & Phiên đăng nhập (${data.sessions.length})` },
            { key: 'attempts', label: `Lịch sử Làm bài & Thi (${data.attempts.length})` },
            { key: 'decks', label: `Bộ đề sở hữu (${data.ownedDecks.length})` },
            { key: 'analytics', label: `Điểm yếu & Câu đặt cờ (${data.weakQuestions.length})` },
            { key: 'logs', label: `Import · Báo lỗi · Audit (${data.imports.length + data.audits.length})` },
          ] as { key: TabKey; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              tab === t.key ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-200',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Devices & Login Sessions */}
      {tab === 'sessions' ? (
        <div className="overflow-x-auto rounded-2xl border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Thiết bị &amp; Trình duyệt</TableHead>
                <TableHead>Địa chỉ IP</TableHead>
                <TableHead>Đăng nhập lúc</TableHead>
                <TableHead>Hết hạn</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.sessions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-normal">
                    <div className="flex items-center gap-2 font-medium">
                      {s.deviceType === 'mobile' ? (
                        <Smartphone className="size-4 shrink-0 text-slate-500" aria-hidden />
                      ) : (
                        <Laptop className="size-4 shrink-0 text-slate-500" aria-hidden />
                      )}
                      <span>{s.deviceLabel}</span>
                      {s.impersonatedBy ? (
                        <Badge className="bg-purple-100 text-purple-800">Admin đóng vai</Badge>
                      ) : null}
                    </div>
                    {s.userAgent ? (
                      <span className="mt-0.5 block max-w-md truncate text-xs text-slate-400" title={s.userAgent}>
                        {s.userAgent}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{s.ipAddress || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-slate-600">
                    {new Date(s.createdAt).toLocaleString('vi-VN')}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-slate-600">
                    {new Date(s.expiresAt).toLocaleString('vi-VN')}
                  </TableCell>
                  <TableCell>
                    {s.isActive ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Đang hiệu lực</Badge>
                    ) : (
                      <Badge variant="secondary">Hết hạn</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-red-600 hover:text-red-700"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        const res = await adminRevokeSession(s.id, p.id);
                        setBusy(false);
                        if (!res.ok) return void toast.error(res.error);
                        toast.success('Đã thu hồi phiên đăng nhập');
                        router.refresh();
                      }}
                    >
                      Thu hồi
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {data.sessions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                    Người dùng chưa có phiên đăng nhập nào đang lưu.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      ) : null}

      {/* Tab 2: Study & Exam Attempts */}
      {tab === 'attempts' ? (
        <div className="overflow-x-auto rounded-2xl border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bộ đề &amp; Tên lượt</TableHead>
                <TableHead>Chế độ</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Điểm / Kết quả</TableHead>
                <TableHead>Thời gian</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.attempts.map((a) => {
                const inProg = a.state === 'in_progress' && !a.finishedAt;
                return (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-normal">
                      <Link href={`/admin/decks/${a.deckId}`} className="font-medium hover:text-blue-700 hover:underline">
                        {a.deckTitle}
                      </Link>
                      {a.title ? <span className="block text-xs text-slate-500">{a.title}</span> : null}
                    </TableCell>
                    <TableCell>{MODE_LABEL[a.mode] ?? a.mode}</TableCell>
                    <TableCell>
                      {inProg ? (
                        <Badge className="bg-amber-100 text-amber-800">
                          Đang làm (Trang {a.currentPage + 1})
                        </Badge>
                      ) : a.state === 'abandoned' ? (
                        <Badge variant="secondary">Đã bỏ dở</Badge>
                      ) : (
                        <Badge className="bg-emerald-100 text-emerald-800">Đã nộp</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {inProg ? (
                        <span className="text-xs text-slate-500">{a.totalCount} câu</span>
                      ) : (
                        <>
                          <span className="font-semibold">
                            {a.scoreOn10 !== null ? `${a.scoreOn10.toFixed(2)}/10` : '—'}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {a.correctCount}/{a.totalCount} đúng
                          </span>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-slate-600">
                      Bắt đầu: {new Date(a.startedAt).toLocaleString('vi-VN')}
                      {a.finishedAt ? (
                        <span className="block text-slate-500">
                          Nộp: {new Date(a.finishedAt).toLocaleString('vi-VN')}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Button asChild size="sm" variant="outline" className="h-8">
                        <Link href={`/admin/sessions/${a.id}`}>Soi từng câu</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {data.attempts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                    Người dùng chưa thực hiện lượt làm bài nào.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      ) : null}

      {/* Tab 3: Owned Decks */}
      {tab === 'decks' ? (
        <div className="overflow-x-auto rounded-2xl border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tên bộ đề</TableHead>
                <TableHead>Môn học</TableHead>
                <TableHead className="text-right">Số câu</TableHead>
                <TableHead className="text-right">Lượt thi</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Hiển thị</TableHead>
                <TableHead className="w-32" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.ownedDecks.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="whitespace-normal font-medium">{d.title}</TableCell>
                  <TableCell className="text-slate-600">{d.subject || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{d.questionCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{d.attemptCount}</TableCell>
                  <TableCell>
                    {d.status === 'ready' ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Sẵn sàng</Badge>
                    ) : (
                      <Badge className="bg-amber-100 text-amber-800">Nháp</Badge>
                    )}
                  </TableCell>
                  <TableCell>{d.visibility === 'public' ? 'Công khai' : 'Riêng tư'}</TableCell>
                  <TableCell>
                    <Button asChild size="sm" variant="outline" className="h-8">
                      <Link href={`/admin/decks/${d.id}`}>Quản trị bộ đề</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {data.ownedDecks.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                    Người dùng chưa tạo bộ đề nào.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      ) : null}

      {/* Tab 4: Weak & Starred Questions */}
      {tab === 'analytics' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-white p-4">
            <h3 className="mb-3 font-semibold">Các câu người dùng này sai nhiều lần nhất</h3>
            {data.weakQuestions.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có câu hỏi làm sai nào.</p>
            ) : (
              <ul className="divide-y text-sm">
                {data.weakQuestions.map((wq) => (
                  <li key={wq.questionId} className="space-y-1 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <Link href={`/admin/decks/${wq.deckId}`} className="font-medium text-blue-700 hover:underline">
                        {wq.deckTitle} · Câu {wq.originalNumber ?? '?'}
                      </Link>
                      <span className="font-semibold text-red-600">
                        Sai {wq.timesAnswered - wq.timesCorrect}/{wq.timesAnswered} lần
                      </span>
                    </div>
                    <p className="text-slate-800">{wq.stem}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 font-semibold">
              <Star className="size-4 text-amber-500" aria-hidden /> Các câu đang gắn cờ theo dõi
            </h3>
            {data.starredQuestions.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa gắn cờ câu hỏi nào.</p>
            ) : (
              <ul className="divide-y text-sm">
                {data.starredQuestions.map((sq) => (
                  <li key={sq.questionId} className="space-y-1 py-2.5">
                    <Link href={`/admin/decks/${sq.deckId}`} className="text-xs font-medium text-blue-700 hover:underline">
                      {sq.deckTitle} · Câu {sq.originalNumber ?? '?'}
                    </Link>
                    <p className="text-slate-800">{sq.stem}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 5: Import Logs, Reports & Audit Trail */}
      {tab === 'logs' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-white p-4">
            <h3 className="mb-3 font-semibold">Lịch sử tải đề cương ({data.imports.length})</h3>
            {data.imports.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có lần tải đề nào.</p>
            ) : (
              <ul className="divide-y text-sm">
                {data.imports.map((imp) => (
                  <li key={imp.id} className="space-y-0.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{imp.fileNames.join(', ')}</span>
                      <Badge className={imp.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}>
                        {imp.success ? `${imp.stats?.questions ?? 0} câu` : 'Lỗi'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {new Date(imp.createdAt).toLocaleString('vi-VN')} · {imp.durationMs} ms
                      {imp.errorMessage ? ` · ${imp.errorMessage}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-4">
            <h3 className="mb-3 font-semibold">Nhật ký tác động quản trị ({data.audits.length})</h3>
            {data.audits.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có bản ghi kiểm toán nào.</p>
            ) : (
              <ul className="divide-y text-sm">
                {data.audits.map((al) => (
                  <li key={al.id} className="space-y-0.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-purple-800">{al.action}</span>
                      <span className="text-xs text-slate-500">
                        {new Date(al.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">Bởi: {al.actorEmail ?? 'Hệ thống'}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
