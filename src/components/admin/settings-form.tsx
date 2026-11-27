'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { adminUpdateSettings } from '@/actions/admin';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { AnnouncementTone, AppSettingsShape } from '@/lib/settings';

const NUMBER_FIELDS: {
  key: 'max_decks_per_user' | 'max_questions_per_deck' | 'max_file_mb';
  label: string;
  hint: string;
  min: number;
  max: number;
}[] = [
  { key: 'max_decks_per_user', label: 'Số bộ đề tối đa mỗi người', hint: 'Mặc định 30', min: 1, max: 10000 },
  { key: 'max_questions_per_deck', label: 'Số câu tối đa mỗi bộ đề', hint: 'Mặc định 3000', min: 10, max: 50000 },
  { key: 'max_file_mb', label: 'Dung lượng file tối đa (MB)', hint: 'Mặc định 15', min: 1, max: 50 },
];

export function SettingsAdminForm({ initial }: { initial: AppSettingsShape }) {
  const router = useRouter();
  const [open, setOpen] = useState(initial.registration_open);
  const [maintenance, setMaintenance] = useState(initial.maintenance_mode);
  const [banner, setBanner] = useState(initial.announcement_banner);
  const [tone, setTone] = useState<AnnouncementTone>(initial.announcement_tone);
  const [nums, setNums] = useState({
    max_decks_per_user: String(initial.max_decks_per_user),
    max_questions_per_deck: String(initial.max_questions_per_deck),
    max_file_mb: String(initial.max_file_mb),
  });
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    for (const f of NUMBER_FIELDS) {
      const n = Number(nums[f.key]);
      if (!Number.isInteger(n) || n < f.min || n > f.max) {
        toast.error(`${f.label} phải là số nguyên từ ${f.min} đến ${f.max}.`);
        return;
      }
    }
    setBusy(true);
    const res = await adminUpdateSettings({
      registration_open: open,
      max_decks_per_user: Number(nums.max_decks_per_user),
      max_questions_per_deck: Number(nums.max_questions_per_deck),
      max_file_mb: Number(nums.max_file_mb),
      announcement_banner: banner.trim(),
      announcement_tone: tone,
      maintenance_mode: maintenance,
    });
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã lưu cài đặt');
    router.refresh();
  }

  return (
    <form onSubmit={save} className="max-w-2xl space-y-6 rounded-2xl border bg-white p-4 sm:p-6">
      <div className="space-y-4">
        <h2 className="font-semibold text-slate-900">Quyền truy cập &amp; Vận hành</h2>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <Checkbox
            checked={open}
            onCheckedChange={(v) => setOpen(v === true)}
            className="mt-0.5 size-6"
            data-testid="registration-open"
          />
          <span>
            <span className="block font-medium">Cho phép đăng ký tài khoản mới</span>
            <span className="block text-sm text-slate-600">
              Tắt đi nếu chỉ muốn người đã có tài khoản sử dụng. Email trong ADMIN_EMAILS vẫn đăng ký được.
            </span>
          </span>
        </label>

        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <Checkbox
            checked={maintenance}
            onCheckedChange={(v) => setMaintenance(v === true)}
            className="mt-0.5 size-6"
            data-testid="maintenance-mode"
          />
          <span>
            <span className="block font-medium text-amber-900">Bật chế độ bảo trì hệ thống</span>
            <span className="block text-sm text-slate-600">
              Khi bật, người dùng thường sẽ thấy màn hình tạm bảo trì; tài khoản Admin vẫn vào và kiểm tra toàn bộ chức năng bình thường.
            </span>
          </span>
        </label>
      </div>

      <hr />

      <div className="space-y-3">
        <h2 className="font-semibold text-slate-900">Thông báo nổi toàn trang (System Banner)</h2>
        <div className="space-y-1.5">
          <Label htmlFor="sys-banner">Nội dung thông báo (để trống nếu muốn tắt)</Label>
          <Textarea
            id="sys-banner"
            rows={2}
            maxLength={500}
            value={banner}
            onChange={(e) => setBanner(e.target.value)}
            placeholder="Ví dụ: Chúc các bạn sinh viên D24 ôn thi học kỳ đạt điểm A+! Hãy chia đề 252 câu thành các chặng 25 câu để học dễ nhớ hơn."
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sys-tone">Màu sắc thông báo</Label>
          <select
            id="sys-tone"
            className="h-10 w-full max-w-xs rounded-md border bg-white px-3 text-sm"
            value={tone}
            onChange={(e) => setTone(e.target.value as AnnouncementTone)}
          >
            <option value="info">Xanh dương (Thông tin chung)</option>
            <option value="success">Xanh lá (Khuyến khích / Tin mới)</option>
            <option value="warning">Vàng cam (Lưu ý / Lịch bảo trì)</option>
          </select>
        </div>
      </div>

      <hr />

      <div className="space-y-4">
        <h2 className="font-semibold text-slate-900">Giới hạn tài nguyên người dùng</h2>
        {NUMBER_FIELDS.map((f) => (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={f.key}>{f.label}</Label>
            <Input
              id={f.key}
              inputMode="numeric"
              className="h-11 max-w-48 text-base"
              value={nums[f.key]}
              onChange={(e) => setNums((n) => ({ ...n, [f.key]: e.target.value.replace(/\D/g, '') }))}
            />
            <p className="text-xs text-slate-600">{f.hint}</p>
          </div>
        ))}
      </div>

      <Button type="submit" className="h-11" disabled={busy} data-testid="save-settings">
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Lưu cài đặt
      </Button>
    </form>
  );
}
