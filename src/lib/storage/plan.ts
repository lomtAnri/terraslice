/** Upload sizing shared by the browser and the server (pure). */

/** Parts of a multipart upload (R2 needs at least 5 MiB for every part but the last). */
export const PART_SIZE = 8 * 1024 * 1024;
/** Files up to this size go up in one PUT; larger ones in parts that can be retried and resumed. */
export const SINGLE_PUT_MAX = 16 * 1024 * 1024;
/** Most parts of one upload in flight at once. */
export const PART_CONCURRENCY = 3;

export interface PartPlan { partSize: number; parts: number }

export const MIN_PART_SIZE = 5 * 1024 * 1024;

export function partPlan(stored: number, opts: { singlePutMax?: number; partSize?: number } = {}): PartPlan {
  const single = opts.singlePutMax ?? SINGLE_PUT_MAX, part = Math.max(MIN_PART_SIZE, opts.partSize ?? PART_SIZE);
  if (stored <= single) return { partSize: stored, parts: 1 };
  return { partSize: part, parts: Math.ceil(stored / part) };
}

/** Byte range [start, end) of part n (1-based). */
export function partRange(stored: number, plan: PartPlan, n: number): [number, number] {
  const start = (n - 1) * plan.partSize;
  return [start, Math.min(stored, start + plan.partSize)];
}

export const SHA256_HEX = /^[0-9a-f]{64}$/;
