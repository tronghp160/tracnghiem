import JSZip from 'jszip';
import type { Line, RunFormat, Segment } from '../types';

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

/** Builds a minimal .docx from raw WordprocessingML snippets. */
export async function buildDocx(
  body: string,
  parts: { styles?: string; numbering?: string } = {},
): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document ${NS}><w:body>${body}</w:body></w:document>`);
  if (parts.styles) zip.file('word/styles.xml', `<?xml version="1.0"?><w:styles ${NS}>${parts.styles}</w:styles>`);
  if (parts.numbering) zip.file('word/numbering.xml', `<?xml version="1.0"?><w:numbering ${NS}>${parts.numbering}</w:numbering>`);
  return zip.generateAsync({ type: 'uint8array' });
}

/** <w:p> with plain runs; each run is [text, rPrXml?] */
export function p(runs: ([string] | [string, string])[] | string, pPr = ''): string {
  const rs = typeof runs === 'string' ? [[runs] as [string]] : runs;
  const body = rs
    .map(([t, rpr]) => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r>`)
    .join('');
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${body}</w:p>`;
}

export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const HL = '<w:highlight w:val="yellow"/>';

/** Quick Line factory for structure / detection tests. */
export function L(text: string, fmt: RunFormat = {}, extra: Partial<Line> = {}): Line {
  return { index: 0, text, segments: [{ text, fmt }], ...extra };
}

/** Line made of several formatted segments. */
export function LS(segs: [string, RunFormat?][], extra: Partial<Line> = {}): Line {
  const segments: Segment[] = segs.map(([text, fmt]) => ({ text, fmt: fmt ?? {} }));
  return { index: 0, text: segments.map((s) => s.text).join(''), segments, ...extra };
}

/** Assigns sequential indexes. */
export function indexed(lines: Line[]): Line[] {
  return lines.map((l, i) => ({ ...l, index: i }));
}

/** A complete question block: stem + A-D, answer index marked with `fmt`. */
export function questionBlock(n: number, correct: number | null, fmt: RunFormat = { highlight: 'yellow' }): Line[] {
  const out: Line[] = [L(`Câu ${n}: Nội dung câu hỏi số ${n} là gì?`)];
  ['A', 'B', 'C', 'D'].forEach((k, i) => {
    out.push(L(`${k}. Phương án ${k} của câu ${n}`, i === correct ? fmt : {}));
  });
  return out;
}
