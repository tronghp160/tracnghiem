// Seeded shuffling: a session's question / option order is generated once, stored, and replayed on refresh.

/** xmur3 string hash → 32-bit seed. */
function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32 PRNG: returns a function producing floats in [0, 1). */
export function seededRandom(seed: string | number): () => number {
  let a = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates; returns a new array and leaves the input untouched. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Display order of an option list as a list of ORIGINAL keys.
 * Questions flagged `noShuffle` ("Cả A và B…") always keep their order.
 */
export function optionOrder(keys: readonly string[], noShuffle: boolean, random: () => number): string[] {
  return noShuffle ? [...keys] : shuffle(keys, random);
}

/** Applies a stored key order to options; keys missing from the order are appended (defensive). */
export function applyOptionOrder<T extends { key: string }>(options: readonly T[], order: readonly string[] | undefined): T[] {
  if (!order || order.length === 0) return [...options];
  const byKey = new Map(options.map((o) => [o.key, o]));
  const out: T[] = [];
  for (const k of order) {
    const o = byKey.get(k);
    if (o) {
      out.push(o);
      byKey.delete(k);
    }
  }
  for (const o of options) if (byKey.has(o.key)) out.push(o);
  return out;
}
