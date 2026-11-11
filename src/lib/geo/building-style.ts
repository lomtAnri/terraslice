/**
 * Building categories and colour classes for the map (Type, Height, Floors, Area, Age, Figure
 * ground), and the per-building corrections a user makes on the map.
 *
 * Classes are worked out once per building in the engine and carried as properties (b_type,
 * b_height…), so the map only matches a property to a colour and can hide classes with a filter.
 */
import { z } from "zod";

export interface BuildingClass { key: string; label: string; color: string }

/** Building categories: the same groups as the "Building use" diagram, plus Other. */
export const BUILDING_CATEGORIES: (BuildingClass & { match: string[]; use: string })[] = [
  { key: "residential", label: "Residential", color: "#f3c26b", use: "residential", match: ["house", "residential", "apartments", "detached", "semidetached_house", "terrace", "bungalow", "dormitory", "villa", "cabin", "hut", "static_caravan", "houseboat"] },
  { key: "commercial", label: "Commercial", color: "#e6735c", use: "commercial", match: ["commercial", "retail", "supermarket", "kiosk", "shop", "mall", "restaurant", "cafe", "bank", "pharmacy", "fast_food", "bar", "pub"] },
  { key: "office", label: "Office", color: "#2f9e86", use: "office", match: ["office"] },
  { key: "hotel", label: "Hotel", color: "#f08fb0", use: "hotel", match: ["hotel", "hostel", "guest_house", "motel"] },
  { key: "education", label: "School / University", color: "#5aa0d8", use: "education", match: ["school", "university", "college", "kindergarten", "library", "education"] },
  { key: "health", label: "Healthcare", color: "#de6fa2", use: "healthcare", match: ["hospital", "clinic", "doctors", "dentist", "healthcare"] },
  { key: "religious", label: "Religious", color: "#b48a5a", use: "religious", match: ["church", "mosque", "temple", "cathedral", "chapel", "synagogue", "shrine", "monastery", "religious", "place_of_worship"] },
  { key: "civic", label: "Civic and culture", color: "#7fb38a", use: "civic", match: ["civic", "public", "government", "townhall", "museum", "theatre", "fire_station", "police", "courthouse", "community_centre", "arts_centre", "embassy"] },
  { key: "sports", label: "Sports", color: "#8f7be0", use: "sports", match: ["stadium", "sports_hall", "sports_centre", "pavilion", "sports", "grandstand", "riding_hall"] },
  { key: "industrial", label: "Industrial", color: "#9d8cc4", use: "industrial", match: ["industrial", "warehouse", "factory", "manufacture", "storage_tank", "hangar", "service", "transformer_tower", "digester", "silo"] },
  { key: "transport", label: "Transport and parking", color: "#9a9a9a", use: "transportation", match: ["train_station", "transportation", "parking", "carport", "bus_station", "station", "garages", "garage"] },
  { key: "farm", label: "Agricultural", color: "#c9c06a", use: "farm", match: ["farm", "barn", "greenhouse", "farm_auxiliary", "cowshed", "stable", "sty", "slurry_tank", "shed"] },
  { key: "other", label: "Other", color: "#a7adb7", use: "other", match: ["other"] },
];
export const NOT_MAPPED: BuildingClass = { key: "none", label: "Not mapped", color: "#d6d9de" };
export const CATEGORY_KEYS = BUILDING_CATEGORIES.map((c) => c.key);

/** The category of a building from its use tag and its building type, or "none". */
export function categoryOf(use: string | undefined, cls: string | undefined): string {
  const c = (use && BUILDING_CATEGORIES.find((g) => g.match.includes(use))) || (cls && BUILDING_CATEGORIES.find((g) => g.match.includes(cls)));
  return c ? c.key : NOT_MAPPED.key;
}
/** Land use classes that say what the unlabelled buildings on them are most likely used for. */
const LANDUSE_CATEGORY: Record<string, string> = {
  residential: "residential", garages: "transport", commercial: "commercial", retail: "commercial", marketplace: "commercial",
  industrial: "industrial", depot: "industrial", port: "industrial", works: "industrial",
  education: "education", school: "education", university: "education", college: "education", kindergarten: "education",
  hospital: "health", clinic: "health", religious: "religious", place_of_worship: "religious", cemetery: "religious",
  townhall: "civic", community_centre: "civic", police: "civic", fire_station: "civic",
  railway: "transport", parking: "transport", bus_station: "transport", transportation: "transport",
  farmyard: "farm", farmland: "farm", greenhouse_horticulture: "farm", animal_keeping: "farm",
  stadium: "sports", sports_centre: "sports", pitch: "sports", track: "sports",
};
export const landuseCategory = (cls: string) => LANDUSE_CATEGORY[cls];

export const categoryUse = (key: string) => BUILDING_CATEGORIES.find((c) => c.key === key)?.use;
export const categoryLabel = (key: string) => (BUILDING_CATEGORIES.find((c) => c.key === key) ?? NOT_MAPPED).label;

export const BUILDING_MODES = ["plain", "type", "height", "floors", "area", "age", "figure"] as const;
export type BuildingMode = (typeof BUILDING_MODES)[number];
export const BUILDING_MODE_NAMES: Record<BuildingMode, string> = {
  plain: "Plain", type: "Type", height: "Height", floors: "Floors", area: "Area", age: "Age", figure: "Figure ground",
};

const bands = (edges: number[], label: (a: number, b: number | null) => string, colors: string[]): (BuildingClass & { min: number })[] =>
  edges.map((a, k) => ({ key: String(k), min: a, label: label(a, k + 1 < edges.length ? edges[k + 1] : null), color: colors[k] }));

export const HEIGHT_CLASSES = bands([0, 6, 12, 24, 48, 100], (a, b) => (b === null ? `${a} m +` : `${a}–${b} m`), ["#dfe9f3", "#a9cbe6", "#6fa7d6", "#3c7fc0", "#1f5a9c", "#0f3566"]);
export const FLOOR_CLASSES = bands([1, 3, 6, 10, 20], (a, b) => (b === null ? `${a}+ F` : `${a}–${b - 1} F`), ["#ddd5f3", "#b7a6ea", "#8b73d6", "#5e46b0", "#2e2366"]);
export const AREA_CLASSES = bands([0, 100, 300, 1000, 3000], (a, b) => (b === null ? `${a.toLocaleString("en-US")} m² +` : `${a.toLocaleString("en-US")}–${b.toLocaleString("en-US")} m²`), ["#fde4c8", "#f9be86", "#f08d4f", "#d55a2a", "#9c3415"]);
export const AGE_CLASSES: BuildingClass[] = [
  { key: "0", label: "Before 1900", color: "#5b2a86" },
  { key: "1", label: "1900–1945", color: "#8f4fb3" },
  { key: "2", label: "1946–1970", color: "#c470b5" },
  { key: "3", label: "1971–1990", color: "#ec8f8f" },
  { key: "4", label: "1991–2010", color: "#f6b77c" },
  { key: "5", label: "After 2010", color: "#f9e07f" },
];
const AGE_MAX = [1900, 1945, 1970, 1990, 2010, Infinity];

/** The classes a mode shows, in legend order (the "not mapped" class last where it can occur). */
export function classesFor(mode: BuildingMode): BuildingClass[] {
  switch (mode) {
    case "type": return [...BUILDING_CATEGORIES, NOT_MAPPED];
    case "height": return HEIGHT_CLASSES;
    case "floors": return FLOOR_CLASSES;
    case "area": return AREA_CLASSES;
    case "age": return [...AGE_CLASSES, { ...NOT_MAPPED, label: "Year not mapped" }];
    default: return [];
  }
}

const bandOf = (v: number, cl: { key: string; min: number }[]) => { let k = cl[0].key; for (const c of cl) if (v >= c.min) k = c.key; return k; };

export interface BuildingFacts { cat: string; height: number; floors: number; area: number; year?: number }

/** The class keys of one building in every mode, as feature properties. */
export function classKeys(f: BuildingFacts): Record<string, string> {
  return {
    b_type: f.cat,
    b_height: bandOf(f.height, HEIGHT_CLASSES),
    b_floors: bandOf(Math.max(1, f.floors), FLOOR_CLASSES),
    b_area: bandOf(f.area, AREA_CLASSES),
    b_age: f.year ? String(AGE_MAX.findIndex((m) => f.year! <= m)) : NOT_MAPPED.key,
  };
}

/** A correction to one building, kept with the project and used by every view and export. */
export const buildingEditSchema = z.object({
  /** category key (see BUILDING_CATEGORIES) */
  use: z.enum(CATEGORY_KEYS as [string, ...string[]]).optional(),
  levels: z.number().int().min(1).max(300).optional(),
  levelHeight: z.number().min(2).max(10).optional(),
  /** total height above ground in metres */
  height: z.number().min(1).max(1000).optional(),
  year: z.number().int().min(1000).max(2100).optional(),
});
export type BuildingEdit = z.infer<typeof buildingEditSchema>;
export const MAX_BUILDING_EDITS = 5000;

/** Valid edits only, so one broken entry does not reset the project's settings. */
export function cleanEdits(input: unknown): Record<string, BuildingEdit> {
  const out: Record<string, BuildingEdit> = {};
  if (!input || typeof input !== "object") return out;
  for (const [id, e] of Object.entries(input as Record<string, unknown>).slice(0, MAX_BUILDING_EDITS)) {
    if (id.length > 80) continue;
    const r = buildingEditSchema.safeParse(e);
    if (r.success && Object.keys(r.data).length) out[id] = r.data;
  }
  return out;
}
