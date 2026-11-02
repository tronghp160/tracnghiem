'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ClipboardList, FileUp, MoreHorizontal, Pencil, PencilLine, Trash2 } from 'lucide-react';
import { deleteDeck, renameDeck } from '@/actions/deck';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/review/review-dialogs';
import { SUBJECT_SUGGESTIONS } from '@/lib/import/files';

export function DeckActions({ deckId, title, subject }: { deckId: string; title: string; subject: string | null }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const [name, setName] = useState(title);
  const [subj, setSubj] = useState(subject ?? '');
  const [busy, setBusy] = useState(false);

  async function rename() {
    setBusy(true);
    const res = await renameDeck(deckId, name, subj);
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Đã đổi tên bộ đề');
    setDialog(null);
    router.refresh();
  }

  async function remove() {
    const res = await deleteDeck(deckId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Đã xoá bộ đề');
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" className="h-10" data-testid="edit-deck">
          <Link href={`/decks/${deckId}/review`}>
            <Pencil aria-hidden /> Sửa đề
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-10">
          <Link href={`/decks/${deckId}/answer-sheet`}>
            <ClipboardList aria-hidden /> Bảng đáp án
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="size-10" aria-label="Thêm thao tác" data-testid="deck-menu">
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild className="h-10">
              <Link href={`/import?replace=${deckId}`} data-testid="replace-deck">
                <FileUp aria-hidden /> Thay bằng file mới
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem className="h-10" onSelect={() => setDialog('rename')}>
              <PencilLine aria-hidden /> Đổi tên
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-10 text-red-600 focus:text-red-700" onSelect={() => setDialog('delete')}>
              <Trash2 aria-hidden /> Xoá bộ đề
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {dialog === 'rename' ? (
        <Dialog open onOpenChange={(o) => !o && !busy && setDialog(null)}>
          <DialogContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void rename();
              }}
            >
              <DialogHeader>
                <DialogTitle>Đổi tên bộ đề</DialogTitle>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="rename-title">Tên bộ đề</Label>
                <Input id="rename-title" className="h-11 text-base" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} autoFocus />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rename-subject">Môn học</Label>
                <Input id="rename-subject" className="h-11 text-base" list="rename-subjects" value={subj} maxLength={120} onChange={(e) => setSubj(e.target.value)} />
                <datalist id="rename-subjects">
                  {SUBJECT_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                  Huỷ
                </Button>
                <Button type="submit" disabled={busy || !name.trim()}>
                  Lưu
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {dialog === 'delete' ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Xoá bộ đề "${title}"?`}
          description="Toàn bộ câu hỏi và lịch sử làm bài của bộ đề này sẽ bị xoá vĩnh viễn, không thể hoàn tác."
          confirmLabel="Xoá bộ đề"
          destructive
          onConfirm={remove}
        />
      ) : null}
    </>
  );
}
