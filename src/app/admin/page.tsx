import type { Metadata } from 'next';
import { adminStats } from '@/lib/services/admin-service';

export const metadata: Metadata = { title: 'Quản trị — Tổng quan' };
export const dynamic = 'force-dynamic';

function Stat({ label, value, hint, testId }: { label: string; value: string | number; hint?: string; testId: string }) {
  return (
    <div className="rounded-2xl border bg-white p-4" data-testid={testId}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export default async function AdminHomePage() {
  const s = await adminStats();
  const max = Math.max(1, ...s.sessionsPerDay.map((d) => d.count));
  const rate = s.importSuccessRate === null ? '—' : `${Math.round(s.importSuccessRate * 100)}%`;

  return (
    <>
      <h1 className="text-2xl font-bold">Tổng quan</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat testId="stat-users" label="Tổng người dùng" value={s.users} />
        <Stat testId="stat-new-users" label="Người dùng mới (7 ngày)" value={s.newUsers7d} />
        <Stat testId="stat-decks" label="Tổng bộ đề" value={s.decks} />
        <Stat testId="stat-questions" label="Tổng câu hỏi" value={s.questions} />
        <Stat testId="stat-sessions" label="Phiên học (7 ngày)" value={s.sessions7d} />
        <Stat testId="stat-imports" label="Import thành công" value={rate} hint={`${s.imports} lần import`} />
      </div>

      <section className="rounded-2xl border bg-white p-4" aria-labelledby="chart-title">
        <h2 id="chart-title" className="mb-3 font-semibold">
          Phiên học theo ngày (14 ngày gần nhất)
        </h2>
        <div
          className="flex h-40 items-end gap-1"
          role="img"
          aria-label={`Biểu đồ cột số phiên học mỗi ngày, cao nhất ${max} phiên`}
        >
          {s.sessionsPerDay.map((d) => (
            <div key={d.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${d.count} phiên`}>
              <span className="text-[10px] tabular-nums text-slate-600">{d.count > 0 ? d.count : ''}</span>
              <div
                className="w-full rounded-t bg-blue-500 transition-colors group-hover:bg-blue-700"
                style={{ height: `${Math.max(2, (d.count / max) * 100)}%`, minHeight: 2 }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-1 text-[10px] text-slate-500">
          {s.sessionsPerDay.map((d) => (
            <span key={d.date} className="flex-1 text-center">
              {d.date.slice(8)}
            </span>
          ))}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-blue-700">Xem dạng bảng</summary>
          <table className="mt-2 w-full max-w-sm text-left">
            <thead>
              <tr>
                <th className="py-1 font-medium">Ngày</th>
                <th className="py-1 text-right font-medium">Số phiên</th>
              </tr>
            </thead>
            <tbody>
              {s.sessionsPerDay.map((d) => (
                <tr key={d.date} className="border-t">
                  <td className="py-1">{d.date}</td>
                  <td className="py-1 text-right tabular-nums">{d.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
    </>
  );
}
