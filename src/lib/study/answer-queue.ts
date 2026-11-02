// Queue of answers waiting to reach the server. Survives a refresh / offline period via localStorage,
// keeps only the latest answer per question and retries on network errors.

export interface QueuedAnswer {
  questionId: string;
  chosenKey: string | null;
}

export type SendOutcome =
  | { kind: 'ok' }
  /** the server understood the request but refuses it (e.g. session finished): drop the item */
  | { kind: 'rejected'; message: string };

export interface QueueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface QueueOptions {
  storageKey: string;
  /** Throws on network failure (item stays queued); resolves with an outcome otherwise. */
  send: (item: QueuedAnswer) => Promise<SendOutcome>;
  storage?: QueueStorage | null;
  onRejected?: (item: QueuedAnswer, message: string) => void;
  onChange?: (pending: number) => void;
}

export class AnswerQueue {
  private items: QueuedAnswer[] = [];
  private flushing: Promise<boolean> | null = null;
  private readonly opts: QueueOptions;

  constructor(opts: QueueOptions) {
    this.opts = opts;
    this.items = this.load();
  }

  private load(): QueuedAnswer[] {
    try {
      const raw = this.opts.storage?.getItem(this.opts.storageKey);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (x): x is QueuedAnswer =>
          typeof x === 'object' && x !== null && typeof (x as QueuedAnswer).questionId === 'string',
      );
    } catch {
      return [];
    }
  }

  private persist() {
    try {
      if (this.items.length === 0) this.opts.storage?.removeItem(this.opts.storageKey);
      else this.opts.storage?.setItem(this.opts.storageKey, JSON.stringify(this.items));
    } catch {
      // storage can be full / blocked: the in-memory queue still works
    }
    this.opts.onChange?.(this.items.length);
  }

  get pending(): number {
    return this.items.length;
  }

  /** Answers restored from a previous page load (to show them as already chosen). */
  snapshot(): QueuedAnswer[] {
    return this.items.map((i) => ({ ...i }));
  }

  enqueue(questionId: string, chosenKey: string | null) {
    this.items = this.items.filter((i) => i.questionId !== questionId);
    this.items.push({ questionId, chosenKey });
    this.persist();
  }

  /** Sends everything in order. Resolves true when the queue is empty, false when a network error stopped it. */
  flush(): Promise<boolean> {
    if (this.flushing) return this.flushing;
    this.flushing = (async () => {
      try {
        while (this.items.length > 0) {
          const item = this.items[0];
          let outcome: SendOutcome;
          try {
            outcome = await this.opts.send(item);
          } catch {
            return false;
          }
          // the user may have changed the answer while it was in flight: only drop what was sent
          if (this.items[0] === item) this.items.shift();
          else this.items = this.items.filter((i) => i !== item);
          this.persist();
          if (outcome.kind === 'rejected') this.opts.onRejected?.(item, outcome.message);
        }
        return true;
      } finally {
        this.flushing = null;
      }
    })();
    return this.flushing;
  }

  /** Keeps trying (with a short pause) until the queue is empty or `attempts` run out. */
  async flushAll(attempts = 4, pauseMs = 800): Promise<boolean> {
    for (let i = 0; i < attempts; i++) {
      if (await this.flush()) return true;
      await new Promise((r) => setTimeout(r, pauseMs));
    }
    return this.items.length === 0;
  }
}
