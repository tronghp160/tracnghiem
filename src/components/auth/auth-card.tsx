import Link from 'next/link';
import { BookOpenCheck } from 'lucide-react';

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <Link
        href="/"
        className="mb-6 flex items-center justify-center gap-2 text-2xl font-bold text-blue-600"
      >
        <BookOpenCheck className="size-7" aria-hidden /> ÔnNhanh
      </Link>
      <div className="rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-bold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
        <div className="mt-5">{children}</div>
      </div>
      {footer ? <p className="mt-4 text-center text-sm text-slate-600">{footer}</p> : null}
    </div>
  );
}
