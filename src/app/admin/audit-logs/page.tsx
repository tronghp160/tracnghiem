import type { Metadata } from 'next';
import Link from 'next/link';
import { Pager, SearchForm } from '@/components/admin/pager';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { listAuditLogs } from '@/lib/services/admin-service';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Quản trị — Nhật ký kiểm toán (Audit Logs)' };
export const dynamic = 'force-dynamic';

const TARGETS = [
  { value: 'all', label: 'Tất cả đối tượng' },
  { value: 'user', label: 'Người dùng' },
  { value: 'deck', label: 'Bộ đề' },
  { value: 'question', label: 'Câu hỏi' },
  { value: 'session', label: 'Phòng thi' },
  { value: 'report', label: 'Báo lỗi' },
  { value: 'settings', label: 'Cài đặt' },
] as const;

function targetLink(targetType: string, targetId: string | null): string | null {
  if (!targetId) return null;
  if (targetType === 'user') return `/admin/users/${targetId}`;
  if (targetType === 'deck') return `/admin/decks/${targetId}`;
  if (targetType === 'session') return `/admin/sessions/${targetId}`;
  return null;
}

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; targetType?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const targetType = TARGETS.some((t) => t.value === sp.targetType) ? sp.targetType! : 'all';
  const data = await listAuditLogs({ q: sp.q, targetType, page: sp.page });

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Nhật ký quản trị (Audit Logs)</h1>
        <p className="text-sm text-slate-600">
          Lưu vết bền vững toàn bộ thao tác của Admin lên tài khoản, phiên đăng nhập, bộ đề, câu hỏi, lượt thi và cài đặt.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SearchForm action="/admin/audit-logs" q={sp.q} placeholder="Tìm theo hành động, email admin hoặc ID đối tượng" />
        <div className="flex flex-wrap gap-1.5">
          {TARGETS.map((t) => {
            const next = new URLSearchParams();
            if (t.value !== 'all') next.set('targetType', t.value);
            if (sp.q) next.set('q', sp.q);
            const qs = next.toString();
            return (
              <Link
                key={t.value}
                href={qs ? `/admin/audit-logs?${qs}` : '/admin/audit-logs'}
                className={cn(
                  'inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium',
                  targetType === t.value ? 'border-slate-900 bg-slate-900 text-white' : 'bg-white text-slate-700',
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời điểm</TableHead>
              <TableHead>Người thực hiện</TableHead>
              <TableHead>Hành động</TableHead>
              <TableHead>Đối tượng tác động</TableHead>
              <TableHead>Chi tiết dữ liệu (Metadata)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => {
              const href = targetLink(row.targetType, row.targetId);
              const metaKeys = Object.keys(row.metadata ?? {});
              return (
                <TableRow key={row.id} data-testid="audit-log-row">
                  <TableCell className="whitespace-nowrap text-xs text-slate-600">
                    {row.createdAt.toLocaleString('vi-VN')}
                  </TableCell>
                  <TableCell className="whitespace-normal text-sm">
                    {row.actorId ? (
                      <Link href={`/admin/users/${row.actorId}`} className="font-medium hover:text-blue-700 hover:underline">
                        {row.actorEmail ?? row.actorId}
                      </Link>
                    ) : (
                      <span>{row.actorEmail ?? 'Hệ thống'}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge className="bg-purple-100 font-mono text-xs text-purple-900 hover:bg-purple-100">
                      {row.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-normal text-xs">
                    <span className="font-semibold uppercase text-slate-500">{row.targetType}</span>
                    {row.targetId ? (
                      href ? (
                        <Link href={href} className="mt-0.5 block font-mono text-blue-700 hover:underline">
                          {row.targetId}
                        </Link>
                      ) : (
                        <span className="mt-0.5 block font-mono text-slate-600">{row.targetId}</span>
                      )
                    ) : null}
                  </TableCell>
                  <TableCell className="max-w-md whitespace-normal text-xs">
                    {metaKeys.length > 0 ? (
                      <details>
                        <summary className="cursor-pointer text-blue-700 hover:underline">
                          Xem chi tiết ({metaKeys.length} trường)
                        </summary>
                        <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-100">
                          {JSON.stringify(row.metadata, null, 2)}
                        </pre>
                      </details>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {data.rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-slate-600">
                  Chưa có bản ghi kiểm toán nào.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      <Pager
        basePath="/admin/audit-logs"
        params={{ q: sp.q, targetType: targetType === 'all' ? undefined : targetType }}
        page={data.page}
        pageCount={data.pageCount}
        total={data.total}
      />
    </>
  );
}
