import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Previous / next links that keep the other query parameters (search, filter…). */
export function Pager({
  basePath,
  params,
  page,
  pageCount,
  total,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageCount: number;
  total: number;
}) {
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set('page', String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const btn = 'inline-flex h-10 items-center gap-1 rounded-lg border bg-white px-3 text-sm font-medium';
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
      <span>
        {total} kết quả · trang {page}/{pageCount}
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={btn} rel="prev">
            <ChevronLeft className="size-4" aria-hidden /> Trước
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link href={href(page + 1)} className={btn} rel="next">
            Sau <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </span>
    </div>
  );
}

export function SearchForm({
  action,
  q,
  placeholder,
  hidden = {},
}: {
  action: string;
  q?: string;
  placeholder: string;
  hidden?: Record<string, string | undefined>;
}) {
  return (
    <form action={action} className="flex gap-2" role="search">
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <input
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 min-w-0 flex-1 rounded-lg border bg-white px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-blue-300"
      />
      <button type="submit" className="h-11 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white">
        Tìm
      </button>
    </form>
  );
}
