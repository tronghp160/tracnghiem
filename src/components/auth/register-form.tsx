'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-errors';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự.').max(80, 'Họ tên quá dài.'),
    email: z.string().trim().email('Email không hợp lệ.'),
    password: z.string().min(8, 'Mật khẩu phải có ít nhất 8 ký tự.').max(128, 'Mật khẩu quá dài.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Mật khẩu nhập lại không khớp.',
  });

type Field = 'name' | 'email' | 'password' | 'confirm';

export function RegisterForm({
  next,
  googleEnabled,
  closed,
}: {
  next: string;
  googleEnabled: boolean;
  closed: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState<string | null>(
    closed ? 'Hệ thống đang tạm đóng đăng ký tài khoản mới.' : null,
  );
  const [loading, setLoading] = useState(false);

  const set = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [field]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const errs: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as Field;
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    const { error: err } = await authClient.signUp.email({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (err) {
      setError(authErrorMessage(err));
      setLoading(false);
      return;
    }
    router.push(next);
    router.refresh();
  }

  async function onGoogle() {
    setError(null);
    setLoading(true);
    const { error: err } = await authClient.signIn.social({ provider: 'google', callbackURL: next });
    if (err) {
      setError(authErrorMessage(err));
      setLoading(false);
    }
  }

  const fields: { id: Field; label: string; type: string; autoComplete: string }[] = [
    { id: 'name', label: 'Họ tên', type: 'text', autoComplete: 'name' },
    { id: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
    { id: 'password', label: 'Mật khẩu (tối thiểu 8 ký tự)', type: 'password', autoComplete: 'new-password' },
    { id: 'confirm', label: 'Nhập lại mật khẩu', type: 'password', autoComplete: 'new-password' },
  ];

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}
      {fields.map((f) => (
        <div key={f.id} className="space-y-1.5">
          <Label htmlFor={f.id}>{f.label}</Label>
          <Input
            id={f.id}
            name={f.id}
            type={f.type}
            autoComplete={f.autoComplete}
            className="h-11 text-base"
            value={values[f.id]}
            onChange={set(f.id)}
            aria-invalid={fieldErrors[f.id] ? true : undefined}
            disabled={closed}
          />
          {fieldErrors[f.id] ? <p className="text-sm text-red-600">{fieldErrors[f.id]}</p> : null}
        </div>
      ))}
      <Button type="submit" className="h-11 w-full text-base" disabled={loading || closed}>
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Tạo tài khoản
      </Button>
      {googleEnabled && !closed ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full text-base"
          onClick={onGoogle}
          disabled={loading}
        >
          Đăng ký với Google
        </Button>
      ) : null}
    </form>
  );
}
