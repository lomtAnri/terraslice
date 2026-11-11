"use client";

import { ChevronDown, Crosshair, Eye, EyeOff, FileUp, Loader2, Square, TriangleAlert, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { crsLabel, IMPORT_ACCEPT, summarize, UNIT_NAMES, type ImportCrs, type ParsedFile, type Units } from "@/lib/import";
import type { ImportMeta } from "@/lib/settings";
import { PanelSection, Row, smallInput, smallSelect } from "./ui";

/** An imported file: how the project places and shows it (saved with the project), and the file as read. */
export type ImportedFile = ImportMeta & { parsed: ParsedFile };

const FORMAT_LABEL: Record<ParsedFile["format"], string> = { dxf: "DXF", geojson: "GeoJSON", kml: "KML", kmz: "KMZ", shapefile: "Shapefile" };

const shown = (c?: string) => (!c ? "#d0632f" : c.toLowerCase() === "#ffffff" ? "#1f2328" : c);

export function ImportPanel({ files, pending = [], busy, onFiles, onChange, onRemove, onZoom, onUseAsArea, errors }: {
  files: ImportedFile[];
  /** files the project lists that are not read yet: "loading", or why they could not be fetched */
  pending?: { id: string; name: string; status: string }[];
  busy: boolean;
  onFiles: (files: File[]) => void;
  onChange: (id: string, patch: Partial<ImportMeta>) => void;
  onRemove: (id: string) => void;
  onZoom: (id: string) => void;
  onUseAsArea: (id: string) => void;
  /** a projection error per file id */
  errors: Record<string, string | undefined>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <PanelSection title="Your files" description="Bring in a survey, cadastral plan or site drawing: DXF, GeoJSON, KML, KMZ or a shapefile. Coordinates are kept as they are in the file, and the files are saved with the project.">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); }}
        className={cn("rounded-xl border border-dashed p-3 text-center transition-colors", drag ? "border-accent bg-accent/5" : "border-border")}
      >
        <input ref={input} type="file" accept={IMPORT_ACCEPT} multiple className="sr-only" aria-label="Import a DXF, GeoJSON, KML, KMZ or shapefile" data-testid="import-input"
          onChange={(e) => { if (e.target.files?.length) onFiles([...e.target.files]); e.target.value = ""; }} />
        <Button size="sm" variant="outline" icon={<FileUp className="size-4" />} loading={busy} onClick={() => input.current?.click()}>Import a file</Button>
        <p className="mt-1.5 text-[11px] text-muted">or drop it here · DXF (ASCII), GeoJSON, KML, KMZ, shapefile (.shp with .dbf and .prj, or a .zip)</p>
      </div>
      <div className="mt-3 space-y-3">
        {pending.map((p) => (
          <div key={p.id} className="flex items-start gap-2 rounded-xl border border-border p-3 text-xs" data-testid="import-pending">
            {p.status === "loading" ? <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin text-muted" /> : <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" />}
            <div className="min-w-0 flex-1">
              <p className="break-all font-medium">{p.name}</p>
              <p className={cn("mt-0.5", p.status === "loading" ? "text-muted" : "text-danger")}>{p.status === "loading" ? "Loading the saved file…" : p.status}</p>
            </div>
            {p.status !== "loading" && <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onRemove(p.id)} className="text-muted hover:text-danger"><X className="size-3.5" /></button>}
          </div>
        ))}
        {files.map((f) => <FileCard key={f.id} f={f} error={errors[f.id]} onChange={(p) => onChange(f.id, p)} onRemove={() => onRemove(f.id)} onZoom={() => onZoom(f.id)} onUseAsArea={() => onUseAsArea(f.id)} />)}
      </div>
    </PanelSection>
  );
}

function FileCard({ f, error, onChange, onRemove, onZoom, onUseAsArea }: { f: ImportedFile; error?: string; onChange: (p: Partial<ImportedFile>) => void; onRemove: () => void; onZoom: () => void; onUseAsArea: () => void }) {
  const [open, setOpen] = useState(true);
  const [epsg, setEpsg] = useState(f.crs.kind === "epsg" ? String(f.crs.code) : "");
  const [def, setDef] = useState(f.crs.kind === "proj4" ? f.crs.def : "");
  const stats = summarize(f.parsed);
  const layerNames = f.parsed.layers.map((l) => l.name);
  const total = f.parsed.features.length;
  const unsupported = Object.entries(f.parsed.unsupported);
  const setCrs = (crs: ImportCrs) => onChange({ crs, reason: null });
  const kind = f.crs.kind;
  return (
    <div className="rounded-xl border border-border bg-surface" data-testid="import-file">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => onChange({ visible: !f.visible })} className="text-muted hover:text-fg" aria-label={f.visible ? `Hide ${f.name}` : `Show ${f.name}`}>
          {f.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </button>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <span className="block truncate text-sm font-medium">{f.name}</span>
          <span className="block text-[11px] text-muted">{FORMAT_LABEL[f.parsed.format]} · {total.toLocaleString("en-US")} features · {layerNames.length} layer{layerNames.length === 1 ? "" : "s"}</span>
        </button>
        <button type="button" onClick={onZoom} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`Zoom to ${f.name}`} title="Zoom to the file"><Crosshair className="size-4" /></button>
        <button type="button" onClick={onUseAsArea} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`Set the area around ${f.name}`} title="Set the area around the file"><Square className="size-4" /></button>
        <button type="button" onClick={onRemove} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`Remove ${f.name}`}><X className="size-4" /></button>
        <ChevronDown className={cn("size-4 text-muted transition-transform", !open && "-rotate-90")} />
      </div>
      {open && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <Row label="Coordinates" hint={f.reason === "stated in the file" ? `Stated in the file: ${crsLabel(f.crs)}` : f.reason ? `Guessed: ${f.reason}` : crsLabel(f.crs)}>
            <select aria-label={`Coordinate system of ${f.name}`} className={cn(smallSelect, "max-w-[9.5rem]")} value={kind}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "wgs84" || v === "local-sw" || v === "local-center") setCrs({ kind: v });
                else if (v === "utm") setCrs({ kind: "utm", zone: f.crs.kind === "utm" ? f.crs.zone : 38, south: f.crs.kind === "utm" ? f.crs.south : false });
                else if (v === "epsg") setCrs({ kind: "epsg", code: Number(epsg) || 32638 });
                else setCrs({ kind: "proj4", def: def || "+proj=utm +zone=38 +datum=WGS84 +units=m +no_defs" });
              }}>
              <option value="wgs84">WGS 84 (lon/lat)</option>
              <option value="utm">UTM zone</option>
              <option value="local-sw">Local, SW corner</option>
              <option value="local-center">Local, area centre</option>
              <option value="epsg">EPSG code</option>
              <option value="proj4">proj4 string</option>
            </select>
          </Row>
          {f.crs.kind === "utm" && (
            <Row label="Zone">
              <div className="flex gap-1.5">
                <input type="number" min={1} max={60} aria-label="UTM zone" value={f.crs.zone} onChange={(e) => { const z = Math.round(Number(e.target.value)); if (z >= 1 && z <= 60 && f.crs.kind === "utm") setCrs({ ...f.crs, zone: z }); }} className={cn(smallInput, "w-14")} />
                <select aria-label="Hemisphere" className={smallSelect} value={f.crs.south ? "S" : "N"} onChange={(e) => f.crs.kind === "utm" && setCrs({ ...f.crs, south: e.target.value === "S" })}><option>N</option><option>S</option></select>
              </div>
            </Row>
          )}
          {f.crs.kind === "epsg" && (
            <Row label="EPSG" hint="UTM on WGS 84, ETRS89 and NAD83, Pulkovo 1942 zones (284xx), many national grids; others as proj4">
              <input inputMode="numeric" aria-label="EPSG code" value={epsg} onChange={(e) => setEpsg(e.target.value)} onBlur={() => { const c = Math.round(Number(epsg)); if (c > 0) setCrs({ kind: "epsg", code: c }); }} className={cn(smallInput, "w-20")} />
            </Row>
          )}
          {f.crs.kind === "proj4" && (
            <textarea aria-label="proj4 definition" value={def} rows={2} onChange={(e) => setDef(e.target.value)} onBlur={() => def.trim() && setCrs({ kind: "proj4", def: def.trim() })} className="w-full rounded-md border border-border bg-surface p-2 font-mono text-[11px]" />
          )}
          {kind !== "wgs84" && (
            <Row label="Drawing units" hint={f.parsed.units ? `The file says ${UNIT_NAMES[f.parsed.units]}` : "Not stated in the file"}>
              <select aria-label={`Units of ${f.name}`} className={smallSelect} value={f.units} onChange={(e) => onChange({ units: e.target.value as Units })}>
                {(Object.keys(UNIT_NAMES) as Units[]).map((u) => <option key={u} value={u}>{UNIT_NAMES[u]}</option>)}
              </select>
            </Row>
          )}
          {error && <p className="flex gap-1.5 text-xs text-danger"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />{error}</p>}
          <Row label="Opacity">
            <input type="range" min={0.1} max={1} step={0.05} aria-label={`Opacity of ${f.name}`} value={f.opacity} onChange={(e) => onChange({ opacity: Number(e.target.value) })} className="ts-range w-28" />
          </Row>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-muted">
              <span>Layers</span>
              <span className="flex gap-2">
                <button type="button" className="hover:text-fg" onClick={() => onChange({ hidden: [] })}>All</button>
                <button type="button" className="hover:text-fg" onClick={() => onChange({ hidden: layerNames })}>None</button>
              </span>
            </div>
            <ul className="scrollbar-thin max-h-56 space-y-0.5 overflow-y-auto">
              {f.parsed.layers.map((l) => {
                const s = stats[l.name];
                const on = !f.hidden.includes(l.name);
                const n = s ? s.points + s.lines + s.polygons + s.texts : 0;
                return (
                  <li key={l.name} className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-surface-2">
                    <input type="checkbox" checked={on} aria-label={`Show layer ${l.name}`} className="size-3.5 accent-[var(--accent)]"
                      onChange={() => onChange({ hidden: on ? [...f.hidden, l.name] : f.hidden.filter((x) => x !== l.name) })} />
                    <input type="color" aria-label={`Colour of layer ${l.name}`} value={shown(f.colors[l.name] ?? l.color)} onChange={(e) => onChange({ colors: { ...f.colors, [l.name]: e.target.value } })} className="size-4 cursor-pointer rounded border-0 bg-transparent p-0" />
                    <span className={cn("min-w-0 flex-1 truncate text-xs", !on && "text-muted line-through")} title={l.name}>{l.name}</span>
                    <span className="font-mono text-[10px] text-muted">{n.toLocaleString("en-US")}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {(unsupported.length > 0 || f.parsed.warnings.length > 0) && (
            <div className="rounded-lg bg-warning/10 p-2 text-[11px] text-fg">
              {unsupported.length > 0 && <p>Not imported: {unsupported.map(([t, n]) => `${t} (${n.toLocaleString("en-US")})`).join(", ")}.</p>}
              {f.parsed.warnings.map((w) => <p key={w}>{w}</p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
