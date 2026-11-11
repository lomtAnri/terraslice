"use client";

import { AlertTriangle, CheckCircle2, FileImage, FileText, Layers, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { decodeRaster, MAX_PLAN_FILE_BYTES, openPdf, planFileKind, unsupportedReason, type DecodedImage, type PdfFile, type PlanFileKind } from "@/lib/client/plan-assets";
import { Projector } from "@/lib/geo/projection";
import type { Area, LngLat, XY } from "@/lib/geo/types";
import { converter, crsLabel, guessCrs, parseFile } from "@/lib/import";
import { EPSG_EXAMPLES } from "@/lib/import/epsg";
import type { ImportCrs, ParsedFile, Units } from "@/lib/import/types";
import { drawingToPlan, guessUnits, layerCounts } from "@/lib/plan/import";
import { imageCorners, MAX_PLAN_ASSETS, newId, type Plan, type PlanAsset, type PlanElement, type PlanLayer } from "@/lib/plan/model";
import { smallInput, smallSelect } from "../ui";

/**
 * Bringing files into the site plan: pictures and PDF pages become image objects (reference
 * drawings, not CAD geometry), DXF drawings become editable elements on their own layers. Each file
 * is read locally and shown with its options before anything is added.
 */

export interface PlanImportResult {
  assets: { asset: PlanAsset; bytes: Uint8Array; bitmap: ImageBitmap }[];
  layers: PlanLayer[];
  elements: PlanElement[];
  messages: string[];
  /** where to look afterwards */
  focus: [number, number, number, number] | null;
  /** move the site area here (a drawing placed by its coordinates outside the area): centre and size in metres */
  moveArea?: { center: LngLat; width: number; height: number };
  /** a cadastral parcel found in a drawing placed by its coordinates, to use as the project's parcel */
  parcel?: { ring: LngLat[]; source: string };
}

/** What the plan needs to place a drawing by its real coordinates. */
export interface GeoPlacement {
  /** longitude/latitude → plan metres */
  toPlan: (ll: LngLat) => XY;
  /** where the map is, for guessing the coordinate system */
  hint: LngLat | null;
  area: Area | null;
  /** the project already has a parcel */
  hasParcel?: boolean;
}

/** Layers cadastral and survey drawings keep the land parcel on (Georgian NAPR exports use NAKVETI). */
const PARCEL_LAYER = /nakvet|ნაკვეთ|parcel|plot|cadast|lot[ _-]?line|grundst/i;

/** The largest closed shape on a parcel layer, as file coordinates. */
function parcelIn(parsed: ParsedFile): { layer: string; ring: XY[] } | null {
  let best: { layer: string; ring: XY[]; a: number } | null = null;
  for (const f of parsed.features) {
    if (!PARCEL_LAYER.test(f.layer)) continue;
    const g = f.geometry;
    let ring: XY[] | null = null;
    if (g.type === "Polygon") ring = g.coordinates[0];
    else if (g.type === "LineString" && g.coordinates.length > 3) { const [a, b] = [g.coordinates[0], g.coordinates[g.coordinates.length - 1]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) ring = g.coordinates.slice(0, -1); }
    if (!ring || ring.length < 3) continue;
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
    a = Math.abs(a / 2);
    if (!best || a > best.a) best = { layer: f.layer, ring, a };
  }
  return best && { layer: best.layer, ring: best.ring };
}

type Size = { mode: "fit" } | { mode: "width"; m: number } | { mode: "scale"; scale: number; dpi: number };

interface Item {
  key: string;
  file: File;
  kind: PlanFileKind | null;
  status: "reading" | "ready" | "error";
  error?: string;
  note?: string;
  bytes?: Uint8Array;
  // pictures
  image?: DecodedImage;
  // PDF
  pdf?: PdfFile;
  page: number;
  pageMm?: [number, number];
  thumb?: string;
  dpi: number;
  // pictures and PDF
  size: Size;
  opacity: number;
  multiply: boolean;
  rotation: number;
  // DXF
  parsed?: ParsedFile;
  units: Units;
  unitsStated: boolean;
  layers: string[];
  place: "center" | "coordinates" | "geo";
  /** the drawing's coordinate system when placed by its coordinates, and why it was guessed */
  crs: ImportCrs;
  crsReason: string;
  moveArea: boolean;
  /** the parcel layer found in the drawing, and whether to use it as the project's parcel */
  parcelLayer: string | null;
  useParcel: boolean;
}

const UNIT_NAMES: [Units, string][] = [["mm", "Millimetres"], ["cm", "Centimetres"], ["m", "Metres"], ["in", "Inches"], ["ft", "Feet"]];
const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const KIND_LABEL: Record<PlanFileKind, string> = { png: "PNG image", jpeg: "JPEG image", webp: "WEBP image", tiff: "TIFF image", svg: "SVG (placed as a picture)", pdf: "PDF", dxf: "DXF drawing" };

export function PlanImportDialog({ files, at, plan, geo = null, onCancel, onDone }: {
  files: File[];
  at: { center: XY; width: number };
  plan: Plan;
  geo?: GeoPlacement | null;
  onCancel: () => void;
  onDone: (r: PlanImportResult) => void;
}) {
  const [items, setItems] = useState<Item[]>(() => files.map((file, i) => ({
    key: `${i}-${file.name}-${file.size}`, file, kind: null, status: "reading", page: 1, dpi: 150, size: { mode: "fit" }, opacity: 0.85, multiply: true, rotation: 0,
    units: "m", unitsStated: false, layers: [], place: "center", crs: { kind: "utm", zone: 38, south: false }, crsReason: "", moveArea: false, parcelLayer: null, useParcel: false,
  })));
  const first = useRef(items);
  /** where the map was when the dialog opened, for reading the files */
  const geoAtOpen = useRef(geo);
  const [busy, setBusy] = useState(false);
  const [alert, alertMessage] = useState<string | null>(null);
  const cancelled = useRef(false);
  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  // read every file once, in order
  useEffect(() => {
    cancelled.current = false;
    const fresh = first.current;
    void (async () => {
      for (const it of fresh) {
        if (cancelled.current) return;
        try {
          if (it.file.size > MAX_PLAN_FILE_BYTES) throw new Error(`This file is ${fmtBytes(it.file.size)}; the limit is ${fmtBytes(MAX_PLAN_FILE_BYTES)}.`);
          const bytes = new Uint8Array(await it.file.arrayBuffer());
          const kind = planFileKind(it.file.name, bytes);
          if (!kind) { patch(it.key, { status: "error", error: unsupportedReason(it.file.name, bytes) }); continue; }
          if (kind === "dxf") {
            const parsed = parseFile(it.file.name, bytes);
            const ls = layerCounts(parsed);
            if (!ls.length) throw new Error("No drawing was found in this DXF (only unsupported entities?).");
            // a drawing in map coordinates (UTM, longitude/latitude) is placed where it belongs
            const geo = geoAtOpen.current;
            const g = guessCrs(parsed, geo?.hint ?? null, it.file.name);
            const located = !!geo && g.crs.kind !== "local-center" && g.crs.kind !== "local-sw";
            const u = located && g.crs.kind !== "wgs84" ? { units: (parsed.units ?? "m") as Units, stated: true } : guessUnits(parsed);
            const where = located ? locate(parsed, g.crs, u.units, geo!) : null;
            patch(it.key, { kind, bytes, parsed, units: u.units, unitsStated: u.stated, layers: ls.filter((l) => !l.off).map((l) => l.name), status: "ready", place: located ? "geo" : "center", crs: g.crs, crsReason: g.reason, moveArea: !!where && !where.inside, parcelLayer: parcelIn(parsed)?.layer ?? null, useParcel: located && !geo?.hasParcel && !!parcelIn(parsed) });
          } else if (kind === "pdf") {
            const pdf = await openPdf(bytes);
            const pageMm = await pdf.pageMm(1);
            const thumb = await pdf.thumbnail(1);
            patch(it.key, { kind, bytes, pdf, pageMm, thumb, status: "ready", size: { mode: "scale", scale: 500, dpi: 0 } });
          } else {
            const image = await decodeRaster(kind, bytes);
            patch(it.key, { kind, bytes, image, status: "ready", multiply: kind !== "png" && kind !== "webp", note: image.reduced ? `Reduced to ${image.w.toLocaleString("en-US")} × ${image.h.toLocaleString("en-US")} px to stay within the browser's limits.` : undefined });
          }
        } catch (e) {
          patch(it.key, { status: "error", error: e instanceof Error ? e.message : "This file could not be read." });
        }
      }
    })();
    return () => { cancelled.current = true; };
  }, []);

  // a new page for a PDF
  const choosePage = async (it: Item, page: number) => {
    if (!it.pdf) return;
    patch(it.key, { page, thumb: undefined });
    const [pageMm, thumb] = await Promise.all([it.pdf.pageMm(page), it.pdf.thumbnail(page)]);
    patch(it.key, { pageMm, thumb });
  };

  const ready = items.filter((x) => x.status === "ready");
  const pictures = ready.filter((x) => x.kind !== "dxf").length;
  const tooMany = plan.assets.length + pictures > MAX_PLAN_ASSETS;

  const run = async () => {
    setBusy(true);
    const out: PlanImportResult = { assets: [], layers: [], elements: [], messages: [], focus: null };
    let working: Plan = plan;
    const grow = (b: [number, number, number, number] | null) => { if (b) out.focus = out.focus ? [Math.min(out.focus[0], b[0]), Math.min(out.focus[1], b[1]), Math.max(out.focus[2], b[2]), Math.max(out.focus[3], b[3])] : b; };
    // reference drawings go on one layer
    let refLayer = plan.layers.find((l) => l.name === "Imported drawings") ?? null;
    const ensureRef = () => {
      if (!refLayer) { refLayer = { id: newId("l"), name: "Imported drawings", visible: true, locked: false, opacity: 1, color: "#6b7078" }; out.layers.push(refLayer); }
      return refLayer;
    };
    try {
      for (const it of ready) {
        if (it.kind === "dxf" && it.parsed) {
          let geoFn: ((p: XY) => XY) | undefined;
          if (it.place === "geo") {
            const conv = geo ? converter(it.crs, it.units, geo.area) : "Choose an area first.";
            if (typeof conv === "string") { out.messages.push(`${it.file.name}: ${conv}`); continue; }
            geoFn = (p) => geo!.toPlan(conv(p));
            const where = locate(it.parsed, it.crs, it.units, geo!);
            if (where && it.moveArea) out.moveArea = { center: where.center, width: where.size[0], height: where.size[1] };
            const pc = it.useParcel ? parcelIn(it.parsed) : null;
            if (pc) { out.parcel = { ring: pc.ring.map((p) => conv(p) as LngLat), source: `${it.file.name} · ${pc.layer}` }; out.messages.push(`${it.file.name}: the shape on ${pc.layer} is now the site's parcel (see the Parcel tab).`); }
          }
          const r = drawingToPlan(it.parsed, working, { units: it.units, place: it.place, geo: geoFn, center: at.center, rotation: it.rotation, layers: it.layers, baseName: it.file.name.replace(/\.[^.]+$/, "") });
          if (!r.elements.length) { out.messages.push(`${it.file.name}: nothing to bring in from the chosen layers.`); continue; }
          if (r.duplicates) out.messages.push(`${it.file.name}: ${r.duplicates} shape${r.duplicates === 1 ? " was" : "s were"} drawn twice in the file and kept once.`);
          if (it.place === "geo") out.messages.push(`${it.file.name}: placed by its coordinates (${crsLabel(it.crs)}).`);
          out.layers.push(...r.layers); out.elements.push(...r.elements);
          working = { ...working, layers: [...working.layers, ...r.layers], elements: [...working.elements, ...r.elements] };
          grow(r.box);
          out.messages.push(`${it.file.name}: ${r.elements.length.toLocaleString("en-US")} elements on ${r.layers.length} layer${r.layers.length === 1 ? "" : "s"}, ${r.size[0].toFixed(1)} × ${r.size[1].toFixed(1)} m${r.cut ? " (the plan's size limit was reached, part was left out)" : ""}.`);
          continue;
        }
        // a picture or a PDF page
        let img = it.image, source: PlanAsset["source"], wM: number, calibrated = false;
        if (it.kind === "pdf" && it.pdf && it.pageMm) {
          const r = await it.pdf.render(it.page, it.dpi);
          img = r;
          source = { file: it.file.name, kind: "pdf", page: it.page, pages: it.pdf.pages, dpi: r.dpi, pageMm: [Math.round(it.pageMm[0] * 10) / 10, Math.round(it.pageMm[1] * 10) / 10] };
          if (it.size.mode === "scale") { wM = (it.pageMm[0] * it.size.scale) / 1000; calibrated = true; }
          else if (it.size.mode === "width") { wM = it.size.m; calibrated = true; }
          else wM = at.width;
          if (r.reduced) out.messages.push(`${it.file.name}: rendered at ${r.dpi} dpi, the most that fits the browser's limits.`);
        } else {
          if (!img || !it.kind) continue;
          source = { file: it.file.name, kind: it.kind as PlanAsset["source"]["kind"] };
          if (it.size.mode === "width") { wM = it.size.m; calibrated = true; }
          else if (it.size.mode === "scale" && it.size.dpi > 0) { wM = ((img.w / it.size.dpi) * 25.4 * it.size.scale) / 1000; calibrated = true; source.dpi = it.size.dpi; }
          else wM = at.width;
        }
        if (!img) continue;
        const hM = (wM * img.h) / img.w;
        const asset: PlanAsset = { id: newId("a"), name: it.kind === "pdf" ? `${it.file.name} p.${it.page}` : it.file.name, mime: img.mime, w: img.w, h: img.h, size: img.bytes.byteLength, source };
        const layer = ensureRef();
        const el: PlanElement = {
          id: newId(), layer: layer.id, kind: "image", pts: imageCorners(at.center, wM, hM, it.rotation), asset: asset.id, calibrated, blend: it.multiply ? "multiply" : "normal",
          stroke: null, width: 0, dash: "solid", fill: null, fillOpacity: 1, opacity: it.opacity,
        };
        out.assets.push({ asset, bytes: img.bytes, bitmap: img.bitmap });
        out.elements.push(el);
        const xs = el.pts.map((p) => p[0]), ys = el.pts.map((p) => p[1]);
        grow([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
        out.messages.push(`${asset.name}: ${wM.toFixed(1)} × ${hM.toFixed(1)} m${calibrated ? "" : ", not calibrated yet (use Calibrate with two points of known distance)"}.`);
      }
      for (const it of items) it.pdf?.destroy();
      onDone(out);
    } catch (e) {
      out.messages.push(e instanceof Error ? e.message : "Import failed.");
      setBusy(false);
      alertMessage(out.messages[out.messages.length - 1]);
    }
  };

  return (
    <Dialog open onClose={() => { for (const it of items) it.pdf?.destroy(); onCancel(); }} title="Import into the plan" className="w-[min(760px,calc(100vw-2rem))]"
      description="Pictures and PDF pages are placed as images you can trace over, scale and align. DXF drawings become editable lines and shapes on their own layers. Your files are not changed."
      footer={
        <>
          <Button variant="ghost" onClick={() => { for (const it of items) it.pdf?.destroy(); onCancel(); }}>Cancel</Button>
          <Button onClick={() => void run()} loading={busy} disabled={!ready.length || items.some((x) => x.status === "reading") || tooMany} data-testid="plan-import-go">
            Import {ready.length > 1 ? `${ready.length} files` : ""}
          </Button>
        </>
      }>
      <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1" data-testid="plan-import-list">
        {tooMany && <p role="alert" className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">A plan can hold up to {MAX_PLAN_ASSETS} pictures; remove some first.</p>}
        {alert && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{alert}</p>}
        {items.map((it) => (
          <div key={it.key} className="rounded-xl border border-border p-3" data-testid="plan-import-item">
            <div className="flex items-center gap-2">
              {it.kind === "dxf" ? <Layers className="size-4 text-muted" /> : it.kind === "pdf" ? <FileText className="size-4 text-muted" /> : <FileImage className="size-4 text-muted" />}
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{it.file.name}</span>
              <span className="text-[11px] text-muted">{it.kind ? KIND_LABEL[it.kind] : ""} · {fmtBytes(it.file.size)}</span>
              {it.status === "reading" && <Spinner className="size-4" />}
              {it.status === "ready" && <CheckCircle2 className="size-4 text-success" aria-label="Ready" />}
              <button type="button" aria-label={`Leave out ${it.file.name}`} onClick={() => { it.pdf?.destroy(); setItems((xs) => xs.filter((x) => x.key !== it.key)); }} className="rounded p-1 text-subtle hover:bg-surface-2 hover:text-fg"><Trash2 className="size-3.5" /></button>
            </div>
            {it.status === "error" && <p className="mt-2 flex gap-1.5 text-xs text-danger" role="alert"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{it.error}</p>}
            {it.status === "reading" && <div className="mt-2 h-1 overflow-hidden rounded bg-surface-2"><div className="h-full w-1/3 animate-pulse rounded bg-accent/60" /></div>}
            {it.note && <p className="mt-1 text-[11px] text-muted">{it.note}</p>}
            {it.status === "ready" && it.kind === "dxf" && it.parsed && <DxfOptions it={it} geo={geo} patch={(p) => patch(it.key, p)} />}
            {it.status === "ready" && it.kind !== "dxf" && <PictureOptions it={it} at={at} patch={(p) => patch(it.key, p)} choosePage={(n) => void choosePage(it, n)} />}
          </div>
        ))}
        {!items.length && <p className="text-sm text-muted">No files.</p>}
      </div>
    </Dialog>
  );
}

function Num({ label, value, min, max, step = "any", onChange, unit, w = "w-20" }: { label: string; value: number; min: number; max: number; step?: string; onChange: (v: number) => void; unit?: string; w?: string }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <input type="number" aria-label={label} min={min} max={max} step={step} defaultValue={value} key={`${label}-${value}`}
        onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= min && v <= max) onChange(v); else e.target.value = String(value); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className={cn("h-7 rounded-md border border-border bg-surface px-1.5 text-right font-mono text-xs text-fg", w)} />
      {unit}
    </label>
  );
}

function PictureOptions({ it, at, patch, choosePage }: { it: Item; at: { width: number }; patch: (p: Partial<Item>) => void; choosePage: (n: number) => void }) {
  const isPdf = it.kind === "pdf";
  const pxW = it.image?.w ?? 0;
  const widthNow = it.size.mode === "width" ? it.size.m
    : it.size.mode === "scale" ? (isPdf ? ((it.pageMm?.[0] ?? 0) * it.size.scale) / 1000 : it.size.dpi > 0 ? ((pxW / it.size.dpi) * 25.4 * it.size.scale) / 1000 : at.width)
    : at.width;
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr]">
      {isPdf && (
        <div className="flex flex-col items-center gap-1.5">
          <div className="grid size-[120px] place-items-center overflow-hidden rounded-lg border border-border bg-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview drawn by pdf.js */}
            {it.thumb ? <img src={it.thumb} alt={`Page ${it.page}`} className="max-h-full max-w-full" /> : <Spinner className="size-4" />}
          </div>
          {it.pdf && it.pdf.pages > 1 && (
            <label className="flex items-center gap-1 text-xs text-muted">Page
              <select aria-label="PDF page" className={smallSelect} value={it.page} onChange={(e) => choosePage(Number(e.target.value))}>
                {Array.from({ length: Math.min(it.pdf.pages, 500) }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {it.pdf!.pages}</option>)}
              </select>
            </label>
          )}
          {it.pageMm && <span className="text-[11px] text-muted">{Math.round(it.pageMm[0])} × {Math.round(it.pageMm[1])} mm</span>}
        </div>
      )}
      <div className="space-y-2.5">
        <label className="flex items-center gap-1.5 text-xs text-muted">
          Size
          <select aria-label="How to size the picture" className={smallSelect} value={it.size.mode}
            onChange={(e) => patch({ size: e.target.value === "fit" ? { mode: "fit" } : e.target.value === "width" ? { mode: "width", m: Math.round(widthNow * 10) / 10 || 50 } : { mode: "scale", scale: 500, dpi: isPdf ? 0 : 300 } })}>
            <option value="scale">{isPdf ? "Drawn at a known scale" : "Scanned at a known scale and dpi"}</option>
            <option value="width">Width on the ground</option>
            <option value="fit">Fit the view, calibrate later</option>
          </select>
        </label>
        {it.size.mode === "scale" && (
          <div className="flex flex-wrap items-center gap-3">
            <Num label="Scale 1:" value={it.size.scale} min={1} max={100000} step="1" onChange={(v) => patch({ size: { ...(it.size as { mode: "scale"; scale: number; dpi: number }), scale: v } })} />
            {!isPdf && <Num label="Scan resolution" value={(it.size as { dpi: number }).dpi} min={10} max={4800} step="1" unit="dpi" onChange={(v) => patch({ size: { ...(it.size as { mode: "scale"; scale: number; dpi: number }), dpi: v } })} />}
          </div>
        )}
        {it.size.mode === "width" && <Num label="Width" value={it.size.m} min={0.01} max={100000} unit="m" onChange={(v) => patch({ size: { mode: "width", m: v } })} />}
        <p className="text-[11px] text-muted" data-testid="plan-import-size">
          {widthNow > 0 ? `About ${widthNow.toFixed(1)} m wide on the ground.` : ""}
          {it.size.mode === "fit" ? " Not to scale until you calibrate it with two points of known distance." : it.size.mode === "scale" ? " Calibrated from the scale." : " Calibrated from the width you give."}
        </p>
        {isPdf && (
          <label className="flex items-center gap-1.5 text-xs text-muted">Resolution
            <select aria-label="PDF resolution" className={smallSelect} value={it.dpi} onChange={(e) => patch({ dpi: Number(e.target.value) })}>
              {[100, 150, 200, 300].map((d) => <option key={d} value={d}>{d} dpi</option>)}
            </select>
            <span className="text-[11px]">(the page becomes a picture; higher is sharper and larger)</span>
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Num label="Rotation" value={it.rotation} min={-360} max={360} unit="°" w="w-16" onChange={(v) => patch({ rotation: v })} />
          <Num label="Opacity" value={Math.round(it.opacity * 100)} min={5} max={100} step="1" unit="%" w="w-16" onChange={(v) => patch({ opacity: v / 100 })} />
          <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={it.multiply} onChange={(e) => patch({ multiply: e.target.checked })} />White paper see-through</label>
        </div>
      </div>
    </div>
  );
}

/** An EPSG code, applied on Enter or when the field is left. */
function EpsgField({ code, onChange }: { code: number; onChange: (code: number) => void }) {
  const [v, setV] = useState(String(code));
  const commit = () => { const c = Math.round(Number(v)); if (c > 0 && c !== code) onChange(c); };
  return (
    <div className="mt-1.5">
      <label className="flex items-center gap-1.5 text-xs text-muted">EPSG
        <input inputMode="numeric" aria-label="EPSG code of the drawing" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ""))} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} className={cn(smallInput, "w-20")} />
      </label>
      <p className="mt-1 text-[11px] text-subtle">Built in: WGS 84 and ETRS89 UTM, NAD83 UTM, GDA MGA, Pulkovo 1942 Gauss-Kruger (e.g. {EPSG_EXAMPLES[1]}), national grids of the UK, France, Germany, Switzerland, the Netherlands and more. Others: choose a proj4 definition.</p>
    </div>
  );
}

/** A proj4 definition or WKT text, applied when the field is left. */
function Proj4Field({ def, onChange }: { def: string; onChange: (def: string) => void }) {
  const [v, setV] = useState(def);
  return (
    <label className="mt-1.5 block text-xs text-muted">proj4 or WKT (from epsg.io or the .prj file)
      <textarea aria-label="proj4 definition of the drawing" value={v} rows={2} onChange={(e) => setV(e.target.value)} onBlur={() => { const t = v.trim(); if (t && t !== def) onChange(t); }} className={cn(smallInput, "mt-1 w-full resize-y text-left font-mono text-[11px]")} />
    </label>
  );
}

function DxfOptions({ it, geo, patch }: { it: Item; geo: GeoPlacement | null; patch: (p: Partial<Item>) => void }) {
  const ls = layerCounts(it.parsed!);
  const all = it.layers.length === ls.length;
  const located = it.place === "geo";
  const where = located && geo ? locate(it.parsed!, it.crs, it.units, geo) : null;
  const crsKind = it.crs.kind === "utm" ? "utm" : it.crs.kind === "wgs84" || (it.crs.kind === "epsg" && it.crs.code === 4326) ? "wgs84" : it.crs.kind === "epsg" && it.crs.code === 3857 ? "merc"
    : it.crs.kind === "epsg" ? "epsg" : it.crs.kind === "proj4" ? "proj4" : "utm";
  const setCrs = (crs: ImportCrs) => {
    const w = geo ? locate(it.parsed!, crs, it.units, geo) : null;
    patch({ crs, crsReason: "chosen by you", moveArea: !!w && !w.inside });
  };
  return (
    <div className="mt-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-muted">Place
          <select aria-label="Where to place the drawing" className={smallSelect} value={it.place} onChange={(e) => { const place = e.target.value as Item["place"]; const w = place === "geo" && geo ? locate(it.parsed!, it.crs, it.units, geo) : null; patch({ place, moveArea: !!w && !w.inside }); }}>
            {geo && <option value="geo">On the map, by its coordinates</option>}
            <option value="center">In the middle of the view</option>
            <option value="coordinates">At its own x, y (as plan metres)</option>
          </select>
        </label>
        {!(located && it.crs.kind === "wgs84") && (
          <label className="flex items-center gap-1.5 text-xs text-muted">Units of the drawing
            <select aria-label="Drawing units" className={smallSelect} value={it.units} onChange={(e) => patch({ units: e.target.value as Units, unitsStated: true })}>
              {UNIT_NAMES.map(([u, n]) => <option key={u} value={u}>{n}</option>)}
              {!UNIT_NAMES.some(([u]) => u === it.units) && <option value={it.units}>{it.units}</option>}
            </select>
          </label>
        )}
        {!located && <Num label="Rotation" value={it.rotation} min={-360} max={360} unit="°" w="w-16" onChange={(v) => patch({ rotation: v })} />}
      </div>
      {located && (
        <div className="rounded-lg border border-border bg-surface-2/50 px-2.5 py-2" data-testid="plan-import-geo">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted">Coordinates
              <select aria-label="Coordinate system of the drawing" className={smallSelect} value={crsKind} onChange={(e) => { const v = e.target.value; setCrs(v === "wgs84" ? { kind: "wgs84" } : v === "merc" ? { kind: "epsg", code: 3857 } : v === "epsg" ? { kind: "epsg", code: 28408 } : v === "proj4" ? { kind: "proj4", def: "+proj=tmerc +lat_0=0 +lon_0=45 +k=1 +x_0=500000 +y_0=0 +datum=WGS84 +units=m" } : { kind: "utm", zone: it.crs.kind === "utm" ? it.crs.zone : 38, south: it.crs.kind === "utm" ? it.crs.south : false }); }}>
                <option value="utm">UTM (WGS 84)</option>
                <option value="wgs84">Longitude, latitude (WGS 84)</option>
                <option value="merc">Web Mercator (EPSG:3857)</option>
                <option value="epsg">Another EPSG code</option>
                <option value="proj4">A proj4 definition or WKT</option>
              </select>
            </label>
            {it.crs.kind === "utm" && (
              <>
                <Num label="Zone" value={it.crs.zone} min={1} max={60} unit="" w="w-12" onChange={(v) => setCrs({ kind: "utm", zone: Math.round(v), south: it.crs.kind === "utm" && it.crs.south })} />
                <select aria-label="Hemisphere" className={smallSelect} value={it.crs.south ? "S" : "N"} onChange={(e) => setCrs({ kind: "utm", zone: it.crs.kind === "utm" ? it.crs.zone : 38, south: e.target.value === "S" })}>
                  <option value="N">North</option>
                  <option value="S">South</option>
                </select>
              </>
            )}
          </div>
          {it.crs.kind === "epsg" && it.crs.code !== 3857 && it.crs.code !== 4326 && <EpsgField key={it.crs.code} code={it.crs.code} onChange={(code) => setCrs({ kind: "epsg", code })} />}
          {it.crs.kind === "proj4" && <Proj4Field key={it.crs.def} def={it.crs.def} onChange={(def) => setCrs({ kind: "proj4", def })} />}
          <p className="mt-1.5 text-[11px] text-muted" data-testid="plan-import-crs">{crsLabel(it.crs)}{it.crsReason ? ` · ${it.crsReason}` : ""}</p>
          {where && (
            <p className={cn("mt-1 text-[11px]", where.inside ? "text-success" : "text-warning")} data-testid="plan-import-where">
              {where.inside ? "Lands inside the site area" : `Lands ${where.km < 1 ? `${Math.round(where.km * 1000)} m` : `${where.km.toFixed(1)} km`} from the site area${where.km > 300 ? " — check the coordinate system" : ""}`}
              {" "}({where.center[1].toFixed(5)}° N, {where.center[0].toFixed(5)}° E, {where.size[0].toFixed(0)} × {where.size[1].toFixed(0)} m)
            </p>
          )}
          {where && !where.inside && where.km <= 300 && (
            <label className="mt-1 flex items-center gap-2 text-xs"><input type="checkbox" checked={it.moveArea} onChange={(e) => patch({ moveArea: e.target.checked })} /> Move the site area to the drawing</label>
          )}
          {where && it.parcelLayer && (
            <label className="mt-1 flex items-center gap-2 text-xs"><input type="checkbox" checked={it.useParcel} onChange={(e) => patch({ useParcel: e.target.checked })} /> Use the shape on layer <strong>{it.parcelLayer}</strong> as the site&apos;s parcel{geo?.hasParcel ? " (replaces the current one)" : ""}</label>
          )}
          {!where && <p className="mt-1 text-[11px] text-danger">These coordinates do not fall on the globe in this system. Choose another one.</p>}
        </div>
      )}
      {!located && !it.unitsStated && <p className="text-[11px] text-warning">The file does not state its units; {it.units === "mm" ? "its size suggests millimetres" : "assumed metres"}. Check before importing.</p>}
      <details className="rounded-lg border border-border px-2.5 py-1.5">
        <summary className="cursor-pointer text-xs font-medium">Layers ({it.layers.length} of {ls.length})</summary>
        <label className="mt-1.5 flex items-center gap-2 text-xs"><input type="checkbox" checked={all} onChange={(e) => patch({ layers: e.target.checked ? ls.map((l) => l.name) : [] })} />All layers</label>
        <div className="mt-1 grid max-h-40 gap-0.5 overflow-y-auto sm:grid-cols-2">
          {ls.map((l) => (
            <label key={l.name} className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={it.layers.includes(l.name)} onChange={(e) => patch({ layers: e.target.checked ? [...it.layers, l.name] : it.layers.filter((n) => n !== l.name) })} />
              <span className="size-2.5 shrink-0 rounded-sm border border-border" style={{ background: l.color ?? "#1f2328" }} />
              <span className="truncate">{l.name}</span><span className="ml-auto text-subtle">{l.count}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}

/**
 * Where a drawing lands on the globe in a coordinate system: its centre, size (m), and whether that
 * is inside the site area. Null when the coordinates make no sense in that system.
 */
function locate(parsed: ParsedFile, crs: ImportCrs, units: Units, geo: GeoPlacement): { center: LngLat; size: [number, number]; inside: boolean; km: number } | null {
  const conv = converter(crs, units, geo.area);
  if (typeof conv === "string") return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of parsed.features) {
    const g = f.geometry;
    const pts: XY[] = g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.coordinates.flat();
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (!Number.isFinite(x0)) return null;
  const corners = [conv([x0, y0]), conv([x1, y0]), conv([x1, y1]), conv([x0, y1])];
  if (corners.some(([lng, lat]) => !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 85 || Math.abs(lng) > 180)) return null;
  const c = conv([(x0 + x1) / 2, (y0 + y1) / 2]) as LngLat;
  const p = new Projector({ center: c, width: 10, height: 10 });
  const local = corners.map(([lng, lat]) => p.toLocal(lng, lat));
  const w = Math.max(...local.map((q) => q[0])) - Math.min(...local.map((q) => q[0])), h = Math.max(...local.map((q) => q[1])) - Math.min(...local.map((q) => q[1]));
  const a = geo.area;
  let inside = false, km = 0;
  if (a) {
    const ap = new Projector(a), b = ap.bounds(), [cx, cy] = ap.toLocal(c[0], c[1]);
    inside = cx >= b.minX && cx <= b.maxX && cy >= b.minY && cy <= b.maxY;
    km = Math.hypot(cx, cy) / 1000;
  } else if (geo.hint) {
    const [cx, cy] = new Projector({ center: geo.hint, width: 10, height: 10 }).toLocal(c[0], c[1]);
    km = Math.hypot(cx, cy) / 1000; inside = km < 0.5;
  }
  return { center: c, size: [w, h], inside, km };
}
