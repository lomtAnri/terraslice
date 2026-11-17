import type { XY } from "../geo/types";
import { applySim, fitSimilarity, makeElement, newId, type PlanElement, type PlanLayer, type Similarity, type TypologyKind, type Use } from "../plan/model";
import { ccw } from "../plan/model";
import { place, rectAt } from "./geometry";
import type { Assumptions } from "./model";

/**
 * Parametric building types. Each one is a few box volumes laid out in its own frame (metres,
 * x along its length, y across), placed at a point and turned to an angle on the plan. The volumes
 * keep their typology (kind, parameters, part) so changing a parameter rebuilds them where they
 * stand; "convert to custom" drops it and leaves ordinary, freely editable buildings.
 */

export interface ParamSpec { key: string; label: string; unit: "m" | "floors" | "count" | "on"; min: number; max: number; step: number }
export interface TypologyDef { kind: TypologyKind; label: string; description: string; params: ParamSpec[]; defaults: Record<string, number> }

const P = (key: string, label: string, unit: ParamSpec["unit"], min: number, max: number, step = unit === "m" ? 0.5 : 1): ParamSpec => ({ key, label, unit, min, max, step });

export const TYPOLOGY_DEFS: Record<TypologyKind, TypologyDef> = {
  tower: {
    kind: "tower", label: "Point tower", description: "A compact tower, on a podium if you like",
    params: [P("w", "Width", "m", 8, 80), P("d", "Depth", "m", 8, 80), P("floors", "Tower floors", "floors", 1, 120), P("podium", "Podium", "on", 0, 1), P("pw", "Podium width", "m", 8, 200), P("pd", "Podium depth", "m", 8, 200), P("pfloors", "Podium floors", "floors", 1, 10)],
    defaults: { w: 22, d: 22, floors: 16, podium: 1, pw: 40, pd: 34, pfloors: 2 },
  },
  lamella: {
    kind: "lamella", label: "Lamella", description: "A long, slim slab block",
    params: [P("l", "Length", "m", 10, 300), P("d", "Depth", "m", 6, 30), P("floors", "Floors", "floors", 1, 40)],
    defaults: { l: 60, d: 13, floors: 6 },
  },
  perimeter: {
    kind: "perimeter", label: "Perimeter block", description: "Four wings round a closed courtyard",
    params: [P("w", "Block width", "m", 20, 300), P("d", "Block depth", "m", 20, 300), P("depth", "Wing depth", "m", 6, 30), P("floors", "Floors", "floors", 1, 40)],
    defaults: { w: 60, d: 50, depth: 13, floors: 6 },
  },
  urban: {
    kind: "urban", label: "Urban block", description: "A U-shaped block open to one side, with a taller corner",
    params: [P("w", "Block width", "m", 20, 300), P("d", "Block depth", "m", 20, 300), P("depth", "Wing depth", "m", 6, 30), P("floors", "Floors", "floors", 1, 40), P("accent", "Extra corner floors", "floors", 0, 40)],
    defaults: { w: 56, d: 46, depth: 13, floors: 5, accent: 3 },
  },
  rowhouses: {
    kind: "rowhouses", label: "Row houses", description: "A terrace of narrow houses",
    params: [P("count", "Houses", "count", 2, 40), P("w", "House width", "m", 4, 15), P("d", "Depth", "m", 6, 20), P("floors", "Floors", "floors", 1, 5)],
    defaults: { count: 6, w: 6, d: 11, floors: 3 },
  },
  villa: {
    kind: "villa", label: "Detached villa", description: "A single house with a hipped roof",
    params: [P("w", "Width", "m", 6, 40), P("d", "Depth", "m", 6, 40), P("floors", "Floors", "floors", 1, 4)],
    defaults: { w: 14, d: 11, floors: 2 },
  },
  residential: {
    kind: "residential", label: "Generic residential", description: "A plain residential block",
    params: [P("w", "Width", "m", 6, 200), P("d", "Depth", "m", 6, 200), P("floors", "Floors", "floors", 1, 80)],
    defaults: { w: 30, d: 15, floors: 5 },
  },
  mixeduse: {
    kind: "mixeduse", label: "Generic mixed use", description: "Shops or offices below, homes above",
    params: [P("w", "Width", "m", 6, 200), P("d", "Depth", "m", 6, 200), P("floors", "Floors", "floors", 2, 80), P("ground", "Non-residential floors", "floors", 1, 10)],
    defaults: { w: 36, d: 18, floors: 7, ground: 1 },
  },
};

export interface TypoPart { pts: XY[]; base: number; floors: number; use: Use; roof: "hip" | "flat"; name: string; groundFloors?: number }

const clampParams = (kind: TypologyKind, params: Record<string, number>): Record<string, number> => {
  const def = TYPOLOGY_DEFS[kind];
  const out: Record<string, number> = {};
  for (const p of def.params) {
    const v = Number.isFinite(params[p.key]) ? params[p.key] : def.defaults[p.key];
    const c = Math.min(p.max, Math.max(p.min, v));
    out[p.key] = p.unit === "m" ? Math.round(c * 100) / 100 : Math.round(c);
  }
  return out;
};

/** The volumes of a typology in its own frame (centred on 0,0), lowest first. */
export function typologyParts(kind: TypologyKind, raw: Record<string, number>, a: Assumptions): TypoPart[] {
  const p = clampParams(kind, raw);
  const r = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  switch (kind) {
    case "tower": {
      const out: TypoPart[] = [];
      let base = 0;
      if (p.podium) {
        const pw = Math.max(p.pw, p.w), pd = Math.max(p.pd, p.d);
        out.push({ pts: rectAt(0, 0, pw, pd), base: 0, floors: p.pfloors, use: "retail", roof: "flat", name: "Podium" });
        base = p.pfloors * a.ftf.retail;
      }
      out.push({ pts: rectAt(0, 0, p.w, p.d), base, floors: p.floors, use: "residential", roof: "flat", name: "Tower" });
      return out;
    }
    case "lamella":
      return [{ pts: rectAt(0, 0, p.l, p.d), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "Lamella" }];
    case "perimeter": {
      const W = p.w / 2, D = p.d / 2, t = Math.min(p.depth, p.w / 2 - 1, p.d / 2 - 1);
      return [
        { pts: r(-W, -D, W, -D + t), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "South wing" },
        { pts: r(W - t, -D + t, W, D - t), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "East wing" },
        { pts: r(-W, D - t, W, D), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "North wing" },
        { pts: r(-W, -D + t, -W + t, D - t), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "West wing" },
      ];
    }
    case "urban": {
      const W = p.w / 2, D = p.d / 2, t = Math.min(p.depth, p.w / 2 - 1, p.d - 1);
      const out: TypoPart[] = [
        { pts: r(-W, -D, -W + t, D - t), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "West wing" },
        { pts: r(-W, D - t, W, D), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "North wing" },
        { pts: r(W - t, -D, W, D - t), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "East wing" },
      ];
      if (p.accent > 0) out.push({ pts: r(W - t, D - t, W, D), base: p.floors * a.ftf.residential, floors: p.accent, use: "residential", roof: "flat", name: "Corner" });
      return out;
    }
    case "rowhouses": {
      const L = p.count * p.w;
      return Array.from({ length: p.count }, (_, i) => ({ pts: r(-L / 2 + i * p.w, -p.d / 2, -L / 2 + (i + 1) * p.w, p.d / 2), base: 0, floors: p.floors, use: "residential" as Use, roof: "flat" as const, name: `House ${i + 1}` }));
    }
    case "villa":
      return [{ pts: rectAt(0, 0, p.w, p.d), base: 0, floors: p.floors, use: "residential", roof: "hip", name: "Villa" }];
    case "residential":
      return [{ pts: rectAt(0, 0, p.w, p.d), base: 0, floors: p.floors, use: "residential", roof: "flat", name: "Residential" }];
    case "mixeduse":
      return [{ pts: rectAt(0, 0, p.w, p.d), base: 0, floors: p.floors, use: "mixed", roof: "flat", name: "Mixed use", groundFloors: Math.min(p.ground, p.floors - 1) }];
  }
}

/** Plan elements for a typology placed at `at`, turned anticlockwise by `deg`. */
export function makeTypology(kind: TypologyKind, params: Record<string, number>, at: XY, deg: number, layer: PlanLayer, a: Assumptions, name?: string): PlanElement[] {
  const p = clampParams(kind, params);
  const parts = typologyParts(kind, p, a);
  return partsToElements(parts, kind, p, (q) => place([q], at[0], at[1], deg)[0], layer, a, parts.length > 1 ? newId("g") : undefined, name ?? TYPOLOGY_DEFS[kind].label);
}

function partsToElements(parts: TypoPart[], kind: TypologyKind, p: Record<string, number>, map: (q: XY) => XY, layer: PlanLayer, a: Assumptions, group: string | undefined, label: string, keep?: PlanElement[], before?: TypoPart[]): PlanElement[] {
  return parts.map((t0, i) => {
    const old = keep?.find((e) => e.typo?.part === i);
    // what the user changed on a volume itself (floors, floor height, use, roof) outlives a rebuild
    const was = before?.[i];
    const t: TypoPart = old && was ? {
      ...t0,
      floors: old.floors && old.floors !== was.floors ? old.floors : t0.floors,
      use: old.use && old.use !== was.use ? old.use : t0.use,
      roof: old.roof && old.roof !== was.roof ? old.roof : t0.roof,
    } : t0;
    const ftf = old?.ftf && was && old.ftf !== a.ftf[was.use] ? old.ftf : a.ftf[t.use];
    const el = makeElement("polygon", layer, ccw(t.pts.map(map)), {
      role: "building", use: t.use, floors: t.floors, ftf, height: Math.round(t.floors * ftf * 100) / 100, base: t.base > 0 ? Math.round(t.base * 100) / 100 : undefined,
      roof: t.roof, stroke: "#4a3b33", width: 0.35, fill: null, text: parts.length > 1 ? `${label} · ${t.name}` : label,
      groundFloors: t.groundFloors, typo: { kind, params: p, part: i }, group,
    });
    // a rebuilt part keeps its identity and the user's own name, colour and layer
    return old ? { ...el, id: old.id, layer: old.layer, text: old.text, roofColor: old.roofColor, locked: old.locked } : el;
  });
}

/** Where a typology stands now: the move and turn from its own frame to the plan (null when edited by hand). */
export function typologyPlacement(els: PlanElement[], a: Assumptions): { t: Similarity; exact: boolean } | null {
  const first = els.find((e) => e.typo) ?? null;
  if (!first?.typo) return null;
  const parts = typologyParts(first.typo.kind, first.typo.params, a);
  const from: XY[] = [], to: XY[] = [];
  for (const e of els) {
    const part = e.typo ? parts[e.typo.part] : undefined;
    if (!part) continue;
    const local = ccw(part.pts);
    if (local.length !== e.pts.length) continue;
    // corners may start anywhere along the ring: line them up by trying each rotation
    let best: { k: number; rms: number } | null = null;
    for (let k = 0; k < local.length; k++) {
      const rot = local.map((_, i) => local[(i + k) % local.length]);
      const f = fitSimilarity(rot, e.pts, true);
      if (f && (!best || f.rms < best.rms)) best = { k, rms: f.rms };
    }
    if (!best) continue;
    for (let i = 0; i < local.length; i++) { from.push(local[(i + best.k) % local.length]); to.push(e.pts[i]); }
  }
  const f = fitSimilarity(from, to, true);
  if (!f) return null;
  return { t: f.t, exact: f.rms < 0.05 };
}

/** Rebuild a placed typology with new parameters, where it stands. */
export function rebuildTypology(els: PlanElement[], params: Record<string, number>, layer: PlanLayer, a: Assumptions): { elements: PlanElement[]; exact: boolean } | null {
  const first = els.find((e) => e.typo);
  if (!first?.typo) return null;
  const placed = typologyPlacement(els, a);
  if (!placed) return null;
  const kind = first.typo.kind;
  const p = clampParams(kind, { ...first.typo.params, ...params });
  const parts = typologyParts(kind, p, a);
  const group = parts.length > 1 ? first.group ?? newId("g") : undefined;
  const label = (first.text ?? TYPOLOGY_DEFS[kind].label).split(" · ")[0];
  const before = typologyParts(kind, first.typo.params, a);
  const out = partsToElements(parts, kind, p, (q) => applySim(placed.t, q), layer, a, group, label, els, before);
  return { elements: out, exact: placed.exact };
}

/** Plain buildings: the typology is dropped, so each volume can be edited on its own. */
export const toCustom = (els: PlanElement[]): PlanElement[] => els.map((e) => ({ ...e, typo: undefined }));
