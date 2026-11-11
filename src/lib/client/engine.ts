"use client";

import type { EngineEnvelope, EngineReply, EngineRequest, EngineResponse } from "../engine-protocol";

type Resp<T extends EngineRequest["type"]> = Extract<EngineResponse, { type: T }>;

/** Promise-based client for the geo engine worker (one worker per studio). */
export class Engine {
  private worker: Worker;
  private seq = 0;
  private pending = new Map<number, { resolve: (r: EngineResponse) => void; reject: (e: Error) => void; progress?: (f: number) => void }>();

  constructor() {
    this.worker = new Worker(new URL("../../workers/engine.worker.ts", import.meta.url), { type: "module", name: "terraslice-engine" });
    this.worker.onmessage = (ev: MessageEvent<EngineReply>) => {
      const p = this.pending.get(ev.data.id);
      if (!p) return;
      if ("progress" in ev.data) { p.progress?.(ev.data.progress); return; }
      this.pending.delete(ev.data.id);
      if (ev.data.ok) p.resolve(ev.data.res);
      else p.reject(new Error(ev.data.error));
    };
    this.worker.onerror = (ev) => {
      for (const p of this.pending.values()) p.reject(new Error(ev.message || "The processing engine stopped unexpectedly."));
      this.pending.clear();
    };
  }

  /** Send a request; `progress` hears how far a long one has got (0–1). */
  call<T extends EngineRequest["type"]>(req: Extract<EngineRequest, { type: T }>, progress?: (f: number) => void): Promise<Resp<T>> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (r: EngineResponse) => void, reject, progress });
      this.worker.postMessage({ id, req } satisfies EngineEnvelope);
    });
  }

  dispose() {
    this.worker.terminate();
    for (const p of this.pending.values()) p.reject(new Error("cancelled"));
    this.pending.clear();
  }
}

export function downloadBlob(name: string, data: BlobPart, mime: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
