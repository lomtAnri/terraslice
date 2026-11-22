import { buildingEditSchema, cleanEdits, MAX_BUILDING_EDITS } from "./geo/building-style";
import { z } from "zod";
import { DEFAULT_PLAN, normalizePlan, planSchema } from "./plan/model";
import { DEFAULT_MASSING, massingSchema, normalizeMassing } from "./massing/model";

export const MAX_AREA_KM2 = 150;
export const MAX_SIDE_M = 15_000;
/** smallest circle for the analysis diagrams (metres) */
export const MIN_RADIUS = 25;
export const DIAGRAM_KINDS = ["figure", "streets", "landuse", "heights", "use", "age", "walk", "noise", "shadow", "sunhours", "wind", "elevation", "slope", "aspect", "sketch"] as const;
/** names of the same planning rules per country (see lib/geo/parcel.ts) */
export const RULE_PRESET_IDS = ["generic", "georgia", "us", "uk", "germany", "france", "japan", "korea", "china", "india"] as const;
export type RulePresetId = (typeof RULE_PRESET_IDS)[number];
/** the diagrams on the all-in-one sheet by default */
export const DEFAULT_SHEET_KINDS: DiagramKind[] = ["figure", "streets", "landuse", "heights", "walk", "noise", "shadow", "sketch"];
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];
/** sun hours: the days averaged (see lib/geo/sunlight.ts) */
export const SUN_PERIODS = ["day", "year", "octmar", "aprsep"] as const;
export type SunPeriod = (typeof SUN_PERIODS)[number];
export const MIN_SIDE_M = 50;
export const MAX_SECTIONS = 12;

export const EXPORT_FORMATS = ["dxf2d", "dxf3d", "svg", "pdf", "stl", "obj", "ifc", "geojson", "rhino", "revit", "dae", "glb", "landxml", "kml", "dem", "xyz"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type FormatKind = "2D" | "3D" | "BIM" | "GIS" | "Civil";

export const FORMAT_INFO: Record<ExportFormat, { label: string; ext: string; kind: FormatKind; description: string }> = {
  dxf2d: { label: "DXF 2D", ext: "dxf", kind: "2D", description: "Layered plan with contours at their elevation — AutoCAD, ArchiCAD, Revit, Vectorworks" },
  dxf3d: { label: "DXF 3D", ext: "dxf", kind: "3D", description: "3D faces for terrain and buildings plus 3D contours" },
  svg: { label: "SVG", ext: "svg", kind: "2D", description: "Vector drawing at scale for Illustrator, Inkscape, Figma" },
  pdf: { label: "PDF", ext: "pdf", kind: "2D", description: "Print-ready sheet with title block, scale bar and north arrow" },
  stl: { label: "STL", ext: "stl", kind: "3D", description: "Watertight solid for 3D printing and CNC" },
  obj: { label: "OBJ", ext: "obj", kind: "3D", description: "Mesh for Rhino, SketchUp, Blender, 3ds Max" },
  ifc: { label: "IFC 4", ext: "ifc", kind: "BIM", description: "Georeferenced site model with terrain and building masses" },
  geojson: { label: "GeoJSON", ext: "geojson", kind: "GIS", description: "All layers in WGS 84 for QGIS and web maps" },
  rhino: { label: "Rhino 3DM", ext: "3dm", kind: "3D", description: "Native Rhino 7 file: terrain mesh, 3D contours, buildings as solids, roads and massing on layers — Rhino, Grasshopper, Revit 2022+, Vectorworks" },
  revit: { label: "Revit kit", ext: "csv", kind: "BIM", description: "Toposolid points (CSV) plus a georeferenced IFC of buildings and massing, with step-by-step instructions" },
  dae: { label: "SketchUp DAE", ext: "dae", kind: "3D", description: "COLLADA model with coloured layers for SketchUp, Lumion, Blender and Cinema 4D" },
  glb: { label: "glTF GLB", ext: "glb", kind: "3D", description: "Compact 3D model for Blender, Unreal, Unity, PowerPoint and web viewers" },
  landxml: { label: "LandXML", ext: "xml", kind: "Civil", description: "TIN terrain surface in UTM for Civil 3D, InfraWorks and survey software" },
  kml: { label: "Google Earth KML", ext: "kml", kind: "GIS", description: "Site boundary, contours and extruded buildings to view in Google Earth" },
  dem: { label: "DEM grid", ext: "asc", kind: "GIS", description: "Elevation raster (Esri ASCII grid with .prj) in UTM for QGIS, ArcGIS, Global Mapper" },
  xyz: { label: "XYZ points", ext: "xyz", kind: "Civil", description: "Elevation points (x y z) in your coordinate system for Civil 3D, CloudCompare, Global Mapper" },
};

/** how the export panel groups the formats */
export const FORMAT_GROUPS: { title: string; formats: ExportFormat[] }[] = [
  { title: "CAD and drawings", formats: ["dxf2d", "dxf3d", "pdf", "svg"] },
  { title: "3D and BIM", formats: ["rhino", "revit", "ifc", "dae", "obj", "glb", "stl"] },
  { title: "GIS and survey", formats: ["geojson", "kml", "landxml", "dem", "xyz"] },
];

const lng = z.number().min(-180).max(180);
const lat = z.number().min(-84).max(84);
export const lngLatSchema = z.tuple([lng, lat]);

export const areaSchema = z
  .object({
    center: lngLatSchema,
    width: z.number().min(MIN_SIDE_M).max(MAX_SIDE_M),
    height: z.number().min(MIN_SIDE_M).max(MAX_SIDE_M),
  })
  .refine((a) => (a.width * a.height) / 1e6 <= MAX_AREA_KM2 + 1e-9, { message: `The area can be at most ${MAX_AREA_KM2} km²` });

export const layersSchema = z.object({
  contours: z.boolean(),
  terrain: z.boolean(),
  buildings: z.boolean(),
  roads: z.boolean(),
  railways: z.boolean(),
  waterways: z.boolean(),
  water: z.boolean(),
  vegetation: z.boolean(),
  trees: z.boolean(),
  /** fill woods, orchards and parks with generated trees in 3D */
  woodTrees: z.boolean(),
  boundary: z.boolean(),
});
export type Layers = z.infer<typeof layersSchema>;

/** What an imported file is used for as a context layer (named by the user; TOPOLUMA does not supply these datasets). */
export const CONTEXT_KINDS = ["context", "boundary", "zoning", "flood", "noise", "restricted", "utilities", "heritage", "other"] as const;
export type ContextKind = (typeof CONTEXT_KINDS)[number];

/** Imported files kept with a project, and the stored size of each. */
export const MAX_IMPORTS = 20;
/** files a project can keep: imported files plus pictures placed in the plan */
export const MAX_PROJECT_FILES = 50;
export const MAX_STORED_FILE_BYTES = 60 * 1024 * 1024;
export const MAX_PROJECT_FILE_BYTES = 200 * 1024 * 1024;

const importCrsSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("wgs84") }),
  z.object({ kind: z.literal("utm"), zone: z.number().int().min(1).max(60), south: z.boolean() }),
  z.object({ kind: z.literal("epsg"), code: z.number().int().min(1).max(999_999) }),
  z.object({ kind: z.literal("local-sw") }),
  z.object({ kind: z.literal("local-center") }),
  z.object({ kind: z.literal("proj4"), def: z.string().min(1).max(8000), name: z.string().max(200).optional() }),
]);

/** An imported file as the project keeps it: how it is placed and shown (the file itself is stored apart). */
export const importMetaSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  name: z.string().min(1).max(255),
  /** bytes of the file as imported */
  size: z.number().int().min(0),
  crs: importCrsSchema,
  /** why the coordinate system was chosen (shown until the user picks one) */
  reason: z.string().max(400).nullable(),
  units: z.enum(["m", "mm", "cm", "dm", "km", "in", "ft", "yd"]),
  visible: z.boolean(),
  opacity: z.number().min(0).max(1),
  hidden: z.array(z.string().max(255)).max(1000),
  colors: z.record(z.string().max(255), z.string().regex(/^#[0-9a-fA-F]{6}$/)),
  onDiagrams: z.boolean(),
  /** what the file shows as a context layer (flood zones, noise, zoning…), and where it came from — as the user describes it */
  layerKind: z.enum(CONTEXT_KINDS).optional(),
  source: z.string().max(200).optional(),
  /** the date of the data (YYYY-MM-DD, or a year) */
  dataDate: z.string().max(20).optional(),
  attribution: z.string().max(300).optional(),
});
export type ImportMeta = z.infer<typeof importMetaSchema>;

export const settingsSchema = z.object({
  layers: layersSchema,
  contours: z.object({
    interval: z.number().min(0.25).max(500),
    indexEvery: z.number().int().min(2).max(20),
    smoothing: z.number().int().min(0).max(4),
    labels: z.boolean(),
  }),
  terrain: z.object({
    resolution: z.number().min(1).max(200),
    exaggeration: z.number().min(0.5).max(10),
    baseThickness: z.number().min(0).max(2000),
  }),
  buildings: z.object({
    defaultHeight: z.number().min(1).max(300),
    levelHeight: z.number().min(2).max(10),
    /** corrections made on the map, by building id (see lib/geo/building-style.ts) */
    edits: z.record(z.string().max(80), buildingEditSchema).refine((o) => Object.keys(o).length <= MAX_BUILDING_EDITS, "Too many building edits."),
  }),
  output: z.object({
    crs: z.enum(["local-sw", "local-center", "utm"]),
    formats: z.array(z.enum(EXPORT_FORMATS)).max(EXPORT_FORMATS.length),
    paper: z.enum(["A4", "A3", "A2", "A1", "A0"]),
    orientation: z.enum(["auto", "portrait", "landscape"]),
    /** 1:scale for SVG/PDF; null = fit to paper */
    scale: z.number().int().min(50).max(200_000).nullable(),
    upAxis: z.enum(["z", "y"]),
    /** STL: longest side of the printed model in millimetres; null = real size in metres */
    printWidthMm: z.number().min(20).max(2000).nullable(),
  }),
  /** sun study and insolation sheet */
  sun: z.object({
    /** up to four dates (YYYY-MM-DD); empty = this year's solstices and equinoxes */
    dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(4),
    /** shadows on the sheet: at solar noon or at a clock time (HH:MM, site time) */
    time: z.string().regex(/^(noon|([01]\d|2[0-3]):[0-5]\d)$/),
    /** direction the sheet's models are seen from */
    view: z.enum(["nw", "ne", "se", "sw"]),
    paper: z.enum(["A4", "A3", "A2", "A1"]),
    formats: z.array(z.enum(["pdf", "png", "jpg", "svg"])).min(1).max(4),
    /** what the sun study and the sheet show */
    layers: z.object({
      contours: z.boolean(), roads: z.boolean(), water: z.boolean(), vegetation: z.boolean(),
      buildings: z.boolean(), trees: z.boolean(), bridges: z.boolean(),
    }),
  }),
  /** the parcel: its boundary (longitude, latitude), setbacks and planning rules */
  parcel: z.object({
    ring: z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(3).max(4000).nullable(),
    /** where the boundary came from: a file and layer, or "Drawn on the map" */
    source: z.string().max(200).nullable(),
    /** front/side/rear per side, set by hand; null = found from the streets */
    kinds: z.array(z.enum(["front", "side", "rear"])).max(4000).nullable(),
    setbacks: z.object({ front: z.number().min(0).max(500), side: z.number().min(0).max(500), rear: z.number().min(0).max(500) }),
    preset: z.enum(RULE_PRESET_IDS),
    rules: z.object({
      coverage: z.number().min(0).max(1).nullable(),
      far: z.number().min(0).max(100).nullable(),
      green: z.number().min(0).max(1).nullable(),
      maxHeight: z.number().min(0).max(1000).nullable(),
      maxFloors: z.number().int().min(1).max(300).nullable(),
    }),
    units: z.enum(["metric", "imperial"]),
    onDiagrams: z.boolean(),
  }),
  /** imported files, in the order they were added */
  imports: z.array(importMetaSchema).max(MAX_IMPORTS),
  /** the site plan drawn in the Plan tab */
  plan: planSchema,
  /** massing scenarios, feasibility assumptions and site rules (the Massing tab, see lib/massing) */
  massing: massingSchema,
  /** site analysis diagrams in a circle around the centre */
  analysis: z.object({
    kind: z.enum(DIAGRAM_KINDS),
    /** the frame: a circle, or a square (radius = half its side) */
    shape: z.enum(["circle", "square"]),
    /** circle radius (or half the square's side) in metres; null = chosen from the area size */
    radius: z.number().min(MIN_RADIUS).max(MAX_SIDE_M / 2).nullable(),
    /** walking speed (km/h) and the minute bands */
    walkSpeed: z.number().min(2).max(8),
    /** minute bands; null = chosen from the radius */
    walkMinutes: z.array(z.number().int().min(1).max(60)).min(1).max(4).nullable(),
    /** shadows: a date (YYYY-MM-DD, null = the coming equinox or solstice), a time and lighter shadows 3 hours either side */
    shadowDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    shadowTime: z.string().regex(/^(noon|([01]\d|2[0-3]):[0-5]\d)$/),
    shadowExtra: z.boolean(),
    /** sun hours: the period averaged, the hours that count as "enough sun" and whether tree crowns shade */
    sunPeriod: z.enum(SUN_PERIODS),
    sunMin: z.number().min(0.5).max(12),
    sunTrees: z.boolean(),
    sketchView: z.enum(["nw", "ne", "se", "sw"]),
    /** wind rose: the months counted */
    windSeason: z.enum(["year", "djf", "mam", "jja", "son"]),
    /** the export: this diagram or a sheet of several */
    scope: z.enum(["one", "all"]),
    /** the diagrams on the sheet */
    sheetKinds: z.array(z.enum(DIAGRAM_KINDS)).min(1).max(DIAGRAM_KINDS.length),
    paper: z.enum(["A4", "A3", "A2", "A1"]),
    formats: z.array(z.enum(["pdf", "png", "jpg", "svg"])).min(1).max(4),
  }),
});
export type Settings = z.infer<typeof settingsSchema>;

export const sectionSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(24),
  a: lngLatSchema,
  b: lngLatSchema,
  /** buildings and trees this far behind the cut are drawn in elevation (metres) */
  depth: z.number().min(0).max(500),
  side: z.enum(["left", "right"]),
  exaggeration: z.number().min(1).max(10),
});
export type Section = z.infer<typeof sectionSchema>;

export const projectNameSchema = z.string().trim().min(1, "Give the project a name").max(100, "Use at most 100 characters");

export const projectInputSchema = z.object({
  name: projectNameSchema,
  description: z.string().trim().max(500).optional().default(""),
  area: areaSchema,
  settings: settingsSchema,
  sections: z.array(sectionSchema).max(MAX_SECTIONS),
});
export type ProjectInput = z.infer<typeof projectInputSchema>;

export const projectPatchSchema = z
  .object({
    name: projectNameSchema.optional(),
    description: z.string().trim().max(500).optional(),
    area: areaSchema.optional(),
    settings: settingsSchema.optional(),
    sections: z.array(sectionSchema).max(MAX_SECTIONS).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export const DEFAULT_SETTINGS: Settings = {
  layers: {
    contours: true,
    terrain: true,
    buildings: true,
    roads: true,
    railways: true,
    waterways: true,
    water: true,
    vegetation: true,
    trees: true,
    woodTrees: true,
    boundary: true,
  },
  contours: { interval: 1, indexEvery: 5, smoothing: 1, labels: true },
  terrain: { resolution: 5, exaggeration: 1, baseThickness: 10 },
  buildings: { defaultHeight: 7, levelHeight: 3, edits: {} },
  output: { crs: "local-sw", formats: ["dxf2d", "pdf"], paper: "A3", orientation: "auto", scale: null, upAxis: "z", printWidthMm: 200 },
  sun: {
    dates: [], time: "noon", view: "nw", paper: "A3", formats: ["pdf"],
    layers: { contours: true, roads: true, water: true, vegetation: true, buildings: true, trees: true, bridges: true },
  },
  parcel: {
    ring: null, source: null, kinds: null, setbacks: { front: 3, side: 3, rear: 3 }, preset: "generic",
    rules: { coverage: null, far: null, green: null, maxHeight: null, maxFloors: null }, units: "metric", onDiagrams: true,
  },
  imports: [],
  plan: DEFAULT_PLAN,
  massing: DEFAULT_MASSING,
  analysis: {
    kind: "figure", shape: "circle", radius: null, walkSpeed: 4.8, walkMinutes: null,
    shadowDate: null, shadowTime: "noon", shadowExtra: true, sunPeriod: "day", sunMin: 2, sunTrees: true, sketchView: "sw", windSeason: "year",
    scope: "one", sheetKinds: ["figure", "streets", "landuse", "heights", "walk", "noise", "shadow", "sketch"], paper: "A3", formats: ["pdf"],
  },
};

export const SUN_FORMATS = ["pdf", "png", "jpg", "svg"] as const;
export const SHEET_PAPERS = ["A4", "A3", "A2", "A1"] as const;
export const ANALYSIS_FORMATS = SUN_FORMATS;

/** Default circle radius for the analysis diagrams: a round number inside the area with room around it. */
export function defaultRadius(width: number, height: number): number {
  const max = maxRadius(width, height);
  const r = max * 0.8;
  const step = r > 2000 ? 250 : r > 600 ? 50 : 10;
  return Math.max(MIN_RADIUS, Math.min(max, Math.floor(r / step) * step));
}
/** Three walking bands that reach about the edge of the circle (streets wind, so a quarter longer). */
export function autoWalkMinutes(radius: number, speedKmh: number): number[] {
  const toEdge = (radius * 1.25) / ((speedKmh * 1000) / 60);
  const step = [1, 2, 3, 5, 10, 15, 20].find((s) => 3 * s >= toEdge * 0.9) ?? 20;
  return [step, 2 * step, 3 * step];
}
/** The largest circle that still has map data all round. */
export function maxRadius(width: number, height: number): number {
  return Math.max(MIN_RADIUS, Math.floor(Math.min(width, height) / 2));
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] };

/** Merge stored or partial settings over the defaults, then validate (invalid values fall back to defaults). */
export function normalizeSettings(input: unknown): Settings {
  const src = (input && typeof input === "object" ? input : {}) as DeepPartial<Settings>;
  const merged: Settings = {
    layers: { ...DEFAULT_SETTINGS.layers, ...(src.layers || {}) },
    contours: { ...DEFAULT_SETTINGS.contours, ...(src.contours || {}) },
    terrain: { ...DEFAULT_SETTINGS.terrain, ...(src.terrain || {}) },
    buildings: { ...DEFAULT_SETTINGS.buildings, ...(src.buildings || {}), edits: cleanEdits(src.buildings?.edits) },
    output: { ...DEFAULT_SETTINGS.output, ...(src.output || {}) } as Settings["output"],
    sun: { ...DEFAULT_SETTINGS.sun, ...(src.sun || {}), layers: { ...DEFAULT_SETTINGS.sun.layers, ...(src.sun?.layers || {}) } } as Settings["sun"],
    analysis: { ...DEFAULT_SETTINGS.analysis, ...(src.analysis || {}) } as Settings["analysis"],
    parcel: {
      ...DEFAULT_SETTINGS.parcel, ...(src.parcel || {}),
      setbacks: { ...DEFAULT_SETTINGS.parcel.setbacks, ...(src.parcel?.setbacks || {}) },
      rules: { ...DEFAULT_SETTINGS.parcel.rules, ...(src.parcel?.rules || {}) },
    } as Settings["parcel"],
    // one broken entry should not reset everything else
    imports: (Array.isArray(src.imports) ? src.imports : []).flatMap((m) => { const r = importMetaSchema.safeParse(m); return r.success ? [r.data] : []; }).slice(0, MAX_IMPORTS),
    plan: normalizePlan(src.plan),
    massing: normalizeMassing(src.massing),
  };
  const r = settingsSchema.safeParse(merged);
  return r.success ? r.data : DEFAULT_SETTINGS;
}

/** Contour interval that keeps the number of levels sensible for a given relief. */
export function suggestInterval(relief: number): number {
  const steps = [0.5, 1, 2, 5, 10, 20, 25, 50, 100];
  for (const s of steps) if (relief / s <= 120) return s;
  return 200;
}
