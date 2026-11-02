'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';

const nameSchema = z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự.').max(80, 'Họ tên quá dài.');

const passwordSchema = z
  .object({
    current: z.string().min(1, 'Hãy nhập mật khẩu hiện tại.'),
    next: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự.').max(128, 'Mật khẩu quá dài.'),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại không khớp.' })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });

type PwKey = 'current' | 'next' | 'confirm';

export function SettingsForms({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState<Partial<Record<PwKey, string>>>({});
  const [pwError, setPwError] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const parsed = nameSchema.safeParse(displayName);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0].message);
      return;
    }
    setNameError(null);
    setSavingName(true);
    const { error } = await authClient.updateUser({ name: parsed.data });
    setSavingName(false);
    if (error) {
      setNameError(authErrorMessage(error));
      return;
    }
    toast.success('Đã đổi tên hiển thị');
    router.refresh();
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    const parsed = passwordSchema.safeParse(pw);
    if (!parsed.success) {
      const errs: Partial<Record<PwKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as PwKey;
        if (!errs[key]) errs[key] = issue.message;
      }
      setPwErrors(errs);
      return;
    }
    setPwErrors({});
    setSavingPw(true);
    const { error } = await authClient.changePassword({
      currentPassword: pw.current,
      newPassword: pw.next,
      revokeOtherSessions: true,
    });
    setSavingPw(false);
    if (error) {
      setPwError(authErrorMessage(error));
      return;
    }
    setPw({ current: '', next: '', confirm: '' });
    toast.success('Đã đổi mật khẩu. Các thiết bị khác sẽ bị đăng xuất.');
  }

  const fields: [PwKey, string, string][] = [
    ['current', 'Mật khẩu hiện tại', 'current-password'],
    ['next', 'Mật khẩu mới (tối thiểu 8 ký tự)', 'new-password'],
    ['confirm', 'Nhập lại mật khẩu mới', 'new-password'],
  ];

  return (
    <div className="space-y-6">
      <form onSubmit={saveName} className="space-y-4 rounded-2xl border bg-white p-4 sm:p-5" noValidate>
        <h2 className="text-lg font-semibold">Thông tin tài khoản</h2>
        <div className="space-y-1.5">
          <Label htmlFor="settings-email">Email</Label>
          <Input id="settings-email" value={email} readOnly disabled className="h-11 text-base" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="settings-name">Tên hiển thị</Label>
          <Input
            id="settings-name"
            className="h-11 text-base"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-invalid={nameError ? true : undefined}
            autoComplete="name"
          />
          {nameError ? <p className="text-sm text-red-600">{nameError}</p> : null}
        </div>
        <Button type="submit" className="h-11" disabled={savingName || displayName.trim() === name}>
          {savingName ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Lưu tên
        </Button>
      </form>

      <form onSubmit={savePassword} className="space-y-4 rounded-2xl border bg-white p-4 sm:p-5" noValidate>
        <h2 className="text-lg font-semibold">Đổi mật khẩu</h2>
        {pwError ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {pwError}
          </div>
        ) : null}
        {fields.map(([key, label, auto]) => (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={`pw-${key}`}>{label}</Label>
            <Input
              id={`pw-${key}`}
              type="password"
              className="h-11 text-base"
              autoComplete={auto}
              value={pw[key]}
              onChange={(e) => setPw((p) => ({ ...p, [key]: e.target.value }))}
              aria-invalid={pwErrors[key] ? true : undefined}
            />
            {pwErrors[key] ? <p className="text-sm text-red-600">{pwErrors[key]}</p> : null}
          </div>
        ))}
        <Button type="submit" className="h-11" disabled={savingPw}>
          {savingPw ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Đổi mật khẩu
        </Button>
      </form>
    </div>
  );
}
