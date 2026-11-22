import { z } from "zod";

/**
 * The site model the studio sends to the server to be written as a Rhino .3dm file (rhino3dm's
 * WebAssembly cannot run under the page's Content Security Policy). It is a small JSON header
 * describing layers of geometry plus one binary section of float32/uint32 arrays, so a large
 * terrain and thousands of buildings fit well inside a serverless request.
 *
 * Layout: "TLR1" | u32 header length | header JSON (UTF-8, padded to 4 bytes) | arrays.
 */

export const PAYLOAD_MAGIC = 0x3152_4c54; // "TLR1" little-endian

export type ArrayRef = { t: "f32" | "u32"; o: number; n: number };

const ref = z.object({ t: z.enum(["f32", "u32"]), o: z.number().int().min(0), n: z.number().int().min(0) });
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const layer = z.string().min(1).max(80);
const names = z.array(z.string().max(120)).max(200_000);

const group = z.discriminatedUnion("kind", [
  /** a regular terrain grid: z per node, row by row from the south-west corner */
  z.object({ kind: z.literal("grid"), layer, color, name: z.string().max(120), nx: z.number().int().min(2).max(2000), ny: z.number().int().min(2).max(2000), x0: z.number(), y0: z.number(), dx: z.number().positive(), dy: z.number().positive(), z: ref }),
  /** triangle meshes: counts = [vertices, triangles] per object */
  z.object({ kind: z.literal("mesh"), layer, color, names, counts: ref, pos: ref, idx: ref }),
  /** prisms: rings = [ring count, points per ring…] per object; z = [bottom, top] per object */
  z.object({ kind: z.literal("extrusions"), layer, color, names, rings: ref, xy: ref, z: ref }),
  /** 3D polylines: counts = points per curve, closed = 0/1 per curve */
  z.object({ kind: z.literal("curves"), layer, color, names, counts: ref, xyz: ref, closed: ref }),
  /** one block definition (a mesh at the origin) and its placements: x, y, z, scale per instance */
  z.object({ kind: z.literal("blocks"), layer, color, block: z.string().min(1).max(60), description: z.string().max(300), pos: ref, idx: ref, inst: ref }),
]);

export const payloadHeaderSchema = z.object({
  v: z.literal(1),
  title: z.string().max(120),
  /** document strings (key → value) saved in the file */
  strings: z.record(z.string().max(60), z.string().max(1000)).refine((r) => Object.keys(r).length <= 40),
  earth: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), name: z.string().max(120), description: z.string().max(500) }),
  groups: z.array(group).max(40),
});

export type PayloadHeader = z.infer<typeof payloadHeaderSchema>;
export type PayloadGroup = PayloadHeader["groups"][number];

/** Collects arrays for a payload and hands out references to them. */
export class PayloadArrays {
  private parts: (Float32Array | Uint32Array)[] = [];
  private bytes = 0;
  add(t: "f32" | "u32", values: ArrayLike<number>): ArrayRef {
    const a = t === "f32" ? Float32Array.from(values) : Uint32Array.from(values);
    const r = { t, o: this.bytes, n: a.length };
    this.parts.push(a);
    this.bytes += a.byteLength;
    return r;
  }
  get byteLength() { return this.bytes; }
  encode(header: PayloadHeader): Uint8Array {
    const json = new TextEncoder().encode(JSON.stringify(header));
    const jlen = (json.length + 3) & ~3;
    const out = new Uint8Array(8 + jlen + this.bytes);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, PAYLOAD_MAGIC, true);
    dv.setUint32(4, jlen, true);
    out.set(json, 8);
    out.fill(0x20, 8 + json.length, 8 + jlen);
    let o = 8 + jlen;
    for (const p of this.parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o); o += p.byteLength; }
    return out;
  }
}

export class PayloadError extends Error {}

export interface DecodedPayload {
  header: PayloadHeader;
  f32: (r: ArrayRef) => Float32Array;
  u32: (r: ArrayRef) => Uint32Array;
}

/** Parse and validate a payload. Every array reference is checked against the data section. */
export function decodePayload(bytes: Uint8Array): DecodedPayload {
  if (bytes.length < 8) throw new PayloadError("The model data is empty.");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== PAYLOAD_MAGIC) throw new PayloadError("The model data is not in the expected format.");
  const jlen = dv.getUint32(4, true);
  if (jlen % 4 || 8 + jlen > bytes.length || jlen > 8_000_000) throw new PayloadError("The model data is damaged.");
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + jlen))); } catch { throw new PayloadError("The model data is damaged."); }
  const parsed = payloadHeaderSchema.safeParse(raw);
  if (!parsed.success) throw new PayloadError("The model data is not valid.");
  const dataStart = bytes.byteOffset + 8 + jlen;
  const dataLen = bytes.length - 8 - jlen;
  // copy once into an aligned buffer so typed views are always possible
  const data = new Uint8Array(dataLen);
  data.set(new Uint8Array(bytes.buffer, dataStart, dataLen));
  const check = (r: ArrayRef, t: "f32" | "u32") => {
    if (r.t !== t || r.o % 4 || r.o + r.n * 4 > dataLen) throw new PayloadError("The model data is damaged.");
  };
  return {
    header: parsed.data,
    f32: (r) => { check(r, "f32"); return new Float32Array(data.buffer, r.o, r.n); },
    u32: (r) => { check(r, "u32"); return new Uint32Array(data.buffer, r.o, r.n); },
  };
}
