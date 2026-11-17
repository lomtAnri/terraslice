import { z } from "zod";
import { newId, planElementSchema, USES, type PlanElement, type Use } from "../plan/model";

/**
 * Massing and feasibility settings kept with a project (settings.massing): scenarios with their
 * own building volumes, assumptions, unit mix and targets; site rules that go beyond the parcel
 * rules; and how the 3D view, the presentation image and the report are set up.
 *
 * The volumes of the active scenario are the buildings of the site plan (plan elements with
 * role "building"), so the plan editor draws and edits them. The other scenarios keep their own
 * copies here until they are switched to. Locked buildings stay in the plan in every scenario.
 */

const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const nullable = (min: number, max: number) => z.number().min(min).max(max).nullable();
const perUse = (min: number, max: number) => z.object(Object.fromEntries(USES.map((u) => [u, z.number().min(min).max(max)])) as Record<Use, z.ZodNumber>);

export const MAX_SCENARIOS = 12;
/** buildings a stored (inactive) scenario can keep */
export const MAX_SCENARIO_BUILDINGS = 1000;
/** points across all stored scenarios, so a project stays small enough to save */
export const MAX_SCENARIO_POINTS = 100_000;

export const USE_LABEL: Record<Use, string> = {
  residential: "Residential", office: "Office", retail: "Retail", hotel: "Hotel", mixed: "Mixed use", parking: "Parking", other: "Other",
};
/** colours for volumes by use (3D view, plan legend, report) */
export const USE_COLOR: Record<Use, string> = {
  residential: "#e8b04a", office: "#5b8def", retail: "#e0607e", hotel: "#9b6fd6", mixed: "#f08a4b", parking: "#9aa0a6", other: "#c8ccd2",
};

export const unitTypeSchema = z.object({
  id,
  name: z.string().trim().min(1).max(40),
  /** average net area of one unit (m²) */
  area: z.number().min(15).max(1000),
  /** share of the units (0–1); shares are normalised when they do not add up to 1 */
  share: z.number().min(0).max(1),
});
export type UnitType = z.infer<typeof unitTypeSchema>;

export const assumptionsSchema = z.object({
  /** floor-to-floor height by use, for volumes without their own (m) */
  ftf: perUse(2, 12),
  /** net (usable) area as a share of the gross floor area, by use */
  efficiency: perUse(0.3, 1),
  /** parking spaces required per dwelling and per 100 m² of non-residential floor area */
  parkingPerUnit: z.number().min(0).max(5),
  parkingPer100: z.number().min(0).max(20),
  /** gross area per space in a parking volume (bays, aisles, ramps), m² */
  areaPerSpace: z.number().min(10).max(80),
  /** count parking floors in the floor area ratio */
  parkingInFar: z.boolean(),
  /** pitch of hipped roofs (degrees), for the roof volume and the 3D model */
  roofPitch: z.number().min(5).max(60),
});
export type Assumptions = z.infer<typeof assumptionsSchema>;

export const targetsSchema = z.object({
  gfa: nullable(0, 10_000_000),
  units: z.number().int().min(0).max(100_000).nullable(),
  far: nullable(0, 100),
  /** share of the floor area that is residential (0–1) */
  residential: nullable(0, 1),
});
export type Targets = z.infer<typeof targetsSchema>;

export const scenarioSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  note: z.string().max(500),
  /** the buildings of an inactive scenario; empty for the active one (its buildings are in the plan) */
  buildings: z.array(planElementSchema).max(MAX_SCENARIO_BUILDINGS),
  assumptions: assumptionsSchema,
  mix: z.array(unitTypeSchema).min(1).max(8),
  targets: targetsSchema,
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
});
export type Scenario = z.infer<typeof scenarioSchema>;

/** Site rules beyond the parcel's coverage, floor area, green share and height (values the user enters). */
export const massingRulesSchema = z.object({
  /** smallest clear distance between separate buildings (m) */
  minSeparation: nullable(0, 500),
  /** largest footprint of one building (m²) */
  maxFootprint: nullable(1, 1_000_000),
  /** most dwellings per hectare of parcel */
  maxDensity: nullable(1, 10_000),
  /** check that the parking provided covers what the assumptions require */
  parking: z.boolean(),
});
export type MassingRules = z.infer<typeof massingRulesSchema>;

export const PRESENTATION_SIZES = { hd: [1920, 1080], "2k": [2560, 1440], "4k": [3840, 2160], a3: [4961, 3508], square: [2048, 2048] } as const;
export type PresentationSize = keyof typeof PRESENTATION_SIZES;

export const REPORT_SECTIONS = ["summary", "site", "plan", "buildings", "floors", "units", "rules", "scenarios", "assumptions"] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

export const massingSchema = z.object({
  scenarios: z.array(scenarioSchema).min(1).max(MAX_SCENARIOS),
  active: id,
  rules: massingRulesSchema,
  /** the 3D massing view */
  view: z.object({
    colorBy: z.enum(["use", "rules", "white"]),
    /** the height limit drawn as a translucent envelope over the buildable area */
    envelope: z.boolean(),
  }),
  /** the presentation image */
  presentation: z.object({
    /** where the camera looks from (degrees clockwise from north) and how high (degrees above the horizon) */
    azimuth: z.number().min(0).max(360),
    elevation: z.number().min(5).max(90),
    projection: z.enum(["perspective", "ortho"]),
    style: z.enum(["white", "use"]),
    terrain: z.boolean(),
    context: z.boolean(),
    trees: z.boolean(),
    shadows: z.boolean(),
    /** light: date and clock time (site time) of the sun that casts the shadows */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    title: z.string().max(120),
    north: z.boolean(),
    scaleBar: z.boolean(),
    metrics: z.boolean(),
    size: z.enum(Object.keys(PRESENTATION_SIZES) as [PresentationSize, ...PresentationSize[]]),
  }),
  /** sections of the PDF report */
  report: z.object({ sections: z.array(z.enum(REPORT_SECTIONS)).min(1).max(REPORT_SECTIONS.length), paper: z.enum(["A4", "A3"]) }),
});
export type Massing = z.infer<typeof massingSchema>;

export const DEFAULT_MIX: UnitType[] = [
  { id: "studio", name: "Studio", area: 35, share: 0.1 },
  { id: "1br", name: "1 bedroom", area: 50, share: 0.3 },
  { id: "2br", name: "2 bedrooms", area: 70, share: 0.35 },
  { id: "3br", name: "3 bedrooms", area: 95, share: 0.2 },
  { id: "4br", name: "4+ bedrooms", area: 125, share: 0.05 },
];

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  ftf: { residential: 3, office: 3.6, retail: 4.5, hotel: 3.2, mixed: 3.2, parking: 3, other: 3.2 },
  efficiency: { residential: 0.8, office: 0.85, retail: 0.9, hotel: 0.7, mixed: 0.8, parking: 1, other: 0.8 },
  parkingPerUnit: 1,
  parkingPer100: 1.5,
  areaPerSpace: 25,
  parkingInFar: true,
  roofPitch: 30,
};

export const DEFAULT_TARGETS: Targets = { gfa: null, units: null, far: null, residential: null };

export function newScenario(name: string, from?: Partial<Pick<Scenario, "assumptions" | "mix" | "targets" | "buildings" | "note">>, now = new Date()): Scenario {
  const t = now.toISOString();
  return {
    id: newId("s"), name: name.trim().slice(0, 60) || "Scenario", note: from?.note ?? "",
    buildings: from?.buildings ?? [],
    assumptions: structuredClone(from?.assumptions ?? DEFAULT_ASSUMPTIONS),
    mix: structuredClone(from?.mix ?? DEFAULT_MIX),
    targets: structuredClone(from?.targets ?? DEFAULT_TARGETS),
    createdAt: t, updatedAt: t,
  };
}

const FIRST_SCENARIO: Scenario = { ...newScenario("Scenario A", undefined, new Date(0)), id: "base" };

export const DEFAULT_MASSING: Massing = {
  scenarios: [FIRST_SCENARIO],
  active: "base",
  rules: { minSeparation: null, maxFootprint: null, maxDensity: null, parking: true },
  view: { colorBy: "use", envelope: true },
  presentation: {
    azimuth: 225, elevation: 35, projection: "perspective", style: "use", terrain: true, context: true, trees: true, shadows: true,
    date: null, time: "15:00", title: "", north: true, scaleBar: true, metrics: true, size: "hd",
  },
  report: { sections: [...REPORT_SECTIONS], paper: "A4" },
};

/** Stored massing settings: any broken scenario or field falls back on its own; the rest is kept. */
export function normalizeMassing(input: unknown): Massing {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  let points = 0;
  const scenarios = (Array.isArray(src.scenarios) ? src.scenarios : []).flatMap((raw): Scenario[] => {
    const s = obj(raw);
    const a = assumptionsSchema.safeParse({
      ...DEFAULT_ASSUMPTIONS, ...obj(s.assumptions),
      ftf: { ...DEFAULT_ASSUMPTIONS.ftf, ...obj(obj(s.assumptions).ftf) },
      efficiency: { ...DEFAULT_ASSUMPTIONS.efficiency, ...obj(obj(s.assumptions).efficiency) },
    });
    const mix = (Array.isArray(s.mix) ? s.mix : []).flatMap((u) => { const r = unitTypeSchema.safeParse(u); return r.success ? [r.data] : []; }).slice(0, 8);
    const targets = targetsSchema.safeParse({ ...DEFAULT_TARGETS, ...obj(s.targets) });
    const buildings = (Array.isArray(s.buildings) ? s.buildings : []).flatMap((e): PlanElement[] => {
      const r = planElementSchema.safeParse(e);
      if (!r.success || points + r.data.pts.length > MAX_SCENARIO_POINTS) return [];
      points += r.data.pts.length;
      return [r.data];
    }).slice(0, MAX_SCENARIO_BUILDINGS);
    const head = z.object({ id, name: z.string().trim().min(1).max(60) }).safeParse(s);
    if (!head.success) return [];
    return [{
      id: head.data.id, name: head.data.name, note: typeof s.note === "string" ? s.note.slice(0, 500) : "",
      buildings, assumptions: a.success ? a.data : structuredClone(DEFAULT_ASSUMPTIONS), mix: mix.length ? mix : structuredClone(DEFAULT_MIX),
      targets: targets.success ? targets.data : { ...DEFAULT_TARGETS },
      createdAt: typeof s.createdAt === "string" ? s.createdAt.slice(0, 40) : FIRST_SCENARIO.createdAt,
      updatedAt: typeof s.updatedAt === "string" ? s.updatedAt.slice(0, 40) : FIRST_SCENARIO.updatedAt,
    }];
  }).filter((s, i, all) => all.findIndex((t) => t.id === s.id) === i).slice(0, MAX_SCENARIOS);
  const list = scenarios.length ? scenarios : [structuredClone(FIRST_SCENARIO)];
  const active = typeof src.active === "string" && list.some((s) => s.id === src.active) ? src.active : list[0].id;
  // the active scenario's buildings live in the plan
  const fixed = list.map((s) => (s.id === active ? { ...s, buildings: [] } : s));
  const part = <T extends z.ZodTypeAny>(schema: T, def: z.infer<T>, v: unknown): z.infer<T> => { const r = schema.safeParse({ ...(def as object), ...obj(v) }); return r.success ? r.data : def; };
  return {
    scenarios: fixed,
    active,
    rules: part(massingRulesSchema, DEFAULT_MASSING.rules, src.rules),
    view: part(massingSchema.shape.view, DEFAULT_MASSING.view, src.view),
    presentation: part(massingSchema.shape.presentation, DEFAULT_MASSING.presentation, src.presentation),
    report: part(massingSchema.shape.report, DEFAULT_MASSING.report, src.report),
  };
}

export const activeScenario = (m: Massing): Scenario => m.scenarios.find((s) => s.id === m.active) ?? m.scenarios[0];
