// Experimental PDF reader: text + formatting reconstructed from pdf.js operator lists.
// Works in Node (tests, CLI) and inside the parser Web Worker.
import { normalizeText } from '../normalize';
import { ParseError, type Line } from '../types';
import {
  IDENTITY,
  applyMat,
  draftsToLines,
  glyphsToLines,
  hexOf,
  isNearBlack,
  isShadingBox,
  multiply,
  removePageFurniture,
  type Mat,
  type PageContent,
  type PdfBox,
  type PdfGlyph,
  type PdfHLine,
} from './geometry';

export const PDF_WARNING =
  'File PDF được đọc ở chế độ thử nghiệm: màu chữ, in đậm, gạch chân và nền tô được suy ra từ vị trí trên trang nên có thể sai. Hãy kiểm tra kỹ từng câu ở bước đối chiếu (hoặc dùng file Word nếu có).';

// ---- minimal structural types for the parts of pdf.js we use ----
interface PdfJsGlyph {
  unicode?: string;
  width?: number;
  isSpace?: boolean;
}
interface OperatorList {
  fnArray: number[];
  argsArray: unknown[][];
}
interface FontObject {
  name?: string;
  fontMatrix?: number[];
}
interface PdfPage {
  view: number[];
  rotate: number;
  commonObjs: { get(id: string): FontObject };
  getOperatorList(): Promise<OperatorList>;
  getAnnotations(): Promise<
    { subtype?: string; rect?: number[]; quadPoints?: unknown; color?: ArrayLike<number> | null }[]
  >;
  cleanup(): void;
}
interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<PdfPage>;
}
interface LoadingTask {
  promise: Promise<PdfDocument>;
  destroy(): Promise<void>;
}
interface PdfJs {
  OPS: Record<string, number>;
  getDocument(src: Record<string, unknown>): LoadingTask;
}

let pdfjsPromise: Promise<PdfJs> | null = null;

/** Loads pdf.js lazily; its "worker" code runs in the current thread (we are already in a Worker or in Node). */
function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= (async () => {
    const lib = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfJs;
    const g = globalThis as { pdfjsWorker?: unknown };
    if (!g.pdfjsWorker) {
      g.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
    }
    return lib;
  })();
  return pdfjsPromise;
}

const BOLD = /bold|black|heavy|semibold|demi/i;
const ITALIC = /italic|oblique/i;

interface TextState {
  fontId: string | null;
  size: number;
  charSpacing: number;
  wordSpacing: number;
  hScale: number;
  rise: number;
  leading: number;
}

interface GState extends TextState {
  ctm: Mat;
  fill: string | undefined;
  stroke: string | undefined;
}

const isList = (v: unknown): v is ArrayLike<number> => Array.isArray(v) || ArrayBuffer.isView(v);

const asMat = (args: unknown[]): Mat => {
  const a = (isList(args[0]) ? args[0] : args) as ArrayLike<number>;
  return [a[0], a[1], a[2], a[3], a[4], a[5]];
};

interface PathBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Axis-aligned rectangle drawn by a single sub-path (4–5 points)? Returns its local bbox. */
function rectOf(data: number[], minMax: number[]): PathBox | null {
  const xs = new Set<number>();
  const ys = new Set<number>();
  let points = 0;
  for (let i = 0; i < data.length; ) {
    const op = data[i];
    if (op === 0 || op === 1) {
      xs.add(Math.round(data[i + 1] * 100));
      ys.add(Math.round(data[i + 2] * 100));
      points++;
      i += 3;
    } else if (op === 4) {
      i += 1;
    } else {
      return null; // curves: not a plain box
    }
  }
  if (points < 2 || points > 5) return null;
  if (xs.size > 2 || ys.size > 2) return null;
  return { x0: minMax[0], y0: minMax[1], x1: minMax[2], y1: minMax[3] };
}

function interpret(
  pdfjs: PdfJs,
  ops: OperatorList,
  fonts: (id: string) => { bold: boolean; italic: boolean; fm0: number },
  page: { width: number; height: number },
): Pick<PageContent, 'glyphs' | 'boxes' | 'hlines'> {
  const O = pdfjs.OPS;
  const glyphs: PdfGlyph[] = [];
  const boxes: PdfBox[] = [];
  const hlines: PdfHLine[] = [];

  let gs: GState = {
    ctm: IDENTITY,
    fill: undefined,
    stroke: undefined,
    fontId: null,
    size: 0,
    charSpacing: 0,
    wordSpacing: 0,
    hScale: 1,
    rise: 0,
    leading: 0,
  };
  const stack: GState[] = [];
  let tm: Mat = IDENTITY;
  let tlm: Mat = IDENTITY;

  const moveText = (tx: number, ty: number) => {
    tlm = multiply([1, 0, 0, 1, tx, ty], tlm);
    tm = tlm;
  };

  const showGlyphs = (items: unknown[]) => {
    const font = gs.fontId ? fonts(gs.fontId) : { bold: false, italic: false, fm0: 0.001 };
    for (const item of items) {
      if (typeof item === 'number') {
        // TJ adjustment (thousandths of the font size, positive = move left)
        const adv = (-item / 1000) * gs.size * gs.hScale;
        tm = multiply([1, 0, 0, 1, adv, 0], tm);
        continue;
      }
      const glyph = item as PdfJsGlyph;
      const advance = ((glyph.width ?? 0) * font.fm0 * gs.size + gs.charSpacing + (glyph.isSpace ? gs.wordSpacing : 0)) * gs.hScale;
      const full = multiply(tm, gs.ctm);
      const start = applyMat(full, 0, gs.rise);
      const end = applyMat(full, advance, gs.rise);
      const scaleY = Math.hypot(full[2], full[3]);
      const ch = glyph.unicode ?? '';
      if (ch !== '' && gs.size !== 0) {
        glyphs.push({
          ch,
          x0: Math.min(start.x, end.x),
          x1: Math.max(start.x, end.x),
          y: start.y,
          size: Math.abs(gs.size) * scaleY,
          bold: font.bold,
          italic: font.italic,
          color: gs.fill && !isNearBlack(gs.fill) ? gs.fill : undefined,
        });
      }
      tm = multiply([1, 0, 0, 1, advance, 0], tm);
    }
  };

  const paint = (op: number, data: number[], minMax: number[]) => {
    const fills = op === O.fill || op === O.eoFill || op === O.fillStroke || op === O.eoFillStroke || op === O.closeFillStroke;
    const strokes = op === O.stroke || op === O.closeStroke || op === O.fillStroke || op === O.eoFillStroke || op === O.closeFillStroke;
    if (!fills && !strokes) return;
    const bbox = minMax.length === 4 ? { x0: minMax[0], y0: minMax[1], x1: minMax[2], y1: minMax[3] } : null;
    if (!bbox) return;
    const a = applyMat(gs.ctm, bbox.x0, bbox.y0);
    const b = applyMat(gs.ctm, bbox.x1, bbox.y1);
    const x0 = Math.min(a.x, b.x);
    const x1 = Math.max(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const y1 = Math.max(a.y, b.y);
    const height = y1 - y0;

    if (height <= 1.6 && x1 - x0 > 3) {
      // thin horizontal rule: underline candidate
      hlines.push({ x0, x1, y: (y0 + y1) / 2 });
      return;
    }
    if (fills && gs.fill) {
      const rect = rectOf(data, [bbox.x0, bbox.y0, bbox.x1, bbox.y1]);
      if (rect) {
        const box: PdfBox = { x0, y0, x1, y1, color: gs.fill };
        if (isShadingBox(box, page)) boxes.push(box);
      }
    }
  };

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i] ?? [];
    switch (fn) {
      case O.save:
        stack.push({ ...gs });
        break;
      case O.restore: {
        const prev = stack.pop();
        if (prev) gs = prev;
        break;
      }
      case O.transform:
        gs = { ...gs, ctm: multiply(asMat(args), gs.ctm) };
        break;
      case O.paintFormXObjectBegin:
        stack.push({ ...gs });
        if (isList(args[0])) gs = { ...gs, ctm: multiply(asMat([args[0]]), gs.ctm) };
        break;
      case O.paintFormXObjectEnd: {
        const prev = stack.pop();
        if (prev) gs = prev;
        break;
      }
      case O.beginText:
        tm = IDENTITY;
        tlm = IDENTITY;
        break;
      case O.setFont:
        gs = { ...gs, fontId: String(args[0]), size: Number(args[1]) };
        break;
      case O.setTextMatrix:
        tm = asMat(args);
        tlm = tm;
        break;
      case O.moveText:
        moveText(Number(args[0]), Number(args[1]));
        break;
      case O.setLeadingMoveText:
        gs = { ...gs, leading: -Number(args[1]) };
        moveText(Number(args[0]), Number(args[1]));
        break;
      case O.nextLine:
        moveText(0, -gs.leading);
        break;
      case O.setLeading:
        gs = { ...gs, leading: Number(args[0]) };
        break;
      case O.setCharSpacing:
        gs = { ...gs, charSpacing: Number(args[0]) };
        break;
      case O.setWordSpacing:
        gs = { ...gs, wordSpacing: Number(args[0]) };
        break;
      case O.setHScale:
        gs = { ...gs, hScale: Number(args[0]) / 100 };
        break;
      case O.setTextRise:
        gs = { ...gs, rise: Number(args[0]) };
        break;
      case O.showText:
      case O.showSpacedText:
        showGlyphs((args[0] as unknown[]) ?? []);
        break;
      case O.nextLineShowText:
        moveText(0, -gs.leading);
        showGlyphs((args[0] as unknown[]) ?? []);
        break;
      case O.nextLineSetSpacingShowText:
        gs = { ...gs, wordSpacing: Number(args[0]), charSpacing: Number(args[1]) };
        moveText(0, -gs.leading);
        showGlyphs((args[2] as unknown[]) ?? []);
        break;
      case O.setFillRGBColor:
        gs = { ...gs, fill: hexOf(String(args[0])) };
        break;
      case O.setStrokeRGBColor:
        gs = { ...gs, stroke: hexOf(String(args[0])) };
        break;
      case O.constructPath:
        paint(Number(args[0]), (args[1] as number[][])[0] ?? [], (args[2] as number[]) ?? []);
        break;
      default:
        break;
    }
  }
  return { glyphs, boxes, hlines };
}

/** Highlight annotations (added with a PDF reader's highlighter) behave like shaded boxes. */
async function annotationBoxes(page: PdfPage): Promise<PdfBox[]> {
  const out: PdfBox[] = [];
  let annots: Awaited<ReturnType<PdfPage['getAnnotations']>> = [];
  try {
    annots = await page.getAnnotations();
  } catch {
    return out;
  }
  for (const a of annots) {
    if (a.subtype !== 'Highlight') continue;
    const c = a.color ? Array.from(a.color as ArrayLike<number>) : [255, 255, 0];
    const hex = [c[0] ?? 255, c[1] ?? 255, c[2] ?? 0]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    const q = a.quadPoints as ArrayLike<unknown> | undefined;
    const quads: number[][] = [];
    if (q && q.length > 0) {
      const first = q[0];
      if (typeof first === 'number') {
        const nums = Array.from(q as ArrayLike<number>);
        for (let i = 0; i + 7 < nums.length; i += 8) quads.push(nums.slice(i, i + 8));
      } else {
        // array of {x,y} points, 4 per quad
        const pts = Array.from(q as ArrayLike<{ x: number; y: number }>);
        for (let i = 0; i + 3 < pts.length; i += 4) quads.push(pts.slice(i, i + 4).flatMap((p) => [p.x, p.y]));
      }
    }
    if (quads.length === 0 && a.rect) quads.push([a.rect[0], a.rect[3], a.rect[2], a.rect[3], a.rect[0], a.rect[1], a.rect[2], a.rect[1]]);
    for (const n of quads) {
      const xs = [n[0], n[2], n[4], n[6]];
      const ys = [n[1], n[3], n[5], n[7]];
      out.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), color: hex });
    }
  }
  return out;
}

export interface PdfReadResult {
  lines: Line[];
  pages: number;
}

/** Reads a PDF into formatted Lines (same shape the .docx reader produces). */
export async function readPdfLines(file: ArrayBuffer | Uint8Array, onProgress?: (page: number, total: number) => void): Promise<PdfReadResult> {
  const pdfjs = await loadPdfJs();
  const bytes = file instanceof Uint8Array ? new Uint8Array(file) : new Uint8Array(file.slice(0));
  let doc: PdfDocument;
  const task = pdfjs.getDocument({
      data: bytes,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      fontExtraProperties: true,
      enableXfa: false,
      verbosity: 0,
  });
  try {
    doc = await task.promise;
  } catch (err) {
    await task.destroy().catch(() => undefined);
    const name = (err as { name?: string }).name ?? '';
    if (name === 'PasswordException') {
      throw new ParseError('CORRUPT', 'PDF này được đặt mật khẩu. Hãy bỏ mật khẩu rồi tải lại.');
    }
    throw new ParseError('NOT_PDF', 'File không phải PDF hợp lệ hoặc đã bị hỏng.');
  }

  try {
    const pages: ReturnType<typeof glyphsToLines>[] = [];
    let glyphCount = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const [x0, y0, x1, y1] = page.view;
      const size = { width: x1 - x0, height: y1 - y0 };
      const ops = await page.getOperatorList();

      const fontCache = new Map<string, { bold: boolean; italic: boolean; fm0: number }>();
      const fonts = (id: string) => {
        let f = fontCache.get(id);
        if (!f) {
          let name = '';
          let fm0 = 0.001;
          try {
            const obj = page.commonObjs.get(id);
            name = obj?.name ?? '';
            fm0 = obj?.fontMatrix?.[0] ?? 0.001;
          } catch {
            // font not resolved: keep defaults
          }
          f = { bold: BOLD.test(name), italic: ITALIC.test(name), fm0: fm0 || 0.001 };
          fontCache.set(id, f);
        }
        return f;
      };

      const content = interpret(pdfjs, ops, fonts, size);
      const annotated = await annotationBoxes(page);
      const pageContent: PageContent = {
        ...size,
        glyphs: content.glyphs.map((g) => ({ ...g, ch: normalizeText(g.ch) })),
        boxes: [...content.boxes, ...annotated.filter((b) => isShadingBox(b, size))],
        hlines: content.hlines,
      };
      glyphCount += pageContent.glyphs.filter((g) => g.ch.trim() !== '').length;
      pages.push(glyphsToLines(pageContent, n));
      page.cleanup();
    }

    if (glyphCount < Math.max(20, doc.numPages * 10)) {
      throw new ParseError(
        'EMPTY',
        'PDF này gần như không có chữ — có thể là bản scan (ảnh chụp). ÔnNhanh chưa đọc được ảnh; hãy dùng bản Word hoặc dán văn bản.',
      );
    }
    return { lines: draftsToLines(removePageFurniture(pages)), pages: doc.numPages };
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
