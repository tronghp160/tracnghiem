// Splits "A. xxx    B. yyy    C. zzz" (several options on one line) while keeping per-option formats.

export interface InlinePiece {
  key: string;
  /** offset where the label ("B.") starts */
  labelStart: number;
  /** offset where the option content starts (right after the label and following spaces) */
  contentStart: number;
  /** exclusive end offset of the option (before the next label, trailing space trimmed) */
  end: number;
}

export interface InlineSplit {
  /** For stem mode: exclusive end of the stem text (before option A). 0 when the line starts with an option. */
  stemEnd: number;
  pieces: InlinePiece[];
}

interface Candidate {
  letter: string;
  index: number; // position of the letter
  labelEnd: number; // position after "X." and following spaces
  separated: boolean; // preceded by a tab or ≥ 2 spaces
}

const LETTERS = 'ABCDEF';

function findCandidates(text: string): Candidate[] {
  const out: Candidate[] = [];
  const re = /(^|\s)([A-Fa-f])[ \t]*([.)/:])[ \t]*/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const index = m.index + m[1].length;
    const before = text.slice(0, index);
    out.push({
      letter: m[2].toUpperCase(),
      index,
      labelEnd: re.lastIndex,
      separated: /\t\s*$|\s{2,}$/.test(before) || m[1] === '\t',
    });
    // the whitespace that ended this match may be the leading whitespace of the next label
    re.lastIndex = Math.max(index + 1, re.lastIndex - 1);
  }
  return out;
}

/** Follows A→B→C… starting at `startIdx`, only taking the label that is next in order. */
function buildChain(text: string, cands: Candidate[], startIdx: number): Candidate[] {
  const chain: Candidate[] = [cands[startIdx]];
  let expected = LETTERS.indexOf(cands[startIdx].letter) + 1;
  for (let i = startIdx + 1; i < cands.length && expected < LETTERS.length; i++) {
    const c = cands[i];
    const prev = chain[chain.length - 1];
    if (c.letter !== LETTERS[expected]) continue;
    if (c.index < prev.labelEnd) continue;
    // the previous option must contain some text, otherwise "A. B. C." noise would be split
    if (text.slice(prev.labelEnd, c.index).trim() === '') continue;
    chain.push(c);
    expected++;
  }
  return chain;
}

function toPieces(text: string, chain: Candidate[]): InlinePiece[] {
  return chain.map((c, i) => {
    const next = chain[i + 1];
    let end = next ? next.index : text.length;
    while (end > c.labelEnd && /\s/.test(text[end - 1])) end--;
    return { key: c.letter, labelStart: c.index, contentStart: c.labelEnd, end };
  });
}

/**
 * Line that STARTS with an option label: returns every in-order option found on the line
 * (a single piece when only one option is on it).
 */
export function splitLineOfOptions(text: string): InlineSplit | null {
  const cands = findCandidates(text);
  const startIdx = cands.findIndex((c) => text.slice(0, c.index).trim() === '');
  if (startIdx < 0) return null;
  const chain = buildChain(text, cands, startIdx);
  return { stemEnd: 0, pieces: toPieces(text, chain) };
}

/**
 * Stem line that may end with inline options: "Câu 5: ... ? A. x B. y C. z D. t".
 * Requires a chain starting at A of length ≥ 3 (or ≥ 2 when A directly follows a sentence end / tab).
 */
export function splitStemWithOptions(text: string): InlineSplit | null {
  const cands = findCandidates(text);
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (c.letter !== 'A' || text.slice(0, c.index).trim() === '') continue;
    const chain = buildChain(text, cands, i);
    const afterSentence = /[?:!…]\s*$/.test(text.slice(0, c.index)) || c.separated;
    if (chain.length >= 3 || (chain.length >= 2 && afterSentence)) {
      return { stemEnd: c.index, pieces: toPieces(text, chain) };
    }
  }
  return null;
}
