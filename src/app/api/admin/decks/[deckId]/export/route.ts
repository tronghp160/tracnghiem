import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/session';
import { buildDeckDocxBuffer, recordAuditLog } from '@/lib/services/admin-service';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ deckId: string }> },
) {
  const admin = await requireAdmin();
  const { deckId } = await params;

  try {
    const { buffer, filename } = await buildDeckDocxBuffer(deckId);
    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'export_deck_docx',
      targetType: 'deck',
      targetId: deckId,
      metadata: { filename },
    });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Không thể xuất file bộ đề.' }, { status: 404 });
  }
}
