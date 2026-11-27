import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager, SearchForm } from '@/components/admin/pager';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { listImportLogs, type ImportLogFilter } from '@/lib/services/admin-service';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Nhật ký import' };
export const dynamic = 'force-dynamic';

const FILTERS: { value: ImportLogFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'failed', label: 'Chỉ thất bại' },
  { value: 'many-errors', label: 'Nhiều lỗi (>10% câu)' },
];

export default async function AdminImportLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const filter: ImportLogFilter = sp.filter === 'failed' || sp.filter === 'many-errors' ? sp.filter : 'all';
  const data = await listImportLogs({ filter, q: sp.q, page: sp.page });

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Nhật ký import</h1>
        <p className="text-sm text-slate-600">
          Theo dõi toàn bộ lượt tải đề cương của người dùng, phát hiện sớm các file lỗi định dạng hoặc nhận diện thiếu đáp án.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SearchForm action="/admin/import-logs" q={sp.q} placeholder="Tìm theo email hoặc tên file (.docx, .pdf)" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc nhật ký">
          {FILTERS.map((f) => {
            const spNext = new URLSearchParams();
            if (f.value !== 'all') spNext.set('filter', f.value);
            if (sp.q) spNext.set('q', sp.q);
            const qs = spNext.toString();
            return (
              <Link
                key={f.value}
                href={qs ? `/admin/import-logs?${qs}` : '/admin/import-logs'}
                aria-current={filter === f.value ? 'true' : undefined}
                className={cn(
                  'inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-medium',
                  filter === f.value ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white hover:border-slate-400',
                )}
              >
                {f.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời gian</TableHead>
              <TableHead>Người dùng</TableHead>
              <TableHead>File &amp; Bộ đề</TableHead>
              <TableHead>Kết quả</TableHead>
              <TableHead className="text-right">Số câu</TableHead>
              <TableHead>Cách đánh dấu</TableHead>
              <TableHead>Lỗi theo loại</TableHead>
              <TableHead className="text-right">Thời gian đọc</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((l) => (
              <TableRow key={l.id} data-testid="import-log-row">
                <TableCell className="whitespace-nowrap text-xs">{l.createdAt.toLocaleString('vi-VN')}</TableCell>
                <TableCell className="whitespace-normal">
                  <Link href={`/admin/users/${l.userId}`} className="font-medium hover:text-blue-700 hover:underline">
                    {l.userName}
                  </Link>
                  <span className="block text-xs text-slate-500">{l.userEmail}</span>
                </TableCell>
                <TableCell className="max-w-[14rem] whitespace-normal break-words">
                  {l.deckId ? (
                    <Link href={`/admin/decks/${l.deckId}`} className="font-medium text-blue-700 hover:underline">
                      {l.fileNames.join(', ')}
                    </Link>
                  ) : (
                    <span>{l.fileNames.join(', ')}</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {l.success ? (
                    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Thành công</Badge>
                  ) : (
                    <>
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Thất bại</Badge>
                      {l.errorMessage ? <span className="mt-1 block text-xs text-slate-600">{l.errorMessage}</span> : null}
                    </>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{l.stats?.questions ?? '—'}</TableCell>
                <TableCell className="whitespace-normal text-xs">{l.stats?.markingMethod ?? '—'}</TableCell>
                <TableCell className="max-w-[16rem] whitespace-normal text-xs">
                  {l.stats
                    ? Object.entries(l.stats.issueCounts)
                        .map(([k, v]) => `${k}×${v}`)
                        .join(', ') || '—'
                    : '—'}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs">{l.durationMs} ms</TableCell>
              </TableRow>
            ))}
            {data.rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-slate-600">
                  Chưa có bản ghi nào.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
      <Pager
        basePath="/admin/import-logs"
        params={{ filter: filter === 'all' ? undefined : filter, q: sp.q }}
        page={data.page}
        pageCount={data.pageCount}
        total={data.total}
      />
    </>
  );
}
