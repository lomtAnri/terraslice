import { z } from "zod";
import type { LngLat, XY } from "../geo/types";
import { USES } from "../plan/model";
import type { ScenarioSummary } from "./summary";
import { COMPARE_ROWS } from "./summary";

/**
 * What a shared link shows: a frozen, self-contained copy of the scenarios the owner picked —
 * names, volumes in longitude and latitude, and (if chosen) the figures and rule results. It holds
 * no project id, no account details, no imported files and nothing else of the project.
 */

export const MAX_SHARE_SCENARIOS = 6;
export const MAX_SHARE_VOLUMES = 1000;
export const MAX_LINKS_PER_PROJECT = 20;
export const SHARE_EXPIRY_DAYS = [1, 7, 30, 90] as const;

const lng = z.number().min(-180).max(180);
const lat = z.number().min(-85).max(85);
const ll = z.tuple([lng, lat]);
const ring = z.array(ll).min(3).max(500);
const text = (n: number) => z.string().max(n);

export const shareSnapshotSchema = z.object({
  v: z.literal(1),
  title: text(120).min(1),
  place: text(200).nullable(),
  createdAt: text(40),
  center: ll,
  parcel: ring.nullable(),
  zones: z.array(z.object({ ring, kind: z.enum(["nobuild", "protected", "height"]), label: text(80) })).max(100),
  showMetrics: z.boolean(),
  showRules: z.boolean(),
  scenarios: z.array(z.object({
    name: text(60).min(1),
    note: text(500),
    volumes: z.array(z.object({ name: text(80), use: z.enum(USES), base: z.number().min(0).max(2000), top: z.number().min(0).max(3000), floors: z.number().int().min(1).max(300), ring })).max(MAX_SHARE_VOLUMES),
    /** figures by row id (see COMPARE_ROWS), when the owner chose to show them */
    metrics: z.record(text(20), z.number().nullable()).nullable(),
    rules: z.array(z.object({ label: text(80), status: z.enum(["ok", "fail", "warn", "na"]), value: text(80), limit: text(80) })).max(100).nullable(),
  })).min(1).max(MAX_SHARE_SCENARIOS),
});
export type ShareSnapshot = z.infer<typeof shareSnapshotSchema>;

/** What the owner chose to show (the parcel and zones are passed already left out when not chosen). */
export interface ShareOptions { title: string; scenarios: string[]; metrics: boolean; rules: boolean }

const r6 = (v: number) => Math.round(v * 1e7) / 1e7;
const llOf = (toLL: (p: XY) => LngLat) => (p: XY): [number, number] => { const q = toLL(p); return [r6(q[0]), r6(q[1])]; };

/** The snapshot for a link, from the summaries the studio already has. */
export function buildSnapshot(o: ShareOptions & {
  place: string | null;
  summaries: ScenarioSummary[];
  toLL: (p: XY) => LngLat;
  parcel: XY[] | null;
  zones: { ring: XY[]; kind: "nobuild" | "protected" | "height"; label: string }[];
  now?: Date;
}): ShareSnapshot {
  const L = llOf(o.toLL);
  const picked = o.summaries.filter((s) => o.scenarios.includes(s.id)).slice(0, MAX_SHARE_SCENARIOS);
  const all = picked.flatMap((s) => s.metrics.volumes.flatMap((v) => v.ring));
  const pts = [...all, ...(o.parcel ?? [])];
  const c: XY = pts.length ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : [0, 0];
  const thin = (r: XY[]) => (r.length > 500 ? r.filter((_, i) => i % Math.ceil(r.length / 500) === 0) : r);
  return {
    v: 1,
    title: o.title.trim().slice(0, 120) || "Massing study",
    place: o.place?.slice(0, 200) ?? null,
    createdAt: (o.now ?? new Date()).toISOString(),
    center: L(c),
    parcel: o.parcel && o.parcel.length >= 3 ? thin(o.parcel).map(L) : null,
    zones: o.zones ? (o.zones.filter((z) => z.ring.length >= 3).slice(0, 100).map((z) => ({ ring: thin(z.ring).map(L), kind: z.kind, label: z.label.slice(0, 80) }))) : [],
    showMetrics: o.metrics,
    showRules: o.rules,
    scenarios: picked.map((s) => ({
      name: s.name.slice(0, 60),
      note: s.note.slice(0, 500),
      volumes: s.metrics.volumes.filter((v) => v.ring.length >= 3).slice(0, MAX_SHARE_VOLUMES).map((v) => ({
        name: v.name.slice(0, 80), use: v.use, base: Math.round(v.base * 100) / 100, top: Math.round(v.top * 100) / 100, floors: v.floors, ring: thin(v.ring).map(L),
      })),
      metrics: o.metrics ? Object.fromEntries(COMPARE_ROWS.map((r) => { const v = r.get(s.metrics); return [r.id, v === null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000]; })) : null,
      rules: o.rules ? s.compliance.results.slice(0, 100).map((r) => ({ label: r.label.slice(0, 80), status: r.status, value: r.value.slice(0, 80), limit: r.limit.slice(0, 80) })) : null,
    })),
  };
}
