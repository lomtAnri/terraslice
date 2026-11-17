import { z } from "zod";
import { clientIp, HttpError, readJson, route } from "@/lib/server/http";
import { throttle } from "@/lib/server/throttle";
import { build3dm } from "@/lib/massing/rhino";
import { USES } from "@/lib/plan/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Rhino .3dm files are written with McNeel's rhino3dm (MIT). Its WebAssembly build creates functions
 * with eval, which the site's Content Security Policy rightly forbids in the browser, so the file is
 * made here from the volumes the studio sends. Nothing is stored; the bytes go straight back.
 */

const pt = z.tuple([z.number().min(-1e6).max(1e6), z.number().min(-1e6).max(1e6)]);
const ring = z.array(pt).min(3).max(2000);
const bodySchema = z.object({
  title: z.string().max(120),
  roofPitch: z.number().min(5).max(60),
  notes: z.string().max(500),
  parcel: ring.nullable(),
  zones: z.array(z.object({ ring, label: z.string().max(80) })).max(100),
  volumes: z.array(z.object({
    name: z.string().max(80), use: z.enum(USES), ring, z0: z.number().min(-1000).max(5000), height: z.number().min(0.1).max(2000),
    roof: z.enum(["hip", "flat"]), floors: z.number().int().min(1).max(300),
  })).min(1).max(2000),
});

let rhino: Promise<unknown> | null = null;
async function module3dm(): Promise<unknown> {
  rhino ??= import("rhino3dm").then((m) => m.default()).catch((e) => { rhino = null; throw e; });
  return rhino;
}

export const POST = route(async (req) => {
  throttle("rhino", clientIp(req));
  const body = await readJson(req, bodySchema, 6_000_000);
  let bytes: Uint8Array;
  try {
    bytes = build3dm(await module3dm(), body);
  } catch {
    throw new HttpError(500, "The Rhino file could not be written.");
  }
  const name = (body.title.normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "massing") + ".3dm";
  return new Response(bytes as BodyInit, { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
});
