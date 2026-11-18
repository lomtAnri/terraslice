import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { strFromU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import rhino3dm from "rhino3dm";
import { beforeAll, describe, expect, it } from "vitest";
import * as WebIFC from "web-ifc";
import * as schema from "@/lib/db/schema";
import { exportScene, type ExportContext } from "@/lib/export";
import { setFontLoader } from "@/lib/export/fonts";
import { Projector } from "@/lib/geo/projection";
import { buildScene, heightSampler } from "@/lib/geo/scene";
import type { XY } from "@/lib/geo/types";
import { buildReport } from "@/lib/massing/report";
import { build3dm } from "@/lib/massing/rhino";
import { buildSnapshot, shareSnapshotSchema, type ShareSnapshot } from "@/lib/massing/share";
import { buildWorkbook, summarize, type ReportData, type SiteContext } from "@/lib/massing/summary";
import { colName, writeXlsx } from "@/lib/massing/xlsx";
import { addScenario } from "@/lib/massing/scenarios";
import { DEFAULT_LAYERS, makeElement, type PlanElement } from "@/lib/plan/model";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { AREA, syntheticFeatures, syntheticGrid } from "./helpers";

setFontLoader(async (f) => new Uint8Array(readFileSync(path.resolve("public/fonts", f))));

const layer = DEFAULT_LAYERS[0];
const box = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const building = (pts: XY[], extra: Partial<PlanElement> = {}) => makeElement("polygon", layer, pts, { role: "building", ...extra });
const podium = building(box(-30, -20, 30, 20), { floors: 2, ftf: 4.5, height: 9, use: "retail", roof: "flat", text: "Podium" });
const tower = building(box(-10, -10, 10, 10), { floors: 12, height: 36, base: 9, roof: "flat", text: "Tower" });
const villa = building(box(60, 40, 74, 51), { floors: 2, height: 6, roof: "hip", text: "Villa" });
const zone = makeElement("polygon", layer, box(80, -60, 120, -20), { role: "zone", zone: "nobuild", text: "Stream buffer" });
const settings: Settings = {
  ...DEFAULT_SETTINGS,
  terrain: { ...DEFAULT_SETTINGS.terrain, resolution: 10 },
  output: { ...DEFAULT_SETTINGS.output, crs: "local-center" },
  parcel: { ...DEFAULT_SETTINGS.parcel, rules: { coverage: 0.4, far: 2, green: null, maxHeight: 40, maxFloors: 12 } },
  plan: { ...DEFAULT_SETTINGS.plan, origin: AREA.center, elements: [podium, tower, villa, zone] },
};
const parcelRing = box(-60, -60, 100, 70);
const site: SiteContext & { buildableArea: number | null } = { parcel: { ring: parcelRing, area: 160 * 130, buildable: [[box(-55, -55, 95, 65)]] }, source: "Drawn on the map", preset: "generic", parcelRules: settings.parcel.rules, buildableArea: 150 * 120 };
const data = (s: Settings = settings): ReportData => ({ project: "Saburtalo test site", place: "Tbilisi", date: new Date("2026-11-17T10:00:00Z"), site, rules: s.massing.rules, scenarios: summarize(s, site), origin: AREA.center });

describe("spreadsheet export", () => {
  it("names columns like Excel", () => {
    expect([0, 25, 26, 27, 701, 702].map(colName)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });
  it("writes a valid workbook with every sheet, numbers and formulas", () => {
    const bytes = writeXlsx(buildWorkbook(data()), { title: "Test", now: new Date("2026-11-17T10:00:00Z") });
    const files = unzipSync(bytes);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet7.xml", "docProps/core.xml"]));
    const wb = strFromU8(files["xl/workbook.xml"]);
    for (const n of ["Summary", "Buildings", "Floors", "Dwellings", "Rules", "Scenarios", "Assumptions"]) expect(wb).toContain(`name="${n}"`);
    const buildings = strFromU8(files["xl/worksheets/sheet2.xml"]);
    // three volumes and a total row whose formula carries its value
    expect(buildings.match(/<row /g)).toHaveLength(5);
    expect(buildings).toContain("<f>SUM(J2:J4)</f><v>");
    const gfa = 2400 * 2 + 400 * 12 + 154 * 2;
    expect(buildings).toContain(`<f>SUM(J2:J4)</f><v>${gfa}</v>`);
    // every part is well-formed XML
    for (const [name, b] of Object.entries(files)) if (name.endsWith(".xml") || name.endsWith(".rels")) expect(() => new DOMParserLike(strFromU8(b))).not.toThrow();
  });
  it("opens in an independent reader (openpyxl) with formulas and cached values", () => {
    let ok = true;
    try { execFileSync("python3", ["-c", "import openpyxl"], { stdio: "ignore" }); } catch { ok = false; }
    if (!ok) { if (process.env.CI) throw new Error("Install python3 with openpyxl to validate the spreadsheet"); return; }
    const file = path.join(mkdtempSync(path.join(tmpdir(), "xlsx-")), "t.xlsx");
    writeFileSync(file, writeXlsx(buildWorkbook(data())));
    const out = execFileSync("python3", ["-c", [
      "import json, sys, openpyxl",
      "f = sys.argv[1]",
      "wb = openpyxl.load_workbook(f); v = openpyxl.load_workbook(f, data_only=True)",
      "print(json.dumps({'sheets': wb.sheetnames, 'formula': wb['Buildings']['J5'].value, 'cached': v['Buildings']['J5'].value, 'project': wb['Summary']['B2'].value}))",
    ].join("\n"), file], { encoding: "utf8" });
    const r = JSON.parse(out) as { sheets: string[]; formula: string; cached: number; project: string };
    expect(r.sheets).toEqual(["Summary", "Buildings", "Floors", "Dwellings", "Rules", "Scenarios", "Assumptions"]);
    expect(r.formula).toBe("=SUM(J2:J4)");
    expect(r.cached).toBe(2400 * 2 + 400 * 12 + 154 * 2);
    expect(r.project).toBe("Saburtalo test site");
  });
  it("escapes text and drops characters XML cannot hold", () => {
    const bytes = writeXlsx([{ name: "A/B:C", rows: [["x"], ["<tag> & \"q\"\u0001"]] }]);
    const s1 = strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]);
    expect(s1).toContain("&lt;tag&gt; &amp; &quot;q&quot;</t>");
    expect(strFromU8(unzipSync(bytes)["xl/workbook.xml"])).toContain('name="A B C"');
  });
});

/** A tiny well-formedness check: balanced tags, no stray ampersands. */
class DOMParserLike {
  constructor(xml: string) {
    if (/&(?!(amp|lt|gt|quot|apos|#\d+);)/.test(xml)) throw new Error("bad entity");
    const stack: string[] = [];
    for (const m of xml.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g)) {
      if (m[0].startsWith("<?")) continue;
      if (m[1]) { if (stack.pop() !== m[2]) throw new Error(`unbalanced ${m[2]}`); }
      else if (!m[4]) stack.push(m[2]);
    }
    if (stack.length) throw new Error(`unclosed ${stack.join(",")}`);
  }
}

describe("feasibility report", () => {
  it("makes a PDF with the chosen sections", async () => {
    const all = await buildReport(data(), { sections: ["summary", "site", "plan", "buildings", "floors", "units", "rules", "scenarios", "assumptions"], paper: "A4", zones: [{ ring: zone.pts, kind: "nobuild", label: "Stream buffer" }] });
    const doc = await PDFDocument.load(all);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(doc.getTitle()).toBe("Saburtalo test site — feasibility");
    const one = await PDFDocument.load(await buildReport(data(), { sections: ["summary"], paper: "A3", zones: [] }));
    expect(one.getPageCount()).toBe(1);
    expect(one.getPage(0).getSize().width).toBeCloseTo(297 * 72 / 25.4, 1);
  });
});

describe("Rhino export", () => {
  it("writes a real .3dm that rhino3dm reads back with layers, names and solids", async () => {
    const rh = await rhino3dm();
    const vols = summarize(settings, site)[0].metrics.volumes;
    const bytes = build3dm(rh, { title: "Test", roofPitch: 30, parcel: parcelRing, zones: [{ ring: zone.pts, label: "Stream buffer" }], notes: "test", volumes: vols.map((v) => ({ name: v.name, use: v.use, ring: v.ring, z0: v.base, height: v.height, roof: v.roof, floors: v.floors })) });
    // the file starts with the openNURBS signature
    expect(new TextDecoder().decode(bytes.slice(0, 24))).toContain("3D Geometry File Format");
    // version 7, so Rhino 7 opens it as well as Rhino 8
    expect(new TextDecoder().decode(bytes.slice(24, 32)).trim()).toBe("70");
    const doc = rh.File3dm.fromByteArray(bytes);
    const objects = doc.objects();
    expect(objects.count).toBe(5);
    const names: string[] = [];
    for (let i = 0; i < objects.count; i++) names.push(objects.get(i).attributes().name);
    expect(names).toEqual(expect.arrayContaining(["Podium · 2 floors", "Tower · 12 floors", "Villa · 2 floors", "Parcel", "Stream buffer"]));
    const layers: string[] = [];
    for (let i = 0; i < doc.layers().count; i++) layers.push(doc.layers().get(i).name);
    expect(layers).toEqual(expect.arrayContaining(["Massing::Retail", "Massing::Residential", "Site::Parcel", "Site::Zones"]));
    expect(doc.settings().modelUnitSystem).toBe(rh.UnitSystem.Meters);
    // the tower stands on the podium: 9 m up, 36 m tall
    for (let i = 0; i < objects.count; i++) {
      const o = objects.get(i);
      if (o.attributes().name !== "Tower · 12 floors") continue;
      const bb = (o.geometry() as unknown as { getBoundingBox(): { min: number[]; max: number[] } }).getBoundingBox();
      expect(bb.min[2]).toBeCloseTo(9, 6);
      expect(bb.max[2]).toBeCloseTo(45, 6);
    }
  });
});

describe("share snapshot", () => {
  it("holds only what was chosen, and validates", () => {
    const s = addScenario(settings, "Scenario B", true)!.settings;
    const sums = summarize(s, site);
    const proj = new Projector({ center: AREA.center, width: 100, height: 100 });
    const snap = buildSnapshot({ title: "  Option study ", scenarios: [sums[1].id], metrics: false, rules: true, place: "Tbilisi", summaries: sums, toLL: (p) => proj.toLngLat(p[0], p[1]), parcel: parcelRing, zones: [], now: new Date("2026-11-17T10:00:00Z") });
    expect(shareSnapshotSchema.safeParse(snap).success).toBe(true);
    expect(snap.title).toBe("Option study");
    expect(snap.scenarios).toHaveLength(1);
    expect(snap.scenarios[0].name).toBe("Scenario B");
    expect(snap.scenarios[0].metrics).toBeNull();
    expect(snap.scenarios[0].rules?.length).toBeGreaterThan(0);
    expect(snap.scenarios[0].volumes).toHaveLength(3);
    const json = JSON.stringify(snap);
    // nothing of the project beyond the chosen scenario: no ids, files, users or settings
    for (const banned of [podium.id, "imports", "userId", "projectId", "email", "settings", "assumptions"]) expect(json).not.toContain(banned);
    expect(shareSnapshotSchema.safeParse({ ...snap, scenarios: [] }).success).toBe(false);
    expect(shareSnapshotSchema.safeParse({ ...snap, extra: { secret: 1 } }).data).not.toHaveProperty("extra");
  });
});

describe("share links on a real database", () => {
  let shares: typeof import("@/lib/server/shares");
  let alice: string, bob: string, project: string, bobsProject: string;
  const snap = (): ShareSnapshot => ({ v: 1, title: "Study", place: null, createdAt: "2026-11-17T10:00:00.000Z", center: [44.8, 41.7], parcel: null, zones: [], showMetrics: false, showRules: false, scenarios: [{ name: "A", note: "", volumes: [{ name: "B1", use: "residential", base: 0, top: 9, floors: 3, ring: [[44.8, 41.7], [44.8001, 41.7], [44.8001, 41.7001]] }], metrics: null, rules: null }] });

  beforeAll(async () => {
    const client = new PGlite();
    const d = drizzle(client, { schema });
    await migrate(d, { migrationsFolder: "./drizzle" });
    (globalThis as unknown as { __tsDb?: unknown }).__tsDb = d;
    shares = await import("@/lib/server/shares");
    const [a, b] = await d.insert(schema.users).values([{ email: "a@example.com", name: "A", passwordHash: "x" }, { email: "b@example.com", name: "B", passwordHash: "x" }]).returning();
    alice = a.id; bob = b.id;
    const proj = { area: { center: [44.8, 41.7] as [number, number], width: 500, height: 500 }, areaKm2: 0.25, settings: DEFAULT_SETTINGS };
    const [p, q] = await d.insert(schema.projects).values([{ ...proj, userId: alice, name: "Alice's site" }, { ...proj, userId: bob, name: "Bob's site" }]).returning();
    project = p.id; bobsProject = q.id;
  }, 60_000);

  it("stores only a hash of the token and opens the snapshot with the token", async () => {
    const { token, share } = await shares.createShare(alice, project, { snapshot: snap(), expiresInDays: 7 });
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(share.hint).toBe(token.slice(-4));
    const db = (globalThis as unknown as { __tsDb: ReturnType<typeof drizzle> }).__tsDb;
    const rows = await db.select().from(schema.shareLinks);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows[0].tokenHash).toBe(shares.hashToken(token));
    const opened = await shares.openShare(token);
    expect(opened?.title).toBe("Study");
    expect(JSON.stringify(opened)).not.toContain(alice);
    expect(JSON.stringify(opened)).not.toContain(project);
    expect((await shares.listShares(project))[0].views).toBe(1);
  });

  it("refuses wrong, revoked and expired tokens", async () => {
    expect(await shares.openShare("not-a-token")).toBeNull();
    expect(await shares.openShare("A".repeat(43))).toBeNull();
    const { token, share } = await shares.createShare(alice, project, { snapshot: snap(), expiresInDays: null });
    await shares.revokeShare(project, share.id);
    expect(await shares.openShare(token)).toBeNull();
    const later = await shares.createShare(alice, project, { snapshot: snap(), expiresInDays: 1 });
    expect(await shares.openShare(later.token, new Date(Date.now() + 2 * 86_400_000))).toBeNull();
    expect(await shares.openShare(later.token)).not.toBeNull();
  });

  it("keeps links to their own project", async () => {
    const { share } = await shares.createShare(alice, project, { snapshot: snap(), expiresInDays: null });
    await expect(shares.revokeShare(bobsProject, share.id)).rejects.toMatchObject({ status: 404 });
    await expect(shares.deleteShare(bobsProject, share.id)).rejects.toMatchObject({ status: 404 });
    expect((await shares.listShares(bobsProject))).toHaveLength(0);
    await shares.deleteShare(project, share.id);
    expect((await shares.listShares(project)).some((s) => s.id === share.id)).toBe(false);
    void bob;
  });

  it("rejects snapshots that carry anything else or too much", async () => {
    await expect(shares.createShare(alice, project, { snapshot: { ...snap(), v: 2 }, expiresInDays: null })).rejects.toMatchObject({ status: 400 });
    await expect(shares.createShare(alice, project, { snapshot: { ...snap(), scenarios: Array(7).fill(snap().scenarios[0]) }, expiresInDays: null })).rejects.toMatchObject({ status: 400 });
    const { token } = await shares.createShare(alice, project, { snapshot: { ...snap(), secret: "x" }, expiresInDays: null });
    expect(JSON.stringify(await shares.openShare(token))).not.toContain("secret");
  });
});

describe("site exports with massing", () => {
  it("adds the proposed volumes to DXF, OBJ, STL, IFC and GeoJSON", async () => {
    const grid = syntheticGrid();
    const scene = buildScene(AREA, grid, syntheticFeatures(), settings);
    const proj = new Projector(AREA);
    const ctx: ExportContext = { title: "Massing site", scene, proj, settings, heightAt: heightSampler(grid, proj), now: new Date("2026-11-17T12:00:00Z") };
    const files = await exportScene(ctx, ["dxf2d", "dxf3d", "obj", "stl", "ifc", "geojson"]);
    const text = (suffix: string) => new TextDecoder().decode(files.find((f) => f.name.endsWith(suffix))!.data);
    expect(text("_plan.dxf")).toContain("PROPOSED_MASSING");
    expect(text("_3d.dxf")).toContain("PROPOSED_MASSING_3D");
    expect(text("_model.obj")).toContain("o proposed_massing");
    const gj = JSON.parse(text("_layers.geojson")) as { features: { properties: Record<string, unknown> }[] };
    const mine = gj.features.filter((f) => f.properties.layer === "proposed_massing");
    expect(mine.map((f) => f.properties.name).sort()).toEqual(["Podium", "Tower", "Villa"]);
    expect(mine.find((f) => f.properties.name === "Tower")!.properties.base_m).toBe(9);
    const api = new WebIFC.IfcAPI();
    await api.Init();
    const id = api.OpenModel(files.find((f) => f.name.endsWith(".ifc"))!.data);
    const proxies = api.GetLineIDsWithType(id, WebIFC.IFCBUILDINGELEMENTPROXY);
    let proposed = 0;
    for (let i = 0; i < proxies.size(); i++) if (api.GetLine(id, proxies.get(i)).ObjectType?.value === "Proposed massing") proposed++;
    expect(proposed).toBe(3);
    api.CloseModel(id);
    // without anything drawn, nothing is added
    const plain = await exportScene({ ...ctx, settings: DEFAULT_SETTINGS }, ["geojson"]);
    expect(new TextDecoder().decode(plain[0].data)).not.toContain("proposed_massing");
  }, 120_000);
});
