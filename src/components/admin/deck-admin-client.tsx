'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRightLeft, Copy, Download, ExternalLink, Loader2, Save } from 'lucide-react';
import { adminCloneDeck, adminTransferDeck, adminUpdateDeck } from '@/actions/admin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function DeckAdminControls({
  deck,
}: {
  deck: {
    id: string;
    title: string;
    subject: string | null;
    status: 'draft' | 'ready';
    visibility: 'private' | 'public';
    ownerEmail: string;
  };
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: deck.title,
    subject: deck.subject ?? '',
    status: deck.status,
    visibility: deck.visibility,
  });
  const [transferEmail, setTransferEmail] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await adminUpdateDeck(deck.id, form);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã cập nhật thông tin bộ đề');
    router.refresh();
  }

  async function transfer() {
    if (!transferEmail.trim()) return;
    setBusy(true);
    const res = await adminTransferDeck(deck.id, transferEmail);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Đã chuyển quyền sở hữu cho ${res.data.ownerEmail}`);
    setTransferEmail('');
    router.refresh();
  }

  async function clone() {
    setBusy(true);
    const res = await adminCloneDeck(deck.id, transferEmail.trim() || undefined);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Đã tạo bản sao bộ đề');
    router.push(`/admin/decks/${res.data.deckId}`);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <form onSubmit={save} className="space-y-3 rounded-2xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Thiết lập &amp; Chỉnh sửa Bộ đề</h2>
          <div className="flex flex-wrap gap-2">
            <Button asChild type="button" size="sm" variant="outline">
              <Link href={`/decks/${deck.id}/review`}>
                <ExternalLink className="size-3.5" aria-hidden /> Trình Đối chiếu đầy đủ
              </Link>
            </Button>
            <Button asChild type="button" size="sm" variant="outline">
              <a href={`/api/admin/decks/${deck.id}/export`}>
                <Download className="size-3.5" aria-hidden /> Xuất file .docx
              </a>
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="dk-title">Tên bộ đề</Label>
            <Input
              id="dk-title"
              value={form.title}
              onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dk-subject">Môn học</Label>
            <Input
              id="dk-subject"
              value={form.subject}
              onChange={(e) => setForm((s) => ({ ...s, subject: e.target.value }))}
              placeholder="Ví dụ: Chủ nghĩa xã hội khoa học"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dk-status">Trạng thái</Label>
            <select
              id="dk-status"
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              value={form.status}
              onChange={(e) => setForm((s) => ({ ...s, status: e.target.value as 'draft' | 'ready' }))}
            >
              <option value="ready">Sẵn sàng học (Ready)</option>
              <option value="draft">Bản nháp (Draft)</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="dk-vis">Chế độ hiển thị</Label>
            <select
              id="dk-vis"
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              value={form.visibility}
              onChange={(e) => setForm((s) => ({ ...s, visibility: e.target.value as 'private' | 'public' }))}
            >
              <option value="private">Riêng tư (Chỉ chủ sở hữu)</option>
              <option value="public">Công khai (Chia sẻ link)</option>
            </select>
          </div>
        </div>

        <Button type="submit" size="sm" disabled={busy || !form.title.trim()}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
          Lưu cài đặt bộ đề
        </Button>
      </form>

      <div className="space-y-3 rounded-2xl border bg-white p-4">
        <h2 className="font-semibold">Chuyển chủ sở hữu / Nhân bản bộ đề</h2>
        <p className="text-xs text-slate-600">
          Chủ hiện tại: <b>{deck.ownerEmail}</b>. Nhập email người nhận để chuyển quyền sở hữu hoặc nhân bản sang tài khoản đó (để trống nếu nhân bản cho chính Admin).
        </p>
        <div className="space-y-1">
          <Label htmlFor="dk-transfer">Email tài khoản đích</Label>
          <Input
            id="dk-transfer"
            type="email"
            value={transferEmail}
            onChange={(e) => setTransferEmail(e.target.value)}
            placeholder="sinhvien@example.com"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy || !transferEmail.trim()} onClick={transfer}>
            <ArrowRightLeft className="size-4" aria-hidden /> Chuyển chủ sở hữu
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={clone}>
            <Copy className="size-4" aria-hidden /> Nhân bản bộ đề
          </Button>
        </div>
      </div>
    </div>
  );
}
