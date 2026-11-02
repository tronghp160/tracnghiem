import JSZip from 'jszip';
import { ParseError } from '../types';

export interface DocxParts {
  documentXml: string;
  stylesXml: string | null;
  numberingXml: string | null;
}

/** Unzips a .docx and returns the XML parts the parser needs. */
export async function unzipDocx(data: ArrayBuffer | Uint8Array): Promise<DocxParts> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new ParseError(
      'NOT_DOCX',
      'File không phải định dạng .docx hợp lệ. Nếu là file .doc, hãy mở bằng Word và chọn Lưu thành (Save As) → .docx',
    );
  }
  const doc = zip.file('word/document.xml');
  if (!doc) {
    throw new ParseError(
      'NOT_DOCX',
      'File không phải định dạng .docx hợp lệ. Nếu là file .doc, hãy mở bằng Word và chọn Lưu thành (Save As) → .docx',
    );
  }
  const read = async (path: string) => {
    const f = zip.file(path);
    return f ? await f.async('string') : null;
  };
  return {
    documentXml: await doc.async('string'),
    stylesXml: await read('word/styles.xml'),
    numberingXml: await read('word/numbering.xml'),
  };
}
