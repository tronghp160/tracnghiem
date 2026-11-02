import { describe, expect, it, vi } from 'vitest';
import { AnswerQueue, type QueueStorage, type QueuedAnswer, type SendOutcome } from './answer-queue';

function memoryStorage(): QueueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const ok: SendOutcome = { kind: 'ok' };

describe('AnswerQueue', () => {
  it('sends answers in order and empties itself', async () => {
    const sent: string[] = [];
    const q = new AnswerQueue({
      storageKey: 'k',
      send: async (i) => {
        sent.push(`${i.questionId}:${i.chosenKey}`);
        return ok;
      },
    });
    q.enqueue('a', 'A');
    q.enqueue('b', 'B');
    expect(q.pending).toBe(2);
    expect(await q.flush()).toBe(true);
    expect(sent).toEqual(['a:A', 'b:B']);
    expect(q.pending).toBe(0);
  });

  it('keeps only the latest answer per question', async () => {
    const send = vi.fn(async (item: QueuedAnswer): Promise<SendOutcome> => (item ? ok : ok));
    const q = new AnswerQueue({ storageKey: 'k', send });
    q.enqueue('a', 'A');
    q.enqueue('b', 'B');
    q.enqueue('a', 'C');
    await q.flush();
    expect(send.mock.calls.map((c) => c[0])).toEqual([
      { questionId: 'b', chosenKey: 'B' },
      { questionId: 'a', chosenKey: 'C' },
    ]);
  });

  it('keeps items after a network failure and retries later', async () => {
    let online = false;
    const send = vi.fn(async () => {
      if (!online) throw new Error('Failed to fetch');
      return ok;
    });
    const q = new AnswerQueue({ storageKey: 'k', send });
    q.enqueue('a', 'A');
    expect(await q.flush()).toBe(false);
    expect(q.pending).toBe(1);
    online = true;
    expect(await q.flush()).toBe(true);
    expect(q.pending).toBe(0);
  });

  it('persists to storage and restores after a reload', async () => {
    const storage = memoryStorage();
    const offline = new AnswerQueue({
      storageKey: 'sess-1',
      storage,
      send: async () => {
        throw new Error('offline');
      },
    });
    offline.enqueue('a', 'B');
    offline.enqueue('b', null);
    await offline.flush();
    expect(JSON.parse(storage.data.get('sess-1')!)).toHaveLength(2);

    const sent: string[] = [];
    const after = new AnswerQueue({
      storageKey: 'sess-1',
      storage,
      send: async (i) => {
        sent.push(i.questionId);
        return ok;
      },
    });
    expect(after.snapshot()).toEqual([
      { questionId: 'a', chosenKey: 'B' },
      { questionId: 'b', chosenKey: null },
    ]);
    await after.flush();
    expect(sent).toEqual(['a', 'b']);
    expect(storage.data.has('sess-1')).toBe(false);
  });

  it('drops rejected items and reports them', async () => {
    const onRejected = vi.fn();
    const q = new AnswerQueue({
      storageKey: 'k',
      send: async () => ({ kind: 'rejected', message: 'Phiên này đã kết thúc.' }),
      onRejected,
    });
    q.enqueue('a', 'A');
    expect(await q.flush()).toBe(true);
    expect(q.pending).toBe(0);
    expect(onRejected).toHaveBeenCalledWith({ questionId: 'a', chosenKey: 'A' }, 'Phiên này đã kết thúc.');
  });

  it('does not lose an answer changed while the old one was in flight', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const sent: string[] = [];
    const q = new AnswerQueue({
      storageKey: 'k',
      send: async (i) => {
        sent.push(`${i.questionId}:${i.chosenKey}`);
        if (sent.length === 1) await gate;
        return ok;
      },
    });
    q.enqueue('a', 'A');
    const flushing = q.flush();
    q.enqueue('a', 'C'); // changed while "A" is being sent
    release();
    await flushing;
    await q.flush();
    expect(sent).toEqual(['a:A', 'a:C']);
    expect(q.pending).toBe(0);
  });

  it('ignores corrupt storage and notifies listeners', () => {
    const storage = memoryStorage();
    storage.setItem('k', '{not json');
    const onChange = vi.fn();
    const q = new AnswerQueue({ storageKey: 'k', storage, send: async () => ok, onChange });
    expect(q.pending).toBe(0);
    q.enqueue('a', 'A');
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it('flushAll gives up after the given number of attempts', async () => {
    const q = new AnswerQueue({
      storageKey: 'k',
      send: async () => {
        throw new Error('offline');
      },
    });
    q.enqueue('a', 'A');
    expect(await q.flushAll(2, 1)).toBe(false);
  });
});
