import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager } from '@/components/admin/pager';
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
  searchParams: Promise<{ filter?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const filter: ImportLogFilter = sp.filter === 'failed' || sp.filter === 'many-errors' ? sp.filter : 'all';
  const data = await listImportLogs({ filter, page: sp.page });

  return (
    <>
      <h1 className="text-2xl font-bold">Nhật ký import</h1>
      <p className="text-sm text-slate-600">Chỉ lưu thống kê, không lưu nội dung câu hỏi. Dùng để cải thiện bộ đọc file.</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc nhật ký">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value === 'all' ? '/admin/import-logs' : `/admin/import-logs?filter=${f.value}`}
            aria-current={filter === f.value ? 'true' : undefined}
            className={cn(
              'inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-medium',
              filter === f.value ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white hover:border-slate-400',
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời gian</TableHead>
              <TableHead>Người dùng</TableHead>
              <TableHead>File</TableHead>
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
                <TableCell className="whitespace-nowrap">{l.createdAt.toLocaleString('vi-VN')}</TableCell>
                <TableCell>{l.userEmail}</TableCell>
                <TableCell className="max-w-[14rem] whitespace-normal break-words">{l.fileNames.join(', ')}</TableCell>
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
                <TableCell className="whitespace-normal">{l.stats?.markingMethod ?? '—'}</TableCell>
                <TableCell className="max-w-[16rem] whitespace-normal text-xs">
                  {l.stats
                    ? Object.entries(l.stats.issueCounts)
                        .map(([k, v]) => `${k}×${v}`)
                        .join(', ') || '—'
                    : '—'}
                </TableCell>
                <TableCell className="text-right tabular-nums">{l.durationMs} ms</TableCell>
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
      <Pager basePath="/admin/import-logs" params={{ filter: filter === 'all' ? undefined : filter }} page={data.page} pageCount={data.pageCount} total={data.total} />
    </>
  );
}
