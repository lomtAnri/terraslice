import type { ParcelRules, RulePresetKey } from "../geo/parcel";
import type { Settings } from "../settings";
import type { Use } from "../plan/model";
import { checkRules, checkTargets, computeMetrics, type Compliance, type Metrics, type SiteInput, type TargetResult } from "./feasibility";
import type { MultiPoly, Ring } from "./geometry";
import { USE_LABEL, type Assumptions, type MassingRules, type Scenario, type UnitType } from "./model";
import { scenarioVolumes } from "./scenarios";
import type { Sheet, Cell } from "./xlsx";

/**
 * What the feasibility views, the spreadsheet, the PDF report and shared links show: one place
 * that turns the project settings into metrics, compliance and targets for every scenario.
 */

export interface ScenarioSummary {
  id: string;
  name: string;
  note: string;
  active: boolean;
  metrics: Metrics;
  compliance: Compliance;
  targets: TargetResult[];
  assumptions: Assumptions;
  mix: UnitType[];
}

export interface SiteContext {
  /** the parcel in plan metres with its buildable area, or null */
  parcel: SiteInput["parcel"];
  /** where the parcel came from (a file, drawn) */
  source: string | null;
  preset: RulePresetKey;
  parcelRules: ParcelRules;
}

export function summarize(settings: Settings, site: SiteContext): ScenarioSummary[] {
  const visible = new Set(settings.plan.layers.filter((l) => l.visible).map((l) => l.id));
  const shared = settings.plan.elements.filter((e) => visible.has(e.layer) && e.role !== "building");
  const zones = shared.filter((e) => e.role === "zone");
  return settings.massing.scenarios.map((s) => summarizeOne(s, settings, site, [...shared, ...scenarioVolumes(settings, s.id)], zones));
}

function summarizeOne(s: Scenario, settings: Settings, site: SiteContext, elements: SiteInput["elements"], zones: SiteInput["elements"]): ScenarioSummary {
  const metrics = computeMetrics({ parcel: site.parcel, elements, assumptions: s.assumptions, mix: s.mix });
  const compliance = checkRules({ metrics, parcel: site.parcel, parcelRules: site.parcelRules, preset: site.preset, rules: settings.massing.rules, zones });
  return { id: s.id, name: s.name, note: s.note, active: s.id === settings.massing.active, metrics, compliance, targets: checkTargets(metrics, s.targets), assumptions: s.assumptions, mix: s.mix };
}

export type RowFormat = "int" | "m2" | "m3" | "m" | "pct" | "ratio" | "dec";
export interface CompareRow { id: string; label: string; format: RowFormat; get: (m: Metrics) => number | null; better?: "high" | "low" }

/** The rows of the side-by-side comparison, the summary sheet and the report. */
export const COMPARE_ROWS: CompareRow[] = [
  { id: "gfa", label: "Gross floor area", format: "m2", get: (m) => m.gfa, better: "high" },
  { id: "net", label: "Net area", format: "m2", get: (m) => m.net, better: "high" },
  { id: "far", label: "Floor area ratio", format: "ratio", get: (m) => m.far },
  { id: "coverage", label: "Site coverage", format: "pct", get: (m) => m.coverage },
  { id: "footprint", label: "Built footprint", format: "m2", get: (m) => m.footprint },
  { id: "open", label: "Open space", format: "m2", get: (m) => m.openSpace, better: "high" },
  { id: "units", label: "Dwellings", format: "int", get: (m) => m.units, better: "high" },
  { id: "density", label: "Dwellings per hectare", format: "dec", get: (m) => m.density },
  { id: "res", label: "Residential floor area", format: "m2", get: (m) => m.resGfa },
  { id: "nonres", label: "Non-residential floor area", format: "m2", get: (m) => m.nonResGfa },
  { id: "volume", label: "Building volume", format: "m3", get: (m) => m.volume },
  { id: "buildings", label: "Buildings", format: "int", get: (m) => m.buildings },
  { id: "avgh", label: "Average height", format: "m", get: (m) => m.avgHeight },
  { id: "maxh", label: "Tallest point", format: "m", get: (m) => m.maxHeight },
  { id: "levels", label: "Most storeys", format: "int", get: (m) => m.maxLevels },
  { id: "preq", label: "Parking required", format: "int", get: (m) => m.parkingRequired },
  { id: "pprov", label: "Parking provided", format: "int", get: (m) => m.parkingProvided, better: "high" },
];

export function fmtValue(v: number | null, f: RowFormat): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const n = (x: number, d: number) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  switch (f) {
    case "int": return n(Math.round(v), 0);
    case "m2": return `${n(Math.round(v), 0)} m²`;
    case "m3": return `${n(Math.round(v), 0)} m³`;
    case "m": return `${n(v, 1)} m`;
    case "pct": return `${n(v * 100, 1)} %`;
    case "ratio": return n(v, 2);
    case "dec": return n(v, 1);
  }
}

export interface ReportData {
  project: string;
  place: string | null;
  date: Date;
  site: SiteContext & { buildableArea: number | null };
  rules: MassingRules;
  scenarios: ScenarioSummary[];
  /** the coordinate system note: where the plan's 0,0 is */
  origin: [number, number] | null;
}

const xl = (v: number | null, f: RowFormat): Cell => (v === null || !Number.isFinite(v) ? "—" : f === "pct" ? { v, s: "pct" } : f === "int" ? { v: Math.round(v), s: "int" } : f === "m2" || f === "m3" ? { v: Math.round(v), s: "int" } : { v: Math.round(v * 100) / 100, s: "dec" });
const unitOf: Record<RowFormat, string> = { int: "", m2: "m²", m3: "m³", m: "m", pct: "%", ratio: "", dec: "" };

/** The spreadsheet: summary, buildings, floors, dwellings, rules, scenarios and assumptions. */
export function buildWorkbook(d: ReportData): Sheet[] {
  const cur = d.scenarios.find((s) => s.active) ?? d.scenarios[0];
  const M = cur.metrics;
  const sheets: Sheet[] = [];
  sheets.push({
    name: "Summary", widths: [34, 18, 10, 60],
    rows: [
      ["Item", "Value", "Unit", "Note"],
      ["Project", d.project, "", d.place ?? ""],
      ["Scenario", cur.name, "", cur.note],
      ["Date", d.date.toISOString().slice(0, 10), "", "Generated with TOPOLUMA"],
      ["Parcel area", d.site.parcel ? { v: Math.round(d.site.parcel.area), s: "int" } : "—", "m²", d.site.source ?? (d.site.parcel ? "" : "No parcel drawn")],
      ["Buildable area after setbacks", d.site.buildableArea !== null ? { v: Math.round(d.site.buildableArea), s: "int" } : "—", "m²", ""],
      ...COMPARE_ROWS.map((r): Cell[] => [r.label, xl(r.get(M), r.format), unitOf[r.format], ""]),
      [],
      [{ v: "All figures are early-stage estimates from the drawn massing and the assumptions; they are not survey, legal or planning-approved quantities. Planning values are the ones entered by the user, not official zoning data.", s: "text" }],
    ],
  });
  const vols = M.volumes;
  const last = vols.length + 1;
  sheets.push({
    name: "Buildings", widths: [10, 30, 14, 14, 8, 10, 10, 10, 10, 14, 16, 18, 14, 14],
    rows: [
      ["Building", "Volume", "Use", "Footprint (m²)", "Floors", "Floor-to-floor (m)", "Base (m)", "Height (m)", "Top (m)", "GFA (m²)", "Residential GFA (m²)", "Non-residential GFA (m²)", "Net area (m²)", "Volume (m³)"],
      ...vols.map((v): Cell[] => [`B${v.building + 1}`, v.name, USE_LABEL[v.use], { v: v.area, s: "dec" }, v.floors, { v: v.ftf, s: "dec" }, { v: v.base, s: "dec" }, { v: v.height, s: "dec" }, { v: v.top, s: "dec" }, { v: v.gfa, s: "dec" }, { v: v.resGfa, s: "dec" }, { v: v.nonResGfa, s: "dec" }, { v: v.net, s: "dec" }, { v: v.volume, s: "dec" }]),
      ...(vols.length ? [[{ v: "Total", s: "bold" }, "", "", { v: vols.reduce((s, v) => s + v.area, 0), f: `SUM(D2:D${last})`, s: "boldDec" }, { v: vols.reduce((s, v) => s + v.floors, 0), f: `SUM(E2:E${last})`, s: "boldInt" }, "", "", "", "",
        ...(["J", "K", "L", "M", "N"] as const).map((c, i): Cell => ({ v: vols.reduce((s, v) => s + [v.gfa, v.resGfa, v.nonResGfa, v.net, v.volume][i], 0), f: `SUM(${c}2:${c}${last})`, s: "boldDec" }))] as Cell[]] : []),
    ],
  });
  const mixNames = cur.mix.map((u) => u.name);
  sheets.push({
    name: "Floors", widths: [10, 30, 8, 12, 18, 12, 12, ...mixNames.map(() => 12), 10],
    rows: [
      ["Building", "Volume", "Level", "Elevation (m)", "Use", "Gross (m²)", "Net (m²)", ...mixNames, "Dwellings"],
      ...M.floors.map((f): Cell[] => [f.building, f.volume, f.level, { v: f.elevation, s: "dec" }, f.use, { v: f.gross, s: "dec" }, { v: f.net, s: "dec" }, ...f.units, f.units.reduce((s, c) => s + c, 0)]),
    ],
  });
  const ul = cur.mix.length + 1;
  sheets.push({
    name: "Dwellings", widths: [22, 16, 12, 12, 18],
    rows: [
      ["Type", "Average area (m²)", "Mix share", "Count", "Net area (m²)"],
      ...cur.mix.map((u, i): Cell[] => [u.name, { v: u.area, s: "dec" }, { v: u.share / Math.max(1e-9, cur.mix.reduce((s, x) => s + x.share, 0)), s: "pct" }, M.unitsByType[i], { v: M.unitsByType[i] * u.area, f: `B${i + 2}*D${i + 2}`, s: "dec" }]),
      [{ v: "Total", s: "bold" }, "", "", { v: M.units, f: `SUM(D2:D${ul})`, s: "boldInt" }, { v: M.unitArea, f: `SUM(E2:E${ul})`, s: "boldDec" }],
    ],
  });
  sheets.push({
    name: "Rules", widths: [30, 10, 24, 24, 70],
    rows: [["Rule", "Status", "Value", "Limit", "Detail"], ...cur.compliance.results.map((r): Cell[] => [r.label, r.status === "ok" ? "Meets" : r.status === "fail" ? "Breaks" : r.status === "warn" ? "Check" : "Not checked", r.value, r.limit, r.detail ?? ""]),
      ...cur.targets.map((t): Cell[] => [`Target: ${t.label}`, t.met ? "Met" : "Not met", { v: t.value, s: "dec" }, { v: t.target, s: "dec" }, ""])],
  });
  sheets.push({
    name: "Scenarios", widths: [30, ...d.scenarios.map(() => 18)],
    rows: [
      ["Metric", ...d.scenarios.map((s) => (s.active ? `${s.name} (active)` : s.name))],
      ...COMPARE_ROWS.map((r): Cell[] => [`${r.label}${unitOf[r.format] && r.format !== "pct" ? ` (${unitOf[r.format]})` : ""}`, ...d.scenarios.map((s) => xl(r.get(s.metrics), r.format))]),
      ["Rules broken", ...d.scenarios.map((s) => s.compliance.fails)],
      ["Targets met", ...d.scenarios.map((s) => (s.targets.length ? `${s.targets.filter((t) => t.met).length} of ${s.targets.length}` : "—"))],
    ],
  });
  const A = cur.assumptions;
  const uses = Object.keys(A.ftf) as Use[];
  sheets.push({
    name: "Assumptions", widths: [40, 14, 50],
    rows: [
      ["Assumption", "Value", "Note"],
      ...uses.map((u): Cell[] => [`Floor-to-floor height, ${USE_LABEL[u].toLowerCase()} (m)`, { v: A.ftf[u], s: "dec" }, "Used where a volume has none of its own"]),
      ...uses.map((u): Cell[] => [`Efficiency (net ÷ gross), ${USE_LABEL[u].toLowerCase()}`, { v: A.efficiency[u], s: "pct" }, ""]),
      ["Parking spaces per dwelling", { v: A.parkingPerUnit, s: "dec" }, ""],
      ["Parking spaces per 100 m² non-residential", { v: A.parkingPer100, s: "dec" }, ""],
      ["Gross area per space in parking volumes (m²)", { v: A.areaPerSpace, s: "dec" }, ""],
      ["Parking floors count in FAR", A.parkingInFar ? "Yes" : "No", ""],
      ["Hipped roof pitch (degrees)", { v: A.roofPitch, s: "dec" }, ""],
      ["Minimum separation (m)", d.rules.minSeparation ?? "—", "Site rule entered by the user"],
      ["Largest building footprint (m²)", d.rules.maxFootprint ?? "—", "Site rule entered by the user"],
      ["Most dwellings per hectare", d.rules.maxDensity ?? "—", "Site rule entered by the user"],
    ],
  });
  return sheets;
}

export type { MultiPoly, Ring };
