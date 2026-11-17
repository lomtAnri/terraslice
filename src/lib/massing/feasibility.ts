import type { ParcelRules } from "../geo/parcel";
import { RULE_PRESETS, type RulePresetKey } from "../geo/parcel";
import type { XY } from "../geo/types";
import { parkingRow, ringArea, type PlanElement, type Use } from "../plan/model";
import { cleanRing, difference, hipRoofVolume, intersection, multiArea, ringDistance, union, type MultiPoly, type Ring } from "./geometry";
import { USE_LABEL, type Assumptions, type MassingRules, type Targets, type UnitType } from "./model";

/**
 * Feasibility of a massing scenario: every number comes from the drawn footprints, the floors and
 * heights the user set and the assumptions they can change. Formulas (all areas in m²):
 *
 *   footprint A        shoelace area of the volume's outline
 *   floors n           the floors set on the volume, else ⌊height ÷ floor-to-floor + 0.01⌋ (at least 1)
 *   gross floor area   A × n per volume; stepped buildings are several stacked volumes, each counted
 *                      with its own footprint and floors (so every floor is counted with its own area)
 *   net area           gross floor area × efficiency of the use (mixed use: lower floors at the
 *                      mixed-use efficiency, upper floors at the residential one)
 *   volume             A × height, plus the hipped roof (inset areas integrated up to the ridge)
 *   built footprint    union of all outlines (upper volumes projected down), inside the parcel
 *   coverage           built footprint ÷ parcel area
 *   floor area ratio   gross floor area (parking optional) ÷ parcel area
 *   open space         parcel area − built footprint
 *   dwellings          per residential floor: ⌊net area ÷ average unit size of the mix⌋, split by the
 *                      mix with the largest remainder, never more unit area than the floor's net area
 *   parking required   dwellings × spaces per dwelling + non-residential, non-parking GFA ÷ 100 × spaces per 100 m²
 *   parking provided   bays of the parking rows drawn on the plan + parking-volume GFA ÷ area per space
 *   average height     footprint-weighted mean of the volume tops (base + height)
 *
 * They are early-stage estimates for comparing options, not survey or legal quantities.
 */

export interface Volume {
  id: string;
  name: string;
  use: Use;
  ring: Ring;
  /** footprint and perimeter */
  area: number;
  perimeter: number;
  /** metres above the ground where the volume starts, its wall height and its top (base + height) */
  base: number;
  height: number;
  top: number;
  ftf: number;
  floors: number;
  /** storeys counted from the ground: the volume's lowest floor and the floor above its highest */
  firstLevel: number;
  topLevel: number;
  roof: "hip" | "flat";
  roofRise: number;
  gfa: number;
  resGfa: number;
  nonResGfa: number;
  net: number;
  resNet: number;
  volume: number;
  locked: boolean;
  /** the building it belongs to (volumes that overlap in plan or share a group) */
  building: number;
  /** floors and height were not both set: the floors were worked out from the height */
  floorsFromHeight: boolean;
}

export interface FloorRow {
  volume: string;
  building: string;
  level: number;
  elevation: number;
  use: "residential" | "non-residential" | "parking";
  gross: number;
  net: number;
  units: number[];
}

export interface Metrics {
  volumes: Volume[];
  buildings: number;
  footprint: number;
  footprintInParcel: number;
  gfa: number;
  farGfa: number;
  net: number;
  volume: number;
  resGfa: number;
  nonResGfa: number;
  parkingGfa: number;
  far: number | null;
  coverage: number | null;
  openSpace: number | null;
  green: number | null;
  units: number;
  unitsByType: number[];
  unitArea: number;
  density: number | null;
  parkingRequired: number;
  parkingProvided: number;
  parkingSurface: number;
  parkingStructured: number;
  avgHeight: number;
  maxHeight: number;
  maxLevels: number;
  floors: FloorRow[];
  /** pairs of volumes that overlap in plan and in height: their floor area is counted twice */
  overlaps: [string, string][];
  parcelArea: number | null;
}

export interface SiteInput {
  /** the parcel in plan metres, with the buildable area left by setbacks (null when not known) */
  parcel: { ring: Ring; area: number; buildable: MultiPoly | null } | null;
  /** plan elements on visible layers: buildings, zones, parking rows, ground finishes */
  elements: PlanElement[];
  assumptions: Assumptions;
  mix: UnitType[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Floors of a volume: the ones set on it, else as many as fit in its height. */
export function volumeFloors(e: Pick<PlanElement, "floors" | "height">, ftf: number): { floors: number; fromHeight: boolean } {
  if (e.floors && e.floors > 0) return { floors: e.floors, fromHeight: false };
  return { floors: Math.max(1, Math.floor((e.height ?? ftf) / ftf + 0.01)), fromHeight: true };
}

export const volumeUse = (e: PlanElement): Use => e.use ?? "residential";
export const ftfOf = (e: PlanElement, a: Assumptions) => e.ftf ?? a.ftf[volumeUse(e)];
export const isVolume = (e: PlanElement) => e.role === "building" && (e.kind === "polygon" || e.kind === "rect") && e.pts.length >= 3;

export function volumesOf(elements: PlanElement[], a: Assumptions): Volume[] {
  const els = elements.filter(isVolume);
  const vols: Volume[] = els.map((e, i) => {
    const ring = cleanRing(e.pts);
    const use = volumeUse(e);
    const ftf = ftfOf(e, a);
    const { floors, fromHeight } = volumeFloors(e, ftf);
    const height = e.height ?? floors * ftf;
    const base = e.base ?? 0;
    const area = ring.length >= 3 ? ringArea(ring) : 0;
    const gfa = area * floors;
    const ground = use === "mixed" ? Math.min(floors, e.groundFloors ?? 1) : 0;
    const resGfa = use === "residential" ? gfa : use === "mixed" ? area * (floors - ground) : 0;
    const nonResGfa = gfa - resGfa;
    const resNet = use === "residential" ? gfa * a.efficiency.residential : use === "mixed" ? resGfa * a.efficiency.residential : 0;
    const net = use === "mixed" ? resNet + nonResGfa * a.efficiency.mixed : gfa * a.efficiency[use];
    const roof = e.roof === "flat" ? "flat" : "hip";
    const hr = roof === "hip" && area > 0 ? hipRoofVolume(ring, a.roofPitch) : { volume: 0, rise: 0 };
    let perimeter = 0;
    for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; perimeter += Math.hypot(q[0] - p[0], q[1] - p[1]); }
    const firstLevel = Math.round(base / ftf);
    return {
      id: e.id, name: e.text?.trim() || `Building ${i + 1}`, use, ring, area, perimeter, base, height, top: base + height, ftf, floors,
      firstLevel, topLevel: firstLevel + floors, roof, roofRise: hr.rise, gfa, resGfa, nonResGfa, net, resNet,
      volume: area * height + hr.volume, locked: !!e.locked, building: i, floorsFromHeight: fromHeight,
    };
  });
  // volumes that overlap in plan (a tower on its podium) or share a group are one building
  const parent = vols.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (i: number, j: number) => { parent[find(i)] = find(j); };
  for (let i = 0; i < vols.length; i++) for (let j = i + 1; j < vols.length; j++) {
    if (els[i].group && els[i].group === els[j].group) { join(i, j); continue; }
    if (!boxesTouch(vols[i].ring, vols[j].ring)) continue;
    if (multiArea(intersection([[vols[i].ring]], [[vols[j].ring]])) > 0.5) join(i, j);
  }
  const ids = new Map<number, number>();
  for (let i = 0; i < vols.length; i++) { const r = find(i); if (!ids.has(r)) ids.set(r, ids.size); vols[i].building = ids.get(r)!; }
  return vols;
}

function box(r: Ring) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; }
function boxesTouch(a: Ring, b: Ring, pad = 0) { const p = box(a), q = box(b); return p[0] - pad <= q[2] && q[0] - pad <= p[2] && p[1] - pad <= q[3] && q[1] - pad <= p[3]; }

/** Split a number of dwellings by the mix (largest remainder), then make sure their area fits. */
export function splitUnits(net: number, mix: UnitType[]): number[] {
  const total = mix.reduce((s, u) => s + u.share, 0);
  if (net <= 0 || total <= 0) return mix.map(() => 0);
  const w = mix.map((u) => u.share / total);
  const avg = mix.reduce((s, u, i) => s + u.area * w[i], 0);
  let n = Math.floor(net / avg + 1e-9);
  for (;;) {
    const exact = w.map((x) => x * n);
    const out = exact.map(Math.floor);
    let left = n - out.reduce((s, v) => s + v, 0);
    const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((p, q) => q[0] - p[0] || mix[p[1]].area - mix[q[1]].area);
    for (const [, i] of order) { if (left <= 0) break; out[i]++; left--; }
    if (n <= 0 || out.reduce((s, c, i) => s + c * mix[i].area, 0) <= net + 1e-6) return out;
    n--;
  }
}

export function computeMetrics(input: SiteInput): Metrics {
  const a = input.assumptions;
  const vols = volumesOf(input.elements, a);
  const P = input.parcel;
  const fpUnion = union(vols.map((v) => v.ring));
  const footprint = multiArea(fpUnion);
  const parcelMP: MultiPoly | null = P ? [[cleanRing(P.ring)]] : null;
  const fpIn = parcelMP ? multiArea(intersection(fpUnion, parcelMP)) : footprint;
  const gfa = vols.reduce((s, v) => s + v.gfa, 0);
  const parkingGfa = vols.filter((v) => v.use === "parking").reduce((s, v) => s + v.gfa, 0);
  const farGfa = a.parkingInFar ? gfa : gfa - parkingGfa;
  const resGfa = vols.reduce((s, v) => s + v.resGfa, 0);
  const nonResGfa = gfa - resGfa;

  // floor by floor, with the dwellings of each residential floor
  const floors: FloorRow[] = [];
  const byType = input.mix.map(() => 0);
  for (const v of vols) {
    const ground = v.use === "mixed" ? Math.min(v.floors, v.floors - Math.round(v.resGfa / Math.max(v.area, 1e-9))) : 0;
    for (let k = 0; k < v.floors; k++) {
      const res = v.use === "residential" || (v.use === "mixed" && k >= ground);
      const park = v.use === "parking";
      const net = res ? v.area * a.efficiency.residential : v.area * a.efficiency[v.use];
      const units = res ? splitUnits(net, input.mix) : input.mix.map(() => 0);
      units.forEach((c, i) => { byType[i] += c; });
      floors.push({ volume: v.name, building: `B${v.building + 1}`, level: v.firstLevel + k, elevation: r2(v.base + k * v.ftf), use: park ? "parking" : res ? "residential" : "non-residential", gross: v.area, net, units });
    }
  }
  const units = byType.reduce((s, c) => s + c, 0);
  const unitArea = byType.reduce((s, c, i) => s + c * input.mix[i].area, 0);

  // parking: rows drawn on the plan and parking volumes
  const parkingSurface = input.elements.filter((e) => e.kind === "parking" && e.pts.length >= 2).reduce((s, e) => s + parkingRow(e).count, 0);
  const parkingStructured = Math.floor(parkingGfa / a.areaPerSpace + 1e-9);
  const nonResForParking = Math.max(0, nonResGfa - parkingGfa);
  const parkingRequired = Math.ceil(units * a.parkingPerUnit + (nonResForParking / 100) * a.parkingPer100 - 1e-9);

  // green: ground finishes drawn as grass or meadow, inside the parcel and not under buildings
  const greens = input.elements.filter((e) => (e.kind === "polygon" || e.kind === "rect") && (e.material === "grass" || e.material === "meadow") && e.role !== "building" && e.pts.length >= 3).map((e) => cleanRing(e.pts));
  let green: number | null = null;
  if (greens.length) {
    const g = difference(union(greens), fpUnion);
    green = multiArea(parcelMP ? intersection(g, parcelMP) : g);
  }

  const totalFp = vols.reduce((s, v) => s + v.area, 0);
  const overlaps: [string, string][] = [];
  for (let i = 0; i < vols.length; i++) for (let j = i + 1; j < vols.length; j++) {
    const p = vols[i], q = vols[j];
    if (p.base >= q.top - 1e-6 || q.base >= p.top - 1e-6 || !boxesTouch(p.ring, q.ring)) continue;
    if (multiArea(intersection([[p.ring]], [[q.ring]])) > 0.5) overlaps.push([p.id, q.id]);
  }
  const PA = P?.area ?? null;
  return {
    volumes: vols,
    buildings: new Set(vols.map((v) => v.building)).size,
    footprint, footprintInParcel: fpIn, gfa, farGfa,
    net: vols.reduce((s, v) => s + v.net, 0),
    volume: vols.reduce((s, v) => s + v.volume, 0),
    resGfa, nonResGfa, parkingGfa,
    far: PA ? farGfa / PA : null,
    coverage: PA ? fpIn / PA : null,
    openSpace: PA ? Math.max(0, PA - fpIn) : null,
    green,
    units, unitsByType: byType, unitArea,
    density: PA ? units / (PA / 10_000) : null,
    parkingRequired, parkingProvided: parkingSurface + parkingStructured, parkingSurface, parkingStructured,
    avgHeight: totalFp ? vols.reduce((s, v) => s + v.area * v.top, 0) / totalFp : 0,
    maxHeight: vols.reduce((m, v) => Math.max(m, v.top), 0),
    maxLevels: vols.reduce((m, v) => Math.max(m, v.topLevel), 0),
    floors, overlaps, parcelArea: PA,
  };
}

// --- rules ---------------------------------------------------------------------------------------

export type RuleStatus = "ok" | "fail" | "warn" | "na";
export interface RuleResult {
  id: string;
  label: string;
  status: RuleStatus;
  value: string;
  limit: string;
  detail?: string;
  /** the volumes that break the rule */
  volumes?: string[];
}
export interface Compliance {
  results: RuleResult[];
  /** rule labels each failing volume breaks */
  flags: Record<string, string[]>;
  fails: number;
  warns: number;
}

const pct = (v: number) => `${(Math.round(v * 1000) / 10).toLocaleString("en-US")} %`;
const num = (v: number, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("en-US");
const m2 = (v: number) => `${Math.round(v).toLocaleString("en-US")} m²`;

export interface RulesInput {
  metrics: Metrics;
  parcel: SiteInput["parcel"];
  parcelRules: ParcelRules;
  preset: RulePresetKey;
  rules: MassingRules;
  /** zones drawn on the plan (role "zone") */
  zones: PlanElement[];
}

/** Check a scenario against the parcel rules, the site rules and the zones drawn by the user. */
export function checkRules(input: RulesInput): Compliance {
  const { metrics: M, parcel: P, parcelRules: R, rules } = input;
  const names = RULE_PRESETS[input.preset].names;
  const fmt = RULE_PRESETS[input.preset].formats;
  const show = (v: number, f: "pct" | "ratio") => (f === "pct" ? pct(v) : num(v, 3));
  const out: RuleResult[] = [];
  const flags: Record<string, string[]> = {};
  const flag = (ids: string[], label: string) => { for (const i of ids) (flags[i] ??= []).push(label); };
  const add = (r: RuleResult) => { out.push(r); if (r.status === "fail" && r.volumes) flag(r.volumes, r.label); };
  const vols = M.volumes;
  const noParcel = { status: "na" as const, value: "—", limit: "", detail: "Draw or pick the parcel in the Parcel tab." };

  if (R.maxHeight !== null) {
    const bad = vols.filter((v) => v.top > R.maxHeight! + 1e-6);
    add({ id: "height", label: "Height limit", status: bad.length ? "fail" : "ok", value: `${num(M.maxHeight, 1)} m`, limit: `${num(R.maxHeight, 1)} m`, detail: bad.length ? `${bad.length} volume${bad.length > 1 ? "s" : ""} above the limit (measured to the eaves or flat roof)` : undefined, volumes: bad.map((v) => v.id) });
  }
  if (R.maxFloors !== null) {
    const bad = vols.filter((v) => v.topLevel > R.maxFloors!);
    add({ id: "floors", label: "Storeys", status: bad.length ? "fail" : "ok", value: String(M.maxLevels), limit: String(R.maxFloors), volumes: bad.map((v) => v.id) });
  }
  if (R.far !== null) {
    if (!P) add({ id: "far", label: names.far, ...noParcel });
    else add({ id: "far", label: names.far, status: M.far! > R.far + 1e-9 ? "fail" : "ok", value: show(M.far!, fmt.far), limit: show(R.far, fmt.far), detail: `${m2(M.farGfa)} of ${m2(R.far * P.area)} allowed`, volumes: M.far! > R.far + 1e-9 ? vols.map((v) => v.id) : [] });
  }
  if (R.coverage !== null) {
    if (!P) add({ id: "coverage", label: names.coverage, ...noParcel });
    else add({ id: "coverage", label: names.coverage, status: M.coverage! > R.coverage + 1e-9 ? "fail" : "ok", value: show(M.coverage!, fmt.coverage), limit: show(R.coverage, fmt.coverage), detail: `${m2(M.footprintInParcel)} of ${m2(R.coverage * P.area)} allowed` });
  }
  if (R.green !== null && P) {
    const need = R.green * P.area;
    if (M.green !== null) add({ id: "green", label: names.green, status: M.green + 1e-6 < need ? "fail" : "ok", value: m2(M.green), limit: m2(need), detail: "Grass and meadow drawn on the plan, not under buildings" });
    else add({ id: "green", label: names.green, status: (M.openSpace ?? 0) + 1e-6 < need ? "fail" : "warn", value: `≤ ${m2(M.openSpace ?? 0)}`, limit: m2(need), detail: "No green drawn yet: open space is the most it can be. Draw grass or meadow on the plan to check it." });
  }
  if (P) {
    const outside = vols.filter((v) => multiArea(difference([[v.ring]], [[cleanRing(P.ring)]])) > 0.05);
    add({ id: "parcel", label: "Inside the parcel", status: outside.length ? "fail" : "ok", value: outside.length ? `${outside.length} outside` : "All inside", limit: "", volumes: outside.map((v) => v.id) });
    if (P.buildable) {
      const over = vols.map((v) => ({ v, a: multiArea(difference([[v.ring]], P.buildable!)) })).filter((x) => x.a > 0.05);
      add({ id: "setbacks", label: "Setbacks", status: over.length ? "fail" : "ok", value: over.length ? `${m2(over.reduce((s, x) => s + x.a, 0))} in setbacks` : "Clear", limit: "Buildable area", volumes: over.map((x) => x.v.id) });
    }
  } else if (vols.length) add({ id: "parcel", label: "Inside the parcel", ...noParcel });

  // separation between buildings (volumes that overlap are one building)
  if (rules.minSeparation !== null && M.buildings > 1) {
    const bad = new Set<string>();
    let min = Infinity;
    for (let i = 0; i < vols.length; i++) for (let j = i + 1; j < vols.length; j++) {
      if (vols[i].building === vols[j].building) continue;
      const d = ringDistance(vols[i].ring, vols[j].ring);
      min = Math.min(min, d);
      if (d + 1e-6 < rules.minSeparation) { bad.add(vols[i].id); bad.add(vols[j].id); }
    }
    add({ id: "separation", label: "Building separation", status: bad.size ? "fail" : "ok", value: Number.isFinite(min) ? `${num(min, 1)} m` : "—", limit: `${num(rules.minSeparation, 1)} m`, volumes: [...bad] });
  }
  if (rules.maxFootprint !== null) {
    const per = new Map<number, { ids: string[]; rings: Ring[] }>();
    for (const v of vols) { const b = per.get(v.building) ?? { ids: [], rings: [] }; b.ids.push(v.id); b.rings.push(v.ring); per.set(v.building, b); }
    const areas = [...per.values()].map((b) => ({ ...b, a: multiArea(union(b.rings)) }));
    const bad = areas.filter((b) => b.a > rules.maxFootprint! + 1e-6);
    add({ id: "footprint", label: "Largest building footprint", status: bad.length ? "fail" : "ok", value: m2(Math.max(0, ...areas.map((b) => b.a))), limit: m2(rules.maxFootprint), volumes: bad.flatMap((b) => b.ids) });
  }
  if (rules.maxDensity !== null) {
    if (!P) add({ id: "density", label: "Density", ...noParcel });
    else add({ id: "density", label: "Density", status: (M.density ?? 0) > rules.maxDensity + 1e-9 ? "fail" : "ok", value: `${num(M.density ?? 0, 1)} dwellings/ha`, limit: `${num(rules.maxDensity, 1)} dwellings/ha` });
  }
  if (rules.parking && (M.parkingRequired > 0 || M.parkingProvided > 0)) {
    add({ id: "parking", label: "Parking", status: M.parkingProvided >= M.parkingRequired ? "ok" : "fail", value: `${M.parkingProvided} provided`, limit: `${M.parkingRequired} required`, detail: `${M.parkingSurface} in parking rows, ${M.parkingStructured} in parking volumes` });
  }
  // zones drawn by the user
  for (const z of input.zones) {
    if (z.role !== "zone" || z.pts.length < 3) continue;
    const zr: MultiPoly = [[cleanRing(z.pts)]];
    const hit = vols.filter((v) => multiArea(intersection([[v.ring]], zr)) > 0.05);
    const label = z.text?.trim() || (z.zone === "height" ? "Height zone" : z.zone === "protected" ? "Protected zone" : "No-build zone");
    if (z.zone === "height") {
      const lim = z.height ?? 0;
      const bad = hit.filter((v) => v.top > lim + 1e-6);
      add({ id: `zone-${z.id}`, label, status: bad.length ? "fail" : "ok", value: hit.length ? `${num(Math.max(...hit.map((v) => v.top)), 1)} m` : "No buildings", limit: `${num(lim, 1)} m`, volumes: bad.map((v) => v.id) });
    } else {
      add({ id: `zone-${z.id}`, label, status: hit.length ? "fail" : "ok", value: hit.length ? `${hit.length} volume${hit.length > 1 ? "s" : ""} inside` : "Clear", limit: "No building", volumes: hit.map((v) => v.id) });
    }
  }
  if (M.overlaps.length) {
    const ids = [...new Set(M.overlaps.flat())];
    out.push({ id: "overlap", label: "Overlapping volumes", status: "warn", value: `${M.overlaps.length} pair${M.overlaps.length > 1 ? "s" : ""}`, limit: "", detail: "Volumes overlap in plan and height, so their floor area is counted twice. Stack them (set the upper one's base) or trim them.", volumes: ids });
  }
  return { results: out, flags, fails: out.filter((r) => r.status === "fail").length, warns: out.filter((r) => r.status === "warn").length };
}

export interface TargetResult { id: keyof Targets; label: string; target: number; value: number; met: boolean }
export function checkTargets(m: Metrics, t: Targets): TargetResult[] {
  const out: TargetResult[] = [];
  if (t.gfa !== null) out.push({ id: "gfa", label: "Gross floor area", target: t.gfa, value: m.gfa, met: m.gfa + 1e-6 >= t.gfa });
  if (t.units !== null) out.push({ id: "units", label: "Dwellings", target: t.units, value: m.units, met: m.units >= t.units });
  if (t.far !== null && m.far !== null) out.push({ id: "far", label: "Floor area ratio", target: t.far, value: m.far, met: m.far + 1e-9 >= t.far });
  if (t.residential !== null && m.gfa > 0) out.push({ id: "residential", label: "Residential share", target: t.residential, value: m.resGfa / m.gfa, met: m.resGfa / m.gfa + 1e-9 >= t.residential });
  return out;
}

export const useLabel = (u: Use) => USE_LABEL[u];
export type { XY };
