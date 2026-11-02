import { describe, expect, it } from 'vitest';
import { applyOptionOrder, optionOrder, seededRandom, shuffle } from './shuffle';

describe('seededRandom', () => {
  it('is deterministic for the same seed and differs between seeds', () => {
    const a = seededRandom('phiên-1');
    const b = seededRandom('phiên-1');
    const c = seededRandom('phiên-2');
    const seqA = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c)).not.toEqual(seqA);
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('accepts numeric seeds', () => {
    expect(seededRandom(42)()).toBe(seededRandom(42)());
  });
});

describe('shuffle', () => {
  it('returns a permutation without touching the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const out = shuffle(input, seededRandom('x'));
    expect(out).not.toBe(input);
    expect([...out].sort((a, b) => a - b)).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('gives the same order for the same seed', () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    expect(shuffle(items, seededRandom('abc'))).toEqual(shuffle(items, seededRandom('abc')));
    expect(shuffle(items, seededRandom('abc'))).not.toEqual(shuffle(items, seededRandom('abd')));
  });

  it('is roughly uniform', () => {
    const counts = [0, 0, 0];
    const rnd = seededRandom('uniform');
    for (let i = 0; i < 3000; i++) counts[shuffle(['a', 'b', 'c'], rnd).indexOf('a')]++;
    for (const c of counts) expect(c).toBeGreaterThan(850);
  });

  it('handles empty and single element lists', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle([1])).toEqual([1]);
  });
});

describe('optionOrder / applyOptionOrder', () => {
  const keys = ['A', 'B', 'C', 'D'];

  it('never shuffles questions flagged noShuffle', () => {
    for (let i = 0; i < 20; i++) expect(optionOrder(keys, true, seededRandom(`s${i}`))).toEqual(keys);
  });

  it('shuffles the others as a permutation of the original keys', () => {
    const order = optionOrder(keys, false, seededRandom('seed-7'));
    expect([...order].sort()).toEqual(keys);
    expect(order).toEqual(optionOrder(keys, false, seededRandom('seed-7')));
  });

  it('re-applies a stored order and keeps stray options', () => {
    const options = keys.map((k) => ({ key: k, text: `opt ${k}` }));
    expect(applyOptionOrder(options, ['C', 'A', 'D', 'B']).map((o) => o.key)).toEqual(['C', 'A', 'D', 'B']);
    expect(applyOptionOrder(options, ['C', 'Z']).map((o) => o.key)).toEqual(['C', 'A', 'B', 'D']);
    expect(applyOptionOrder(options, undefined).map((o) => o.key)).toEqual(keys);
    expect(applyOptionOrder(options, []).map((o) => o.key)).toEqual(keys);
  });
});
