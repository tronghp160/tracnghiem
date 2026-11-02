import { describe, expect, it } from 'vitest';
import { defaultTitle, formatBytes, isPdfFile, validateImportFile } from './files';

describe('validateImportFile', () => {
  it('accepts a normal .docx', () => {
    expect(validateImportFile({ name: 'De cuong.DOCX', size: 5000 }, 15)).toBeNull();
  });
  it('explains how to convert .doc', () => {
    expect(validateImportFile({ name: 'a.doc', size: 10 }, 15)).toContain('Save As');
  });
  it('accepts PDF (experimental) files', () => {
    expect(validateImportFile({ name: 'De-cuong.PDF', size: 5000 }, 15)).toBeNull();
    expect(isPdfFile({ name: 'a.PdF' })).toBe(true);
    expect(isPdfFile({ name: 'a.docx' })).toBe(false);
  });
  it('rejects other types, temp files, empty and oversized files', () => {
    expect(validateImportFile({ name: 'a.txt', size: 10 }, 15)).toContain('.docx hoặc PDF');
    expect(validateImportFile({ name: '~$a.docx', size: 10 }, 15)).toContain('file tạm');
    expect(validateImportFile({ name: 'a.docx', size: 0 }, 15)).toContain('rỗng');
    expect(validateImportFile({ name: 'a.docx', size: 16 * 1024 * 1024 }, 15)).toContain('15 MB');
  });
});

describe('helpers', () => {
  it('derives a title from the first file name', () => {
    expect(defaultTitle([{ name: 'CNXHKH_de_cuong.docx' }])).toBe('CNXHKH de cuong');
    expect(defaultTitle([])).toBe('');
  });
  it('formats sizes', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
