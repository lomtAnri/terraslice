import { PDFDocument, rgb, type PDFPage } from "pdf-lib";
import { drawRuns, embedFonts, textWidth, type PdfFonts } from "../export/fonts";
import { RULE_PRESETS } from "../geo/parcel";
import type { XY } from "../geo/types";
import { USES } from "../plan/model";
import { cleanRing } from "./geometry";
import { USE_COLOR, USE_LABEL, type ReportSection } from "./model";
import { COMPARE_ROWS, fmtValue, type ReportData } from "./summary";

/**
 * The feasibility report as a PDF: the sections the user picked, from the same numbers as the
 * Feasibility panel and the spreadsheet. Text is real, selectable text; the plan is vector.
 */

export interface ReportOptions {
  sections: ReportSection[];
  paper: "A4" | "A3";
  /** zones drawn on the plan, in plan metres */
  zones: { ring: XY[]; kind: string; label: string }[];
  /** a rendered view (PNG) to put on the first page */
  image?: { png: Uint8Array; caption: string } | null;
}

const MM = 72 / 25.4;
const PAPER = { A4: [210, 297], A3: [297, 420] } as const;
const INK = "#1d1f23", MUTED = "#6b6f76", LINE = "#d9d6cf", ACCENT = "#2f6f4f";
const hex = (h: string) => { const v = parseInt(h.slice(1), 16); return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255); };

class Writer {
  page!: PDFPage;
  y = 0;
  n = 0;
  readonly W: number;
  readonly H: number;
  readonly m = 16 * MM;
  constructor(readonly doc: PDFDocument, readonly f: PdfFonts, paper: "A4" | "A3", readonly title: string, readonly date: string) {
    [this.W, this.H] = [PAPER[paper][0] * MM, PAPER[paper][1] * MM];
    this.newPage();
  }
  get width() { return this.W - 2 * this.m; }
  newPage() {
    this.page = this.doc.addPage([this.W, this.H]);
    this.n++;
    this.y = this.H - this.m;
    drawRuns(this.page, this.f, this.title, { x: this.m, y: this.H - this.m * 0.6, sizePt: 7.5, color: MUTED });
    const right = `TOPOLUMA feasibility report · ${this.date}`;
    drawRuns(this.page, this.f, right, { x: this.W - this.m - textWidth(this.f, right, 7.5), y: this.H - this.m * 0.6, sizePt: 7.5, color: MUTED });
    const foot = `Page ${this.n} · Early-stage estimates from the drawn massing and stated assumptions — not survey, legal or approved planning quantities.`;
    drawRuns(this.page, this.f, foot, { x: this.m, y: this.m * 0.5, sizePt: 7, color: MUTED });
  }
  need(h: number) { if (this.y - h < this.m) this.newPage(); }
  heading(t: string) {
    this.need(40);
    this.y -= 18;
    drawRuns(this.page, this.f, t, { x: this.m, y: this.y, sizePt: 14, bold: true, color: INK });
    this.y -= 8;
    this.page.drawLine({ start: { x: this.m, y: this.y }, end: { x: this.W - this.m, y: this.y }, thickness: 0.6, color: hex(ACCENT) });
    this.y -= 12;
  }
  wrap(t: string, size: number, width: number, bold = false): string[] {
    const out: string[] = [];
    for (const para of t.split("\n")) {
      let line = "";
      for (const w of para.split(/\s+/)) {
        const next = line ? `${line} ${w}` : w;
        if (textWidth(this.f, next, size, bold) > width && line) { out.push(line); line = w; } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  text(t: string, o: { size?: number; color?: string; bold?: boolean; gap?: number } = {}) {
    const size = o.size ?? 9.5;
    for (const line of this.wrap(t, size, this.width, o.bold)) {
      this.need(size * 1.45);
      this.y -= size * 1.45;
      drawRuns(this.page, this.f, line, { x: this.m, y: this.y, sizePt: size, color: o.color ?? INK, bold: o.bold });
    }
    this.y -= o.gap ?? 4;
  }
  /** A table with a header row, repeated on new pages; columns as shares of the width. */
  table(head: string[], rows: string[][], shares: number[], o: { size?: number; align?: ("l" | "r")[]; tone?: (r: number, c: number) => string | null; bold?: (r: number) => boolean } = {}) {
    const size = o.size ?? 8.5, rh = size * 1.75;
    const total = shares.reduce((s, v) => s + v, 0);
    const xs: number[] = [];
    let x = this.m;
    for (const s of shares) { xs.push(x); x += (s / total) * this.width; }
    const ws = shares.map((s) => (s / total) * this.width);
    const fit = (t: string, w: number, bold: boolean) => { let s = t; while (s.length > 1 && textWidth(this.f, s, size, bold) > w - 6) s = s.slice(0, -2) + "…"; return s; };
    const row = (cells: string[], header: boolean, r: number) => {
      this.need(rh + (header ? 0 : 2));
      if (header) this.page.drawRectangle({ x: this.m, y: this.y - rh, width: this.width, height: rh, color: hex("#efede8") });
      const bold = header || !!o.bold?.(r);
      cells.forEach((c, i) => {
        const t = fit(c, ws[i], bold);
        const right = (o.align?.[i] ?? (i === 0 ? "l" : "r")) === "r";
        const tw = textWidth(this.f, t, size, bold);
        drawRuns(this.page, this.f, t, { x: right ? xs[i] + ws[i] - 3 - tw : xs[i] + 3, y: this.y - rh + size * 0.55, sizePt: size, bold, color: header ? INK : o.tone?.(r, i) ?? INK });
      });
      this.y -= rh;
      this.page.drawLine({ start: { x: this.m, y: this.y }, end: { x: this.W - this.m, y: this.y }, thickness: 0.3, color: hex(LINE) });
    };
    row(head, true, -1);
    rows.forEach((r, i) => {
      if (this.y - rh < this.m) { this.newPage(); row(head, true, -1); }
      row(r, false, i);
    });
    this.y -= 10;
  }
}

/** The plan of the scenario: parcel, buildable area, zones and volumes coloured by use. */
function drawPlan(w: Writer, d: ReportData, o: ReportOptions) {
  const cur = d.scenarios.find((s) => s.active) ?? d.scenarios[0];
  const pts: XY[] = [...(d.site.parcel?.ring ?? []), ...cur.metrics.volumes.flatMap((v) => v.ring), ...o.zones.flatMap((z) => z.ring)];
  if (!pts.length) { w.text("Nothing drawn yet.", { color: MUTED }); return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const boxW = w.width, boxH = Math.min(w.width * 0.8, w.y - w.m - 30);
  if (boxH < 120) { w.newPage(); return drawPlan(w, d, o); }
  const span = Math.max(x1 - x0, y1 - y0, 1);
  // a round scale that fits: 1:100, 1:200, 1:250, 1:500, …
  const fitScale = Math.max((x1 - x0) / (boxW / MM / 1000), (y1 - y0) / (boxH / MM / 1000), 1);
  const scale = [100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000, 10000, 20000, 50000].find((s) => s >= fitScale * 1.08) ?? Math.ceil(fitScale * 1.08);
  const k = (1000 * MM) / scale; // points per metre
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const ox = w.m + boxW / 2, oy = w.y - boxH / 2;
  const P = ([x, y]: XY) => ({ x: ox + (x - cx) * k, y: oy + (y - cy) * k });
  const poly = (r: XY[], fill: string | null, stroke: string, width: number, dash?: number[], opacity = 1) => {
    if (r.length < 3) return;
    const path = r.map((p, i) => { const q = P(p); return `${i ? "L" : "M"}${q.x.toFixed(2)} ${(w.H - q.y).toFixed(2)}`; }).join(" ") + " Z";
    w.page.drawSvgPath(path, { x: 0, y: w.H, color: fill ? hex(fill) : undefined, opacity: fill ? opacity : undefined, borderColor: hex(stroke), borderWidth: width, borderDashArray: dash });
  };
  w.page.drawRectangle({ x: w.m, y: w.y - boxH, width: boxW, height: boxH, borderColor: hex(LINE), borderWidth: 0.5 });
  if (d.site.parcel) {
    poly(cleanRing(d.site.parcel.ring), "#fbe9e3", "#e5532a", 1.2, undefined, 0.6);
    for (const p of d.site.parcel.buildable ?? []) for (const r of p) poly(r, null, "#2f9e44", 0.8, [3, 2]);
  }
  for (const z of o.zones) poly(cleanRing(z.ring), z.kind === "height" ? "#fde68a" : "#fecaca", z.kind === "height" ? "#d97706" : "#e5484d", 0.7, [2, 2], 0.6);
  // lower volumes first, so towers draw over their podiums
  const vols = [...cur.metrics.volumes].sort((a, b) => a.base - b.base || a.top - b.top);
  for (const v of vols) poly(v.ring, USE_COLOR[v.use], "#30343a", 0.6, undefined, 0.92);
  for (const v of vols) {
    const c = v.ring.reduce((s, p) => [s[0] + p[0] / v.ring.length, s[1] + p[1] / v.ring.length], [0, 0]) as XY;
    const q = P(c);
    const label = `${v.floors}F`;
    drawRuns(w.page, w.f, label, { x: q.x - textWidth(w.f, label, 6.5) / 2, y: q.y - 2, sizePt: 6.5, color: INK, bold: true });
  }
  // north arrow and scale bar
  const nx = w.m + boxW - 22, ny = w.y - 30;
  w.page.drawSvgPath(`M ${nx} ${w.H - ny - 12} L ${nx - 5} ${w.H - ny + 4} L ${nx} ${w.H - ny} L ${nx + 5} ${w.H - ny + 4} Z`, { x: 0, y: w.H, color: hex(INK) });
  drawRuns(w.page, w.f, "N", { x: nx - 3, y: ny + 14, sizePt: 8, bold: true });
  const bar = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find((m) => m * k >= boxW * 0.12) ?? 1000;
  const bx = w.m + 10, by = w.y - boxH + 12;
  w.page.drawRectangle({ x: bx, y: by, width: bar * k, height: 3, color: hex(INK) });
  drawRuns(w.page, w.f, `${bar} m · 1:${scale.toLocaleString("en-US")} at ${w.W > 700 ? "A3" : "A4"}`, { x: bx, y: by + 6, sizePt: 7, color: INK });
  w.y -= boxH + 8;
  // legend
  const used = USES.filter((u) => vols.some((v) => v.use === u));
  let lx = w.m;
  for (const u of used) {
    w.page.drawRectangle({ x: lx, y: w.y - 7, width: 8, height: 8, color: hex(USE_COLOR[u]), borderColor: hex("#30343a"), borderWidth: 0.4 });
    drawRuns(w.page, w.f, USE_LABEL[u], { x: lx + 11, y: w.y - 6, sizePt: 7.5 });
    lx += 18 + textWidth(w.f, USE_LABEL[u], 7.5);
  }
  w.y -= 18;
  void span;
}

export async function buildReport(d: ReportData, o: ReportOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${d.project} — feasibility`);
  doc.setProducer("TOPOLUMA");
  doc.setCreator("TOPOLUMA");
  doc.setCreationDate(d.date);
  const f = await embedFonts(doc);
  const date = d.date.toISOString().slice(0, 10);
  const w = new Writer(doc, f, o.paper, d.project, date);
  const cur = d.scenarios.find((s) => s.active) ?? d.scenarios[0];
  const M = cur.metrics;
  const has = (s: ReportSection) => o.sections.includes(s);
  const names = RULE_PRESETS[d.site.preset].names;

  // title block
  w.y -= 26;
  drawRuns(w.page, f, d.project, { x: w.m, y: w.y, sizePt: 22, bold: true });
  w.y -= 16;
  w.text(`Feasibility study · ${cur.name}${d.place ? ` · ${d.place}` : ""} · ${date}`, { color: MUTED, size: 10, gap: 10 });

  if (has("summary")) {
    w.heading("Summary");
    if (o.image) {
      const img = await doc.embedPng(o.image.png);
      const iw = w.width, ih = Math.min(iw * (img.height / img.width), w.y - w.m - 160);
      if (ih > 80) {
        const sw = ih * (img.width / img.height);
        w.page.drawImage(img, { x: w.m + (iw - sw) / 2, y: w.y - ih, width: sw, height: ih });
        w.y -= ih + 4;
        w.text(o.image.caption, { size: 7.5, color: MUTED, gap: 8 });
      }
    }
    const pick = ["gfa", "far", "coverage", "units", "net", "open", "maxh", "pprov"];
    w.table(["Key figure", "Value"], COMPARE_ROWS.filter((r) => pick.includes(r.id)).map((r) => [r.label, fmtValue(r.get(M), r.format)]), [3, 2]);
    const fails = cur.compliance.results.filter((r) => r.status === "fail");
    w.text(fails.length ? `${fails.length} rule${fails.length > 1 ? "s are" : " is"} broken: ${fails.map((r) => r.label).join(", ")}.` : cur.compliance.results.length ? "All rules that were set are met." : "No planning rules were set for this site.", { bold: true, color: fails.length ? "#b42318" : ACCENT });
  }
  if (has("site")) {
    w.heading("Site");
    const p = d.site.parcel;
    const R = d.site.parcelRules;
    w.table(["Item", "Value"], [
      ["Parcel area", p ? fmtValue(p.area, "m2") : "No parcel drawn"],
      ["Buildable area after setbacks", d.site.buildableArea !== null ? fmtValue(d.site.buildableArea, "m2") : "—"],
      ["Parcel source", d.site.source ?? "—"],
      ["Rule names", RULE_PRESETS[d.site.preset].label],
      [names.coverage, R.coverage !== null ? fmtValue(R.coverage, "pct") : "Not set"],
      [names.far, R.far !== null ? fmtValue(R.far, "ratio") : "Not set"],
      [names.green, R.green !== null ? fmtValue(R.green, "pct") : "Not set"],
      ["Height limit", R.maxHeight !== null ? fmtValue(R.maxHeight, "m") : "Not set"],
      ["Most storeys", R.maxFloors !== null ? String(R.maxFloors) : "Not set"],
      ["Minimum separation", d.rules.minSeparation !== null ? fmtValue(d.rules.minSeparation, "m") : "Not set"],
      ["Largest building footprint", d.rules.maxFootprint !== null ? fmtValue(d.rules.maxFootprint, "m2") : "Not set"],
      ["Most dwellings per hectare", d.rules.maxDensity !== null ? fmtValue(d.rules.maxDensity, "dec") : "Not set"],
    ], [3, 2]);
    w.text("Planning values are those entered by the user for this study. They are not official zoning or legal information; check them with the planning authority.", { size: 8, color: MUTED });
  }
  if (has("plan")) { w.heading("Massing plan"); drawPlan(w, d, o); }
  if (has("buildings")) {
    w.heading("Buildings and volumes");
    w.table(["Building", "Volume", "Use", "Footprint", "Floors", "Top", "GFA", "Net"],
      [...M.volumes.map((v) => [`B${v.building + 1}`, v.name, USE_LABEL[v.use], fmtValue(v.area, "m2"), String(v.floors), fmtValue(v.top, "m"), fmtValue(v.gfa, "m2"), fmtValue(v.net, "m2")]),
        ["Total", "", "", fmtValue(M.volumes.reduce((s, v) => s + v.area, 0), "m2"), "", "", fmtValue(M.gfa, "m2"), fmtValue(M.net, "m2")]],
      [1, 3, 1.6, 1.6, 1, 1.2, 1.6, 1.6], { bold: (r) => r === M.volumes.length });
  }
  if (has("floors")) {
    w.heading("Floor schedule");
    w.table(["Building", "Volume", "Level", "Elevation", "Use", "Gross", "Net", "Dwellings"],
      M.floors.map((r) => [r.building, r.volume, String(r.level), fmtValue(r.elevation, "m"), r.use, fmtValue(r.gross, "m2"), fmtValue(r.net, "m2"), String(r.units.reduce((s, c) => s + c, 0))]),
      [1, 3, 0.9, 1.3, 1.8, 1.4, 1.4, 1.2], { size: 7.5 });
  }
  if (has("units")) {
    w.heading("Dwelling mix");
    const tot = cur.mix.reduce((s, u) => s + u.share, 0) || 1;
    w.table(["Type", "Average area", "Mix", "Count", "Net area"],
      [...cur.mix.map((u, i) => [u.name, fmtValue(u.area, "m2"), fmtValue(u.share / tot, "pct"), String(M.unitsByType[i]), fmtValue(M.unitsByType[i] * u.area, "m2")]), ["Total", "", "", String(M.units), fmtValue(M.unitArea, "m2")]],
      [3, 2, 1.4, 1.4, 2], { bold: (r) => r === cur.mix.length });
    w.text("A schedule from net floor areas and the mix, floor by floor — not apartment layouts.", { size: 8, color: MUTED });
  }
  if (has("rules")) {
    w.heading("Rules and targets");
    const rows = cur.compliance.results.map((r) => [r.label, r.status === "ok" ? "Meets" : r.status === "fail" ? "Breaks" : r.status === "warn" ? "Check" : "—", r.value, r.limit]);
    const tg = cur.targets.map((t) => [`Target: ${t.label}`, t.met ? "Met" : "Not met", t.id === "residential" ? fmtValue(t.value, "pct") : t.id === "far" ? fmtValue(t.value, "ratio") : fmtValue(t.value, t.id === "units" ? "int" : "m2"), t.id === "residential" ? fmtValue(t.target, "pct") : t.id === "far" ? fmtValue(t.target, "ratio") : fmtValue(t.target, t.id === "units" ? "int" : "m2")]);
    if (rows.length + tg.length) w.table(["Rule", "Status", "Value", "Limit"], [...rows, ...tg], [3, 1.2, 2, 2], { tone: (r, c) => (c === 1 ? ([...rows, ...tg][r][1] === "Breaks" || [...rows, ...tg][r][1] === "Not met" ? "#b42318" : [...rows, ...tg][r][1] === "Check" ? "#b54708" : ACCENT) : null) });
    else w.text("No rules or targets were set.", { color: MUTED });
    for (const r of cur.compliance.results.filter((x) => x.detail)) w.text(`${r.label}: ${r.detail}`, { size: 8, color: MUTED, gap: 1 });
  }
  if (has("scenarios") && d.scenarios.length > 1) {
    w.heading("Scenarios compared");
    const cols = d.scenarios.slice(0, 6);
    w.table(["Metric", ...cols.map((s) => (s.active ? `${s.name} ●` : s.name))],
      [...COMPARE_ROWS.map((r) => [r.label, ...cols.map((s) => fmtValue(r.get(s.metrics), r.format))]), ["Rules broken", ...cols.map((s) => String(s.compliance.fails))]],
      [2.6, ...cols.map(() => 1.4)], { size: 7.5 });
    if (d.scenarios.length > 6) w.text(`${d.scenarios.length - 6} more scenarios are in the spreadsheet export.`, { size: 8, color: MUTED });
  }
  if (has("assumptions")) {
    w.heading("Assumptions and method");
    const A = cur.assumptions;
    w.table(["Use", "Floor-to-floor", "Efficiency"], USES.map((u) => [USE_LABEL[u], fmtValue(A.ftf[u], "m"), fmtValue(A.efficiency[u], "pct")]), [3, 2, 2]);
    w.text(`Parking: ${A.parkingPerUnit} per dwelling, ${A.parkingPer100} per 100 m² of non-residential floor area; ${A.areaPerSpace} m² per space in parking volumes; parking floors ${A.parkingInFar ? "count" : "do not count"} in the floor area ratio. Hipped roofs at ${A.roofPitch}°.`, { size: 8.5 });
    w.text("Method: footprints are measured from the drawn outlines (shoelace formula). Gross floor area is footprint × floors for every volume; stepped buildings are stacked volumes, each counted with its own footprint. Floors not set on a volume are worked out as its height ÷ floor-to-floor height. Net area applies the efficiency of each use. Coverage uses the union of all outlines inside the parcel. Dwellings are counted per residential floor from its net area and the mix's average size, then split by the mix; their total area never exceeds the net area. Parking provided counts the bays of parking rows drawn on the plan plus parking-volume floor area ÷ area per space.", { size: 8, color: MUTED });
    if (d.origin) w.text(`Plan coordinates: metres east and north of ${d.origin[1].toFixed(6)}, ${d.origin[0].toFixed(6)} (WGS 84).`, { size: 8, color: MUTED });
  }
  return doc.save();
}
