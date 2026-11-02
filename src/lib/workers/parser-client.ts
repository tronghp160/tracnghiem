'use client';

import * as Comlink from 'comlink';
import type {
  ParserWorkerApi,
  ProgressInfo,
  WorkerOptions,
  WorkerResponse,
} from './parser-api';

const TIMEOUT_MS = 60_000;

/** Browser-side wrapper around the parser Web Worker (lazy start, 60 s timeout, restart on failure). */
export class ParserClient {
  private worker: Worker | null = null;
  private api: Comlink.Remote<ParserWorkerApi> | null = null;

  private ensure(): Comlink.Remote<ParserWorkerApi> {
    if (!this.api) {
      this.worker = new Worker(new URL('./parser.worker.ts', import.meta.url), { type: 'module' });
      this.api = Comlink.wrap<ParserWorkerApi>(this.worker);
    }
    return this.api;
  }

  private async guard(call: (api: Comlink.Remote<ParserWorkerApi>) => Promise<WorkerResponse>): Promise<WorkerResponse> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<WorkerResponse>((resolve) => {
        timer = setTimeout(() => {
          this.dispose(); // a stuck worker cannot be reused
          resolve({
            ok: false,
            code: 'TIMEOUT',
            message:
              'Đọc file quá lâu (hơn 60 giây). File có thể quá lớn hoặc bị hỏng — hãy thử lại hoặc chia nhỏ file.',
          });
        }, TIMEOUT_MS);
      });
      return await Promise.race([call(this.ensure()), timeout]);
    } catch (err) {
      this.dispose();
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, code: 'WORKER', message: `Không chạy được bộ đọc file: ${message}` };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async parseFiles(
    files: File[],
    options: WorkerOptions,
    onProgress: (p: ProgressInfo) => void,
  ): Promise<WorkerResponse> {
    const inputs = await Promise.all(
      files.map(async (f) => ({ name: f.name, size: f.size, buffer: await f.arrayBuffer() })),
    );
    return this.guard((api) =>
      api.parseFiles(
        Comlink.transfer(inputs, inputs.map((i) => i.buffer)),
        options,
        Comlink.proxy(onProgress),
      ),
    );
  }

  parseText(text: string, fileName: string, options: WorkerOptions): Promise<WorkerResponse> {
    return this.guard((api) => api.parseText(text, fileName, options));
  }

  reparse(options: WorkerOptions, onProgress: (p: ProgressInfo) => void): Promise<WorkerResponse> {
    return this.guard((api) => api.reparse(options, Comlink.proxy(onProgress)));
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.api = null;
  }
}
