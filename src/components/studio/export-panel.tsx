"use client";

import { Download, Info } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { SaveButton } from "./save-button";
import { Segmented } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { layoutSheet, LayoutError } from "@/lib/export/drawing";
import { utmFor } from "@/lib/geo/projection";
import type { Area } from "@/lib/geo/types";
import { EXPORT_FORMATS, FORMAT_GROUPS, FORMAT_INFO, type ExportFormat, type Settings } from "@/lib/settings";
import { PanelSection, Row, smallInput, smallSelect } from "./ui";

/** formats that need terrain or buildings to have anything in them */
const MESH_FORMATS = new Set<ExportFormat>(["stl", "obj", "ifc", "dxf3d", "dae", "glb"]);
/** formats that are several files (Revit kit: CSV + IFC + steps; DEM: grid + .prj) */
const MULTI_FILE = new Set<ExportFormat>(["revit", "dem"]);

const SCALES = [50, 100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000, 10000, 20000, 25000, 50000];

export function ExportPanel({ area, settings, update, ready, exporting, onExport, onSave, saving, stale }: {
  area: Area | null;
  settings: Settings;
  update: (fn: (s: Settings) => Settings) => void;
  ready: boolean;
  stale: boolean;
  exporting: boolean;
  onExport: () => void;
  /** keep the same export in the user's saved files (signed in, storage configured) */
  onSave?: () => void;
  saving?: boolean;
}) {
  const O = settings.output;
  const setOut = (patch: Partial<Settings["output"]>) => update((s) => ({ ...s, output: { ...s.output, ...patch } }));
  const toggle = (f: ExportFormat) => setOut({ formats: O.formats.includes(f) ? O.formats.filter((x) => x !== f) : EXPORT_FORMATS.filter((x) => x === f || O.formats.includes(x)) });
  const drawing = O.formats.includes("pdf") || O.formats.includes("svg");
  const model = O.formats.some((f) => f === "stl" || f === "obj");
  const utm = area ? utmFor(area.center[0], area.center[1]) : null;

  const sheet = useMemo(() => {
    if (!area || !drawing) return null;
    try {
      const l = layoutSheet(area.width, area.height, { paper: O.paper, orientation: O.orientation, scale: O.scale, titleBlock: true });
      return { ok: true as const, text: `Plan at 1:${l.scale} on ${O.paper} ${l.paperW > l.paperH ? "landscape" : "portrait"} (${Math.round(l.map.w)} × ${Math.round(l.map.h)} mm).` };
    } catch (e) {
      return { ok: false as const, text: e instanceof LayoutError ? e.message : "This layout does not work." };
    }
  }, [area, drawing, O.paper, O.orientation, O.scale]);

  const needs3dLayer = O.formats.some((f) => MESH_FORMATS.has(f)) && !settings.layers.terrain && !settings.layers.buildings;
  // several formats, or one that comes as a set of files, download as one ZIP
  const zipped = O.formats.length > 1 || O.formats.some((f) => MULTI_FILE.has(f));
  const blocked = !O.formats.length || (sheet !== null && !sheet.ok) || needs3dLayer;

  return (
    <div>
      <PanelSection title="Formats" description="Pick one or more. Several files download together as a ZIP with a README.">
        <div className="space-y-3">
          {FORMAT_GROUPS.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-subtle">{g.title}</p>
              <div className="grid grid-cols-2 gap-2">
                {g.formats.map((f) => {
                  const on = O.formats.includes(f);
                  return (
                    <label key={f} className={cn("flex cursor-pointer flex-col rounded-xl border p-2.5 transition-colors", on ? "border-accent bg-accent-soft/50" : "border-border hover:border-border-strong")} title={FORMAT_INFO[f].description}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{FORMAT_INFO[f].label}</span>
                        <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} onChange={() => toggle(f)} data-testid={`format-${f}`} />
                      </span>
                      <span className="mt-0.5 text-[11px] leading-snug text-muted">{FORMAT_INFO[f].kind}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {(O.formats.includes("rhino") || O.formats.includes("revit")) && (
          <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs leading-snug text-muted">
            {O.formats.includes("rhino") && "Rhino files are written on the TOPOLUMA server from the model in this browser; nothing is stored. Very large areas are simplified to fit one file. "}
            {O.formats.includes("revit") && "The Revit kit is a toposolid points file, a georeferenced IFC and step-by-step instructions (Revit 2024+; older versions use Toposurface)."}
          </p>
        )}
      </PanelSection>

      <PanelSection title="Coordinates" description="Applies to DXF, SVG/PDF labels, XYZ points and section CSV. 3D models use local metres from the south-west corner; IFC and Rhino carry their UTM position. LandXML, DEM and KML are always georeferenced.">
        <Segmented
          label="Coordinate system"
          size="sm"
          value={O.crs}
          onChange={(v) => setOut({ crs: v })}
          options={[
            { value: "local-sw", label: "Local · SW", title: "Origin at the south-west corner" },
            { value: "local-center", label: "Local · centre", title: "Origin at the centre of the area" },
            { value: "utm", label: utm ? `UTM ${utm.zone}${utm.south ? "S" : "N"}` : "UTM", title: utm ? `${utm.name} (EPSG:${utm.epsg})` : "UTM zone of the site" },
          ]}
        />
      </PanelSection>

      {drawing && (
        <PanelSection title="Sheet" description="Plans are drawn at a true scale with a title block, north arrow and scale bar.">
          <Row label="Paper">
            <select aria-label="Paper size" className={smallSelect} value={O.paper} onChange={(e) => setOut({ paper: e.target.value as Settings["output"]["paper"] })}>
              {["A4", "A3", "A2", "A1", "A0"].map((p) => <option key={p}>{p}</option>)}
            </select>
          </Row>
          <Row label="Orientation">
            <select aria-label="Orientation" className={smallSelect} value={O.orientation} onChange={(e) => setOut({ orientation: e.target.value as Settings["output"]["orientation"] })}>
              <option value="auto">Automatic</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option>
            </select>
          </Row>
          <Row label="Scale">
            <select aria-label="Scale" className={smallSelect} value={O.scale ?? "fit"} onChange={(e) => setOut({ scale: e.target.value === "fit" ? null : Number(e.target.value) })}>
              <option value="fit">Fit to sheet</option>
              {SCALES.map((s) => <option key={s} value={s}>1:{s.toLocaleString("en-US")}</option>)}
            </select>
          </Row>
          {sheet && <p className={cn("mt-2 rounded-lg px-3 py-2 text-xs", sheet.ok ? "bg-surface-2 text-muted" : "bg-danger-soft text-danger")} role={sheet.ok ? undefined : "alert"}>{sheet.text}</p>}
        </PanelSection>
      )}

      {model && (
        <PanelSection title="3D model">
          {O.formats.includes("stl") && (
            <Row label="Print size (STL)" hint="Longest side; empty = real size in metres">
              <input aria-label="Printed model size in millimetres" className={smallInput} inputMode="decimal" placeholder="metres" defaultValue={O.printWidthMm ?? ""} key={`pw${O.printWidthMm}`} onBlur={(e) => { const v = e.target.value.trim(); const n = Number(v); setOut({ printWidthMm: v === "" ? null : Number.isFinite(n) ? Math.min(2000, Math.max(20, n)) : O.printWidthMm }); }} />
              <span className="ml-1.5 text-xs text-muted">mm</span>
            </Row>
          )}
          {O.formats.includes("obj") && (
            <Row label="Up axis (OBJ)" hint="Z for CAD and Rhino, Y for Blender, 3ds Max, Unity">
              <div className="w-28"><Segmented size="sm" label="Up axis" value={O.upAxis} onChange={(v) => setOut({ upAxis: v })} options={[{ value: "z", label: "Z" }, { value: "y", label: "Y" }]} /></div>
            </Row>
          )}
        </PanelSection>
      )}

      <div className="sticky bottom-0 border-t border-border bg-surface/95 px-5 py-4 backdrop-blur">
        {needs3dLayer && <p className="mb-2 text-xs text-danger">Turn on terrain or buildings in Layers for 3D formats.</p>}
        <Button className="w-full" size="lg" icon={<Download className="size-4" />} onClick={onExport} loading={exporting} disabled={!ready || blocked}>
          {exporting ? "Building files…" : !ready ? (stale ? "Area changed — generate again" : "Generate the preview first") : O.formats.length > 1 ? `Download ${O.formats.length} formats (.zip)` : O.formats.length === 1 ? `Download ${FORMAT_INFO[O.formats[0]].label}${zipped ? " (.zip)" : ""}` : "Choose a format"}
        </Button>
        {onSave && <SaveButton className="mt-2" onSave={onSave} saving={saving} disabled={!ready || blocked || exporting} label={zipped ? "Save the .zip to my files" : "Save to my files"} />}
        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-subtle"><Info className="mt-px size-3 shrink-0" />Map data © OpenStreetMap contributors (ODbL). Keep this credit on drawings you publish.</p>
      </div>
    </div>
  );
}
