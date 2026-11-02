// Text normalisation helpers (pure, no DOM).

const SPECIAL_SPACES = /[  -​  　﻿]/g;

/** NFC + exotic spaces → normal space. Keeps tabs and newlines (they are structural). */
export function normalizeText(input: string): string {
  return input.normalize('NFC').replace(SPECIAL_SPACES, ' ');
}

/** Collapses runs of spaces/tabs into one space and trims. Newlines are preserved. */
export function collapseSpaces(input: string): string {
  return input
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .trim();
}

/** Lower-case, no diacritics, no punctuation: used to compare stems for duplicates. */
export function normalizeForCompare(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Characters that appear when Vietnamese TCVN3 (ABC) text is read as Latin-1/Windows-1252.
const TCVN3_CHARS = /[¸µ¶·¹¨¾»¼½Æ©ÇÊÉËÌÎÏ®ªÞ¡¢£¤¥¦§«¬­°±²³´]/g;
// Vietnamese letters/tone marks in proper Unicode.
const VIET_UNICODE =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/gi;

export interface LegacyEncodingStats {
  legacy: number;
  unicodeViet: number;
  letters: number;
}

export function legacyEncodingStats(text: string): LegacyEncodingStats {
  const legacy = text.match(TCVN3_CHARS)?.length ?? 0;
  const unicodeViet = text.match(VIET_UNICODE)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return { legacy, unicodeViet, letters };
}

/** True when a piece of text looks like TCVN3/VNI mojibake rather than Unicode Vietnamese. */
export function looksLegacyEncoded(text: string): boolean {
  const s = legacyEncodingStats(text);
  // real TCVN3 text still contains a few genuine letters (ê …), so compare against Unicode Vietnamese
  return s.legacy >= 3 && s.legacy >= 3 * s.unicodeViet && s.legacy / Math.max(1, s.letters) > 0.03;
}

/** Document-level check used for the summary warning. */
export function documentLooksLegacy(texts: string[]): boolean {
  let legacy = 0;
  let unicodeViet = 0;
  let letters = 0;
  for (const t of texts) {
    const s = legacyEncodingStats(t);
    legacy += s.legacy;
    unicodeViet += s.unicodeViet;
    letters += s.letters;
  }
  if (letters === 0) return false;
  return legacy / letters > 0.05 && legacy >= 3 * unicodeViet;
}
