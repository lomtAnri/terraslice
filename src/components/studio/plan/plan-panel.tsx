"use client";

import { ArrowDown, ArrowUp, BringToFront, Copy, Download, Eye, EyeOff, FlipHorizontal2, FlipVertical2, Import, Lock, LockOpen, Plus, RotateCcw, RotateCw, SendToBack, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SaveButton } from "../save-button";
import { Segmented, Switch } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { area, bbox, boxCenter, DASHES, dimValue, FREE_SCALE, groupElements, HATCHES, imageFrame, length, MATERIALS, mirror, newId, PARK_ANGLES, parkingRow, rotate, scale, scaleXY, transformElement, translate, TREE_KINDS, ungroupElements, unionBox, type Box, type Hatch, type Material, type ParkAngle, type Plan, type PlanElement, type PlanLayer, type TreeKind } from "@/lib/plan/model";
import { SYMBOL_NAME, SYMBOLS, type SymbolKind } from "@/lib/plan/symbols";
import { DPI_CHOICES, maxRasterDpi, papersThatFit, planSheetGeometry, presetOf, QUALITY_PRESETS, sheetContent, SHEET_SCALES, SURROUNDINGS, type QualityPreset } from "@/lib/plan/sheet";
import { PanelSection, Row, smallInput, smallSelect } from "../ui";

const WIDTHS = [0.13, 0.18, 0.25, 0.35, 0.5, 0.7, 1, 1.4, 2];
const KIND_NAME: Record<PlanElement["kind"], [string, string]> = {
  line: ["line", "lines"], polyline: ["polyline", "polylines"], polygon: ["closed shape", "closed shapes"], rect: ["rectangle", "rectangles"], circle: ["circle", "circles"], text: ["text", "texts"],
  tree: ["tree", "trees"], parking: ["parking row", "parking rows"], clear: ["cleared area", "cleared areas"], image: ["image", "images"],
  dim: ["dimension", "dimensions"], road: ["road", "roads"], symbol: ["symbol", "symbols"],
};
const HATCH_NAME: Record<Hatch, string> = { lines: "Lines", cross: "Cross-hatch", dots: "Dots", brick: "Brick", grass: "Grass" };
const MATERIAL_NAME: Record<Material, string> = { grass: "Grass", meadow: "Meadow", paving: "Paving", gravel: "Gravel", asphalt: "Asphalt", water: "Water", sand: "Sand", wood: "Wood deck", soil: "Soil" };
const TREE_NAME: Record<TreeKind, string> = { broadleaf: "Broadleaf", round: "Round", conifer: "Conifer", blossom: "Blossom" };
const LIGHTS = [["N", 0], ["NE", 45], ["E", 90], ["SE", 135], ["S", 180], ["SW", 225], ["W", 270], ["NW", 315]] as const;
const m2 = (v: number) => `${v.toLocaleString("en-US", { maximumFractionDigits: v < 100 ? 2 : 1 })} m²`;
const m1 = (v: number) => `${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} m`;

export interface PlanFile { id: string; name: string; features: number; shown: boolean; placed: boolean }

export function PlanPanel({ plan, onCommit, onPrefs, selection, setSelection, files, onCopyFile, hasPreview, hasParcel, actions, onExport, onSave, saving, exporting, fit, onTool }: {
  plan: Plan;
  onCommit: (plan: Plan, key?: string) => void;
  onPrefs: (patch: Partial<Plan>) => void;
  selection: string[];
  setSelection: (ids: string[]) => void;
  files: PlanFile[];
  /** copy an imported file into the plan as editable layers */
  onCopyFile: (id: string) => void;
  hasPreview: boolean;
  hasParcel: boolean;
  actions: { remove: () => void; duplicate: () => void };
  onExport: () => void;
  onSave?: () => void;
  saving?: boolean;
  exporting: boolean;
  /** the parcel or area, framed when the plan is empty */
  fit: Box | null;
  /** switch the canvas tool (calibrate, align) */
  onTool?: (t: "calibrate" | "align") => void;
}) {
  const sel = new Set(selection);
  const els = plan.elements.filter((e) => sel.has(e.id));
  const show = plan.show;
  return (
    <div>
      <PanelSection title="Site plan" description="Draw the proposal over the site, to scale in metres. Drawings are saved with the project.">
        <div className="space-y-0.5">
          <Switch checked={show.context} onChange={(v) => onPrefs({ show: { ...show, context: v } })} label="Buildings, streets, water and green" description={hasPreview ? "From the generated preview" : "Generate the preview to show them"} disabled={!hasPreview} />
          <Switch checked={show.contours} onChange={(v) => onPrefs({ show: { ...show, contours: v } })} label="Contours" disabled={!hasPreview} />
          <Switch checked={show.parcel} onChange={(v) => onPrefs({ show: { ...show, parcel: v } })} label="Parcel and buildable area" description={hasParcel ? undefined : "Draw a parcel in the Parcel tab"} disabled={!hasParcel} />
        </div>
        {files.length > 0 && (
          <div className="mt-3 space-y-2" data-testid="plan-files">
            <p className="text-xs font-medium text-muted">Your files</p>
            {files.map((f) => (
              <div key={f.id} className="rounded-lg border border-border p-2">
                <div className="flex items-center gap-2">
                  <button type="button" aria-label={f.shown ? `Hide ${f.name} under the plan` : `Show ${f.name} under the plan`} disabled={!f.placed}
                    onClick={() => onPrefs({ hiddenFiles: f.shown ? [...plan.hiddenFiles, f.id] : plan.hiddenFiles.filter((x) => x !== f.id) })}
                    className="text-muted hover:text-fg disabled:opacity-40">{f.shown ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
                  <span className="min-w-0 flex-1 truncate text-xs">{f.name}</span>
                </div>
                <Button size="xs" variant="outline" className="mt-1.5 w-full" icon={<Import className="size-3.5" />} disabled={!f.placed} onClick={() => onCopyFile(f.id)}>Edit in the plan</Button>
                {!f.placed && <p className="mt-1 text-[11px] text-danger">Place it first: choose its coordinate system in Layers.</p>}
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      <LayersSection plan={plan} onCommit={onCommit} onPrefs={onPrefs} setSelection={setSelection} />

      {els.length > 0 && <SelectionSection plan={plan} els={els} onCommit={onCommit} actions={actions} onTool={onTool} />}

      <LookSection plan={plan} onPrefs={onPrefs} />
      <DownloadSection plan={plan} onPrefs={onPrefs} onExport={onExport} onSave={onSave} saving={saving} exporting={exporting} fit={fit} />

      <PanelSection title="Keys">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px] text-muted">
          <Key k="V H L P G R C T">select, pan, line, polyline, closed shape, rectangle, circle, text</Key>
          <Key k="B E W K">building, tree, row of trees, parking row</Key>
          <Key k="O · X">rotate round a base point · clear the surroundings</Key>
          <Key k="Enter · Esc">finish · cancel</Key>
          <Key k="12.5 ↵">a length while drawing; 12.5&lt;30 adds an angle, 3,4 an offset</Key>
          <Key k="Shift">angles in 15° steps, squares, straight moves</Key>
          <Key k="Space + drag">pan; the wheel zooms</Key>
          <Key k="Ctrl Z · Ctrl Shift Z">undo · redo</Key>
          <Key k="Ctrl C · V · D · A">copy · paste · duplicate · select all</Key>
          <Key k="Del · arrows">delete · nudge 10 cm (Shift: 1 m)</Key>
        </dl>
      </PanelSection>
    </div>
  );
}

function Key({ k, children }: { k: string; children: ReactNode }) {
  return <><dt className="font-mono text-fg">{k}</dt><dd>{children}</dd></>;
}

function LayersSection({ plan, onCommit, onPrefs, setSelection }: { plan: Plan; onCommit: (p: Plan, key?: string) => void; onPrefs: (patch: Partial<Plan>) => void; setSelection: (ids: string[]) => void }) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const counts = new Map<string, number>();
  for (const e of plan.elements) counts.set(e.layer, (counts.get(e.layer) ?? 0) + 1);
  const setLayer = (id: string, patch: Partial<PlanLayer>, key?: string) => onCommit({ ...plan, layers: plan.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, key);
  const active = plan.layers.find((l) => l.id === plan.active) ?? plan.layers[0];
  const i = plan.layers.findIndex((l) => l.id === active.id);
  const move = (d: number) => {
    const j = i + d;
    if (j < 0 || j >= plan.layers.length) return;
    const ls = [...plan.layers]; [ls[i], ls[j]] = [ls[j], ls[i]];
    onCommit({ ...plan, layers: ls });
  };
  const add = () => {
    const id = newId("l");
    const n = plan.layers.length + 1;
    onCommit({ ...plan, layers: [...plan.layers, { id, name: `Layer ${n}`, visible: true, locked: false, opacity: 1, color: "#1f2328" }], active: id });
    setRenaming(id);
  };
  const remove = () => {
    if (plan.layers.length <= 1) return;
    const n = counts.get(active.id) ?? 0;
    if (n && !window.confirm(`Delete the layer "${active.name}" and its ${n} element${n === 1 ? "" : "s"}?`)) return;
    const ls = plan.layers.filter((l) => l.id !== active.id);
    onCommit({ ...plan, layers: ls, elements: plan.elements.filter((e) => e.layer !== active.id), active: ls[Math.max(0, i - 1)].id });
    setSelection([]);
  };
  // the top layer is listed first, as in drawing programs
  const listed = [...plan.layers].reverse();
  return (
    <PanelSection title="Layers" description="New drawings go on the highlighted layer. The top of the list draws on top."
      action={<Button size="xs" variant="outline" icon={<Plus className="size-3.5" />} onClick={add}>Add</Button>}>
      <ul className="space-y-1" data-testid="plan-layers">
        {listed.map((l) => (
          <li key={l.id} className={cn("flex items-center gap-1.5 rounded-lg border px-2 py-1.5", l.id === active.id ? "border-accent bg-accent/5" : "border-transparent hover:bg-surface-2")}
            onClick={() => l.id !== plan.active && onPrefs({ active: l.id })}>
            <button type="button" aria-label={l.visible ? `Hide layer ${l.name}` : `Show layer ${l.name}`} onClick={(e) => { e.stopPropagation(); setLayer(l.id, { visible: !l.visible }); }} className="text-muted hover:text-fg">
              {l.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            </button>
            <button type="button" aria-label={l.locked ? `Unlock layer ${l.name}` : `Lock layer ${l.name}`} onClick={(e) => { e.stopPropagation(); setLayer(l.id, { locked: !l.locked }); }} className={cn(l.locked ? "text-fg" : "text-muted/60 hover:text-fg")}>
              {l.locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
            </button>
            <input type="color" aria-label={`Colour of layer ${l.name}`} value={l.color} onClick={(e) => e.stopPropagation()} onChange={(e) => setLayer(l.id, { color: e.target.value }, `layer-color-${l.id}`)} className="size-4 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
            {renaming === l.id ? (
              <input autoFocus aria-label="Layer name" defaultValue={l.name} className="h-6 min-w-0 flex-1 rounded border border-accent bg-surface px-1 text-xs"
                onClick={(e) => e.stopPropagation()}
                onBlur={(e) => { const v = e.target.value.trim().slice(0, 80); if (v && v !== l.name) setLayer(l.id, { name: v }); setRenaming(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); e.stopPropagation(); }} />
            ) : (
              <span className="min-w-0 flex-1 truncate text-xs" onDoubleClick={(e) => { e.stopPropagation(); setRenaming(l.id); }} title="Double-click to rename">{l.name}</span>
            )}
            <span className="text-[11px] tabular-nums text-muted">{counts.get(l.id) ?? 0}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <Button size="xs" variant="ghost" icon={<ArrowUp className="size-3.5" />} onClick={() => move(1)} disabled={i === plan.layers.length - 1} title="Move the layer up">Up</Button>
        <Button size="xs" variant="ghost" icon={<ArrowDown className="size-3.5" />} onClick={() => move(-1)} disabled={i === 0} title="Move the layer down">Down</Button>
        <Button size="xs" variant="ghost" onClick={() => setRenaming(active.id)}>Rename</Button>
        <Button size="xs" variant="ghost" onClick={() => setSelection(plan.elements.filter((e) => e.layer === active.id).map((e) => e.id))} disabled={!counts.get(active.id) || active.locked || !active.visible}>Select all</Button>
        <Button size="xs" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={remove} disabled={plan.layers.length <= 1}>Delete</Button>
      </div>
      <Row label="Layer opacity">
        <input type="range" min={0.1} max={1} step={0.05} aria-label={`Opacity of layer ${active.name}`} value={active.opacity} onChange={(e) => setLayer(active.id, { opacity: Number(e.target.value) }, `layer-opacity-${active.id}`)} className="ts-range w-28" />
      </Row>
    </PanelSection>
  );
}

function SelectionSection({ plan, els, onCommit, actions, onTool }: { plan: Plan; els: PlanElement[]; onCommit: (p: Plan, key?: string) => void; actions: { remove: () => void; duplicate: () => void }; onTool?: (t: "calibrate" | "align") => void }) {
  const [angle, setAngle] = useState("15");
  const [pct, setPct] = useState("100");
  const ids = new Set(els.map((e) => e.id));
  const key = (what: string) => `${what}:${[...ids].sort().join(",")}`;
  const change = (fn: (e: PlanElement) => PlanElement, k?: string) => onCommit({ ...plan, elements: plan.elements.map((e) => (ids.has(e.id) ? fn(e) : e)) }, k);
  const style = (patch: Partial<PlanElement>, k?: string) => change((e) => ({ ...e, ...patch }), k);
  const first = els[0];
  const kinds = [...new Set(els.map((e) => e.kind))];
  const title = els.length === 1 ? KIND_NAME[first.kind][0] : kinds.length === 1 ? `${els.length} ${KIND_NAME[first.kind][1]}` : `${els.length} elements`;
  const center = boxCenter(unionBox(els.map(bbox))!);
  const fillable = els.some((e) => (e.kind === "polygon" || e.kind === "rect" || e.kind === "circle") && e.role !== "building" && !e.material);
  const hatchable = els.every((e) => e.kind === "polygon" || e.kind === "rect" || e.kind === "circle");
  const strokable = els.some((e) => e.kind !== "text" && e.kind !== "tree" && e.kind !== "clear" && e.kind !== "image" && e.kind !== "symbol");
  const dims = els.length === 1 && first.kind === "dim" ? first : null;
  const roads = els.every((e) => e.kind === "road");
  const symbols = els.every((e) => e.kind === "symbol");
  const grouped = els.some((e) => e.group);
  const free = els.every((e) => FREE_SCALE.has(e.kind));
  const all = unionBox(els.map(bbox))!;
  const image = els.length === 1 && first.kind === "image" ? first : null;
  const frame = image ? imageFrame(image) : null;
  const asset = image ? plan.assets.find((a) => a.id === image.asset) : undefined;
  const clearings = els.every((e) => e.kind === "clear");
  const shapes = els.every((e) => e.kind === "polygon" || e.kind === "rect");
  const use = first.role === "building" ? "building" : first.material ?? "shape";
  const setUse = (v: string) => change((e) => {
    if (e.kind !== "polygon" && e.kind !== "rect") return e;
    if (v === "building") return { ...e, role: "building" as const, material: undefined, height: e.height ?? plan.tools.height, roof: e.roof ?? plan.tools.roof, stroke: e.stroke ?? "#4a3b33" };
    if (v === "shape") return { ...e, role: undefined, material: undefined };
    return { ...e, role: undefined, material: v as Material };
  });
  const trees = els.every((e) => e.kind === "tree");
  const parking = els.length === 1 && first.kind === "parking" ? parkingRow(first) : null;
  const totalArea = els.reduce((s, e) => s + area(e), 0), totalLength = els.reduce((s, e) => s + length(e), 0);
  const order = (front: boolean) => {
    const moving = plan.elements.filter((e) => ids.has(e.id)), rest = plan.elements.filter((e) => !ids.has(e.id));
    onCommit({ ...plan, elements: front ? [...rest, ...moving] : [...moving, ...rest] });
  };
  const b = bbox(first);
  return (
    <PanelSection title={title[0].toUpperCase() + title.slice(1)} description={els.length === 1 && first.kind === "rect" ? `${m1(b[2] - b[0])} × ${m1(b[3] - b[1])}` : undefined}>
      <dl className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs" data-testid="plan-measures">
        {totalArea > 0 && <><dt className="text-muted">Area</dt><dd className="text-right font-mono tabular-nums">{m2(totalArea)}</dd></>}
        {totalLength > 0 && <><dt className="text-muted">{els.every((e) => e.kind === "polygon" || e.kind === "rect" || e.kind === "circle") ? "Perimeter" : "Length"}</dt><dd className="text-right font-mono tabular-nums">{m1(totalLength)}</dd></>}
      </dl>
      <div className="mb-2 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1.5" data-testid="plan-geometry">
        <span className="text-xs text-muted">Position</span>
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-muted">E</span>
          <input aria-label="Left edge east" defaultValue={all[0].toFixed(2)} key={`x-${all[0]}`} className={cn(smallInput, "w-[4.5rem]")} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && Math.abs(v - all[0]) > 1e-6) change((x) => translate(x, v - all[0], 0)); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
          <span className="text-[11px] text-muted">N</span>
          <input aria-label="Bottom edge north" defaultValue={all[1].toFixed(2)} key={`y-${all[1]}`} className={cn(smallInput, "w-[4.5rem]")} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && Math.abs(v - all[1]) > 1e-6) change((x) => translate(x, 0, v - all[1])); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        </div>
        <span className="text-xs text-muted">Size</span>
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-muted">W</span>
          <input aria-label="Width of the selection" defaultValue={(all[2] - all[0]).toFixed(2)} key={`w-${all[2] - all[0]}`} className={cn(smallInput, "w-[4.5rem]")} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); const w0 = all[2] - all[0]; if (v > 0 && w0 > 1e-9 && Math.abs(v - w0) > 1e-6) { const k = v / w0; change((x) => (free ? scaleXY(x, [all[0], all[1]], k, 1) : scale(x, [all[0], all[1]], k))); } }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
          <span className="text-[11px] text-muted">H</span>
          <input aria-label="Height of the selection" disabled={!free} title={free ? undefined : "Width and height change together for this selection"} defaultValue={(all[3] - all[1]).toFixed(2)} key={`h-${all[3] - all[1]}`} className={cn(smallInput, "w-[4.5rem] disabled:opacity-50")} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); const h0 = all[3] - all[1]; if (v > 0 && h0 > 1e-9 && Math.abs(v - h0) > 1e-6) { const k = v / h0; change((x) => scaleXY(x, [all[0], all[1]], 1, k)); } }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        </div>
      </div>
      {(els.length > 1 || grouped) && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {els.length > 1 && <Button size="xs" variant="outline" onClick={() => { const n = groupElements(plan, els.map((e) => e.id)); if (n) onCommit(n); }} title="Ctrl+G">Group</Button>}
          {grouped && <Button size="xs" variant="outline" onClick={() => { const n = ungroupElements(plan, els.map((e) => e.id)); if (n) onCommit(n); }} title="Ctrl+Shift+G">Ungroup</Button>}
          {grouped && <span className="text-[11px] text-muted" data-testid="plan-grouped">Selected and moved together</span>}
        </div>
      )}
      {clearings && (
        <>
          <p className="mb-2 text-xs text-muted">The surroundings inside are left out of the plan. Delete the area (or undo) to bring them back.</p>
          <Row label="Removes">
            <select aria-label="What the area removes" className={smallSelect} value={first.clears ?? "trees"} onChange={(e) => style({ clears: e.target.value as PlanElement["clears"] })}>
              <option value="trees">Trees</option>
              <option value="buildings">Buildings</option>
              <option value="all">Trees and buildings</option>
            </select>
          </Row>
        </>
      )}
      {image && frame && (
        <>
          <p className="mb-1 truncate text-xs text-muted" title={asset?.name}>{asset?.name ?? "Picture not found"}{asset ? ` · ${asset.w.toLocaleString("en-US")} × ${asset.h.toLocaleString("en-US")} px` : ""}{asset?.source.kind === "pdf" ? ` · ${asset.source.dpi} dpi` : ""}</p>
          <p className={cn("mb-2 rounded-md px-2 py-1 text-[11px]", image.calibrated ? "bg-success-soft text-success" : "bg-warning-soft text-warning")} data-testid="image-calibration">
            {image.calibrated ? "Calibrated: sizes are real metres." : "Not calibrated: sizes are only as placed. Calibrate with two points of known distance before measuring on it."}
          </p>
          <NumberRow label="Width" unit="m" value={Math.round(frame.w * 1000) / 1000} min={0.01} onChange={(v) => change((e) => { const k = v / (imageFrame(e).w || 1); const c = imageFrame(e).center; return { ...transformElement(e, { a: k, b: 0, tx: c[0] - k * c[0], ty: c[1] - k * c[1] }), calibrated: false }; })} />
          <p className="-mt-1 mb-1 text-right text-[11px] text-muted">height {m1(frame.h)}</p>
          <NumberRow label="Rotation" unit="°" value={Math.round(frame.angle * 100) / 100} min={-360} onChange={(v) => change((e) => rotate(e, imageFrame(e).center, v - imageFrame(e).angle))} />
          <Row label="Centre E / N">
            <div className="flex items-center gap-1">
              <input aria-label="Centre east" defaultValue={frame.center[0].toFixed(2)} key={`ce-${frame.center[0]}`} className={cn(smallInput, "w-20")} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v)) change((x) => translate(x, v - imageFrame(x).center[0], 0)); }} />
              <input aria-label="Centre north" defaultValue={frame.center[1].toFixed(2)} key={`cn-${frame.center[1]}`} className={cn(smallInput, "w-20")} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v)) change((x) => translate(x, 0, v - imageFrame(x).center[1])); }} />
            </div>
          </Row>
          <Switch checked={image.blend === "multiply"} onChange={(v) => style({ blend: v ? "multiply" : "normal" })} label="White paper see-through" description="Multiply: the drawing's white background shows what is under it" />
          {onTool && (
            <div className="flex flex-wrap gap-1.5 py-1.5">
              <Button size="xs" variant="outline" onClick={() => onTool("calibrate")}>Calibrate…</Button>
              <Button size="xs" variant="outline" onClick={() => onTool("align")}>Align to points…</Button>
            </div>
          )}
        </>
      )}
      {!image && els.length > 0 && onTool && els.every((e) => e.kind !== "tree") && (
        <div className="flex flex-wrap gap-1.5 pb-1.5">
          <Button size="xs" variant="ghost" onClick={() => onTool("calibrate")}>Calibrate scale…</Button>
          <Button size="xs" variant="ghost" onClick={() => onTool("align")}>Align to points…</Button>
        </div>
      )}
      {parking && <p className="mb-2 text-xs" data-testid="parking-count">{parking.count} bay{parking.count === 1 ? "" : "s"}</p>}
      {shapes && (
        <Row label="What it is">
          <select aria-label="What the shape is" className={cn(smallSelect, "max-w-[10rem]")} value={use} onChange={(e) => setUse(e.target.value)}>
            <option value="shape">Drawn shape</option>
            <option value="building">Building</option>
            <optgroup label="Ground">{MATERIALS.map((m) => <option key={m} value={m}>{MATERIAL_NAME[m]}</option>)}</optgroup>
          </select>
        </Row>
      )}
      {shapes && first.role === "building" && (
        <>
          <NumberRow label="Building height" unit="m" value={first.height ?? plan.tools.height} min={1} onChange={(v) => style({ height: v })} />
          <Row label="Roof">
            <div className="flex items-center gap-1.5">
              <select aria-label="Roof shape" className={smallSelect} value={first.roof ?? "hip"} onChange={(e) => style({ roof: e.target.value as PlanElement["roof"] })}>
                <option value="hip">Hipped</option>
                <option value="flat">Flat</option>
              </select>
              <input type="color" aria-label="Roof colour" value={first.roofColor ?? (first.roof === "flat" ? "#ebe8e1" : "#c96e43")} onChange={(e) => style({ roofColor: e.target.value }, key("roof"))} className="h-7 w-9 cursor-pointer rounded border border-border bg-surface p-0.5" />
            </div>
          </Row>
        </>
      )}
      {trees && (
        <>
          <Row label="Tree">
            <select aria-label="Kind of tree" className={smallSelect} value={first.tree ?? "broadleaf"} onChange={(e) => style({ tree: e.target.value as TreeKind })}>
              {TREE_KINDS.map((k) => <option key={k} value={k}>{TREE_NAME[k]}</option>)}
            </select>
          </Row>
          <NumberRow label="Canopy" unit="m" value={(first.r ?? 3) * 2} min={0.6} onChange={(v) => style({ r: v / 2 })} />
          <NumberRow label="Tree height" unit="m" value={first.height ?? Math.max(4, (first.r ?? 3) * 2.2)} min={1} onChange={(v) => style({ height: v })} />
        </>
      )}
      {parking && (
        <>
          <NumberRow label="Bay width" unit="m" value={first.bay ?? 2.5} min={1} onChange={(v) => style({ bay: v })} />
          <NumberRow label={first.parkAngle === 0 ? "Bay length" : "Bay depth"} unit="m" value={first.depth ?? 5} min={0.5} onChange={(v) => style({ depth: v })} />
          <div className="py-1"><Button size="xs" variant="outline" onClick={() => style({ side: first.side === -1 ? 1 : -1 })}>Bays to the other side</Button></div>
        </>
      )}
      {dims && (
        <>
          <Row label="Measured"><span className="font-mono text-xs tabular-nums" data-testid="dim-value">{dimValue(dims).toFixed(3)} m</span></Row>
          <Row label="Text" hint="Empty: the measured length">
            <input aria-label="Dimension text" defaultValue={dims.text ?? ""} key={`dt-${dims.id}-${dims.text}`} placeholder={dimValue(dims).toFixed(2)} onBlur={(e) => { const v = e.target.value.trim().slice(0, 60); if (v !== (dims.text ?? "")) style({ text: v || undefined }); }} className={cn(smallInput, "w-28 text-left font-sans")} />
          </Row>
          <NumberRow label="Text height" unit="m" value={dims.size ?? 0.5} min={0.01} onChange={(v) => style({ size: v })} />
          <NumberRow label="Stand-off" unit="m" value={dims.offset ?? 0} min={-100000} onChange={(v) => style({ offset: v })} />
        </>
      )}
      {roads && (
        <>
          <NumberRow label="Road width" unit="m" value={first.rw ?? 6} min={0.3} onChange={(v) => style({ rw: Math.min(80, v) })} />
          <Row label="Surface">
            <select aria-label="Road surface of the selection" className={smallSelect} value={first.material ?? "asphalt"} onChange={(e) => style({ material: e.target.value as Material })}>
              <option value="asphalt">Asphalt</option>
              <option value="paving">Paving</option>
              <option value="gravel">Gravel</option>
            </select>
          </Row>
          <Switch checked={first.centre !== false} onChange={(v) => style({ centre: v })} label="Centre line" />
        </>
      )}
      {symbols && (
        <>
          <Row label="Symbol">
            <select aria-label="Symbol of the selection" className={cn(smallSelect, "max-w-[10rem]")} value={first.symbol ?? "shrub"} onChange={(e) => style({ symbol: e.target.value as SymbolKind })}>
              {SYMBOLS.map((k) => <option key={k} value={k}>{SYMBOL_NAME[k]}</option>)}
            </select>
          </Row>
          <NumberRow label="Symbol scale" unit="×" value={first.size ?? 1} min={0.05} onChange={(v) => style({ size: Math.min(50, v) })} />
          <NumberRow label="Symbol angle" unit="°" value={first.angle ?? 0} min={-360} onChange={(v) => style({ angle: Math.max(-360, Math.min(360, v)) })} />
        </>
      )}
      {parking && (
        <Row label="Bay angle">
          <select aria-label="Bay angle of the row" className={smallSelect} value={first.parkAngle ?? 90} onChange={(e) => style({ parkAngle: Number(e.target.value) as ParkAngle })}>
            {PARK_ANGLES.map((a) => <option key={a} value={a}>{a ? `${a}°` : "Parallel"}</option>)}
          </select>
        </Row>
      )}
      {parking && <NumberRow label="Accessible bays" unit="" value={first.accessible ?? 0} min={0} onChange={(v) => style({ accessible: Math.min(100, Math.round(v)) || undefined })} />}
      {shapes && first.role === "building" && els.length === 1 && (
        <>
          <Row label="Name or number">
            <input aria-label="Building name or number" defaultValue={first.text ?? ""} key={`bn-${first.id}-${first.text}`} placeholder="e.g. Block A" onBlur={(e) => { const v = e.target.value.trim().slice(0, 60); if (v !== (first.text ?? "")) style({ text: v || undefined }); }} className={cn(smallInput, "w-32 text-left font-sans")} />
          </Row>
          <NumberRow label="Floors" unit="" value={first.floors ?? 0} min={0} onChange={(v) => { const f = Math.round(v); style(f > 0 ? { floors: Math.min(300, f), height: Math.round(Math.min(300, f) * (first.ftf ?? 3) * 100) / 100 } : { floors: undefined }); }} />
          <p className="-mt-1 mb-1 text-right text-[11px] text-muted">Floors set the height at {first.ftf ?? 3} m each · more in the Massing tab</p>
        </>
      )}
      {hatchable && (
        <>
          <Row label="Hatch">
            <select aria-label="Hatch pattern" className={smallSelect} value={first.hatch ?? ""} onChange={(e) => style(e.target.value ? { hatch: e.target.value as Hatch, hatchSpacing: first.hatchSpacing ?? 1, hatchAngle: first.hatchAngle ?? 45 } : { hatch: undefined })}>
              <option value="">None</option>
              {HATCHES.map((h) => <option key={h} value={h}>{HATCH_NAME[h]}</option>)}
            </select>
          </Row>
          {first.hatch && (
            <>
              <NumberRow label="Hatch spacing" unit="m" value={first.hatchSpacing ?? 1} min={0.05} onChange={(v) => style({ hatchSpacing: Math.min(100, v) })} />
              <NumberRow label="Hatch angle" unit="°" value={first.hatchAngle ?? 45} min={-180} onChange={(v) => style({ hatchAngle: Math.max(-180, Math.min(180, v)) })} />
            </>
          )}
        </>
      )}
      <Row label="Layer">
        <select aria-label="Layer of the selection" className={cn(smallSelect, "max-w-[10rem]")} value={els.every((e) => e.layer === first.layer) ? first.layer : ""} onChange={(e) => e.target.value && style({ layer: e.target.value })}>
          {!els.every((e) => e.layer === first.layer) && <option value="">Several</option>}
          {plan.layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </Row>
      {strokable && (
        <>
          <Row label="Line">
            <div className="flex items-center gap-1.5">
              <input type="checkbox" aria-label="Draw the outline" checked={!!first.stroke} onChange={(e) => style({ stroke: e.target.checked ? plan.layers.find((l) => l.id === first.layer)?.color ?? "#1f2328" : null })} className="size-3.5 accent-[var(--accent)]" />
              <input type="color" aria-label="Line colour" value={first.stroke ?? "#1f2328"} disabled={!first.stroke} onChange={(e) => style({ stroke: e.target.value }, key("stroke"))} className="h-7 w-9 cursor-pointer rounded border border-border bg-surface p-0.5 disabled:opacity-40" />
              <select aria-label="Line weight" className={smallSelect} value={first.width} onChange={(e) => style({ width: Number(e.target.value) })}>
                {[...new Set([...WIDTHS, first.width])].sort((a, c) => a - c).map((w) => <option key={w} value={w}>{w} mm</option>)}
              </select>
            </div>
          </Row>
          <div className="py-1.5">
            <Segmented size="sm" label="Line type" value={first.dash} onChange={(v) => style({ dash: v })} options={DASHES.map((d) => ({ value: d, label: d === "solid" ? "Solid" : d === "dash" ? "Dashed" : "Dotted" }))} />
          </div>
        </>
      )}
      {fillable && (
        <Row label="Fill">
          <div className="flex items-center gap-1.5">
            <input type="checkbox" aria-label="Fill the shape" checked={!!els.find((e) => e.kind !== "text")?.fill} onChange={(e) => change((x) => (x.kind === "text" ? x : { ...x, fill: e.target.checked ? x.stroke ?? "#9aa0a8" : null }))} className="size-3.5 accent-[var(--accent)]" />
            <input type="color" aria-label="Fill colour" value={els.find((e) => e.kind !== "text")?.fill ?? "#9aa0a8"} onChange={(e) => change((x) => (x.kind === "text" ? x : { ...x, fill: e.target.value }), key("fill"))} className="h-7 w-9 cursor-pointer rounded border border-border bg-surface p-0.5" />
            <input type="range" min={0.05} max={1} step={0.05} aria-label="Fill opacity" value={first.fillOpacity} onChange={(e) => style({ fillOpacity: Number(e.target.value) }, key("fillOpacity"))} className="ts-range w-20" />
          </div>
        </Row>
      )}
      {els.length === 1 && first.kind === "text" && (
        <>
          <Row label="Text"><input aria-label="Text content" defaultValue={first.text} key={first.id} onBlur={(e) => { const v = e.target.value.trim().slice(0, 500); if (v && v !== first.text) style({ text: v }); }} className={cn(smallInput, "w-40 text-left font-sans")} /></Row>
          <Row label="Colour"><input type="color" aria-label="Text colour" value={first.fill ?? "#1f2328"} onChange={(e) => style({ fill: e.target.value }, key("textColor"))} className="h-7 w-9 cursor-pointer rounded border border-border bg-surface p-0.5" /></Row>
          <NumberRow label="Height" unit="m" value={first.size ?? 1} min={0.01} onChange={(v) => style({ size: v })} />
          <NumberRow label="Angle" unit="°" value={first.angle ?? 0} min={-360} onChange={(v) => style({ angle: v })} />
        </>
      )}
      {els.length === 1 && first.kind === "circle" && <NumberRow label="Radius" unit="m" value={first.r ?? 0} min={0.001} onChange={(v) => style({ r: v })} />}
      <Row label="Opacity">
        <input type="range" min={0.05} max={1} step={0.05} aria-label="Opacity of the selection" value={first.opacity} onChange={(e) => style({ opacity: Number(e.target.value) }, key("opacity"))} className="ts-range w-28" />
      </Row>
      <div className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-2">
        <span className="text-xs text-muted">Rotate</span>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="outline" icon={<RotateCcw className="size-3.5" />} onClick={() => change((e) => rotate(e, center, Number(angle) || 0))} title="Anticlockwise">Left</Button>
          <input aria-label="Rotation angle" inputMode="decimal" value={angle} onChange={(e) => setAngle(e.target.value)} className={cn(smallInput, "h-7 w-14")} />
          <span className="text-xs text-muted">°</span>
          <Button size="xs" variant="outline" icon={<RotateCw className="size-3.5" />} onClick={() => change((e) => rotate(e, center, -(Number(angle) || 0)))} title="Clockwise">Right</Button>
        </div>
        <span className="text-xs text-muted">Scale</span>
        <div className="flex items-center gap-1">
          <input aria-label="Scale in percent" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} className={cn(smallInput, "h-7 w-16")} />
          <span className="text-xs text-muted">%</span>
          <Button size="xs" variant="outline" onClick={() => { const k = Number(pct) / 100; if (k > 0 && k !== 1) change((e) => scale(e, center, k)); }}>Apply</Button>
        </div>
        <span className="text-xs text-muted">Mirror</span>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="outline" icon={<FlipHorizontal2 className="size-3.5" />} onClick={() => change((e) => mirror(e, center, "x"))}>Left–right</Button>
          <Button size="xs" variant="outline" icon={<FlipVertical2 className="size-3.5" />} onClick={() => change((e) => mirror(e, center, "y"))}>Up–down</Button>
        </div>
        <span className="text-xs text-muted">Order</span>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="outline" icon={<BringToFront className="size-3.5" />} onClick={() => order(true)}>To front</Button>
          <Button size="xs" variant="outline" icon={<SendToBack className="size-3.5" />} onClick={() => order(false)}>To back</Button>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" icon={<Copy className="size-4" />} onClick={actions.duplicate}>Duplicate</Button>
        <Button size="sm" variant="outline" icon={<Trash2 className="size-4" />} onClick={actions.remove}>Delete</Button>
      </div>
    </PanelSection>
  );
}

function LookSection({ plan, onPrefs }: { plan: Plan; onPrefs: (patch: Partial<Plan>) => void }) {
  const st = plan.style;
  const set = (patch: Partial<Plan["style"]>) => onPrefs({ style: { ...st, ...patch } });
  return (
    <PanelSection title="Presentation" description="How the plan looks in the Presentation view and its download: textures, trees, roofs and shadows from one light.">
      <Row label="Light from">
        <select aria-label="Light from" className={smallSelect} value={LIGHTS.find(([, a]) => a === st.light)?.[1] ?? st.light} onChange={(e) => set({ light: Number(e.target.value) })}>
          {LIGHTS.map(([n, a]) => <option key={n} value={a}>{n}</option>)}
          {!LIGHTS.some(([, a]) => a === st.light) && <option value={st.light}>{st.light}°</option>}
        </select>
      </Row>
      <Row label="Sun height" hint="Lower means longer shadows">
        <input type="range" min={10} max={75} step={1} aria-label="Sun height" value={st.sunHeight} onChange={(e) => set({ sunHeight: Number(e.target.value) })} className="ts-range w-28" />
      </Row>
      <Switch checked={st.shadows} onChange={(v) => set({ shadows: v })} label="Shadows" />
      <Switch checked={st.textures} onChange={(v) => set({ textures: v })} label="Textures" />
      <Switch checked={st.grain} onChange={(v) => set({ grain: v })} label="Paper grain" />
      <Row label="Colour">
        <input type="range" min={0} max={1.6} step={0.05} aria-label="Colour strength" value={st.saturation} onChange={(e) => set({ saturation: Number(e.target.value) })} className="ts-range w-28" />
      </Row>
      <Row label="Brightness">
        <input type="range" min={0.7} max={1.3} step={0.02} aria-label="Brightness" value={st.brightness} onChange={(e) => set({ brightness: Number(e.target.value) })} className="ts-range w-28" />
      </Row>
    </PanelSection>
  );
}

const QUALITY_NAME: Record<QualityPreset, string> = { draft: "Draft", standard: "Standard", high: "High", ultra: "Ultra" };

function DownloadSection({ plan, onPrefs, onExport, onSave, saving, exporting, fit }: { plan: Plan; onPrefs: (patch: Partial<Plan>) => void; onExport: () => void; onSave?: () => void; saving?: boolean; exporting: boolean; fit: Box | null }) {
  const o = plan.sheet;
  const set = (patch: Partial<Plan["sheet"]>) => onPrefs({ sheet: { ...o, ...patch } });
  const presentation = plan.style.view === "presentation";
  const g = planSheetGeometry(plan, fit);
  const bigger = g.fits ? [] : papersThatFit(o, sheetContent(plan, fit));
  const vectorOnly = o.format === "dxf" || (!presentation && (o.format === "pdf" || o.format === "svg"));
  // the dpi limit applies to the frame (presentation in PDF/SVG) or the whole page (PNG/JPEG)
  const maxDpi = vectorOnly ? Infinity : presentation && (o.format === "pdf" || o.format === "svg") ? maxRasterDpi(g.frame.w, g.frame.h) : maxRasterDpi(g.W, g.H);
  const preset = presetOf(o.dpi);
  const off = new Set(o.omit);
  const toggle = (key: string, on: boolean) => set({ omit: on ? o.omit.filter((k) => k !== key) : [...o.omit, key] });
  return (
    <PanelSection title="Download" description={`The ${presentation ? "presentation" : "drawing"} view on a sheet with a title strip, scale bar and north arrow.`}>
      <Row label="Paper">
        <div className="flex items-center gap-1.5">
          <select aria-label="Paper size for the plan" className={smallSelect} value={o.paper} onChange={(e) => set({ paper: e.target.value as Plan["sheet"]["paper"] })}>
            {(["A4", "A3", "A2", "A1", "A0"] as const).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select aria-label="Orientation" className={smallSelect} value={o.orientation} onChange={(e) => set({ orientation: e.target.value as Plan["sheet"]["orientation"] })}>
            <option value="auto">Auto</option>
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>
        </div>
      </Row>
      <Row label="Scale">
        <select aria-label="Scale of the plan" className={smallSelect} value={o.scale ?? "fit"} onChange={(e) => set({ scale: e.target.value === "fit" ? null : Number(e.target.value) })}>
          <option value="fit">Fit the drawing</option>
          {SHEET_SCALES.map((n) => <option key={n} value={n}>1:{n.toLocaleString("en-US")}</option>)}
        </select>
      </Row>
      <p className="mb-2 text-[11px] text-muted" data-testid="sheet-scale-note">
        {o.scale == null ? `Fits at 1:${g.fitScale.toLocaleString("en-US")}. ` : ""}1 m on the ground = {+(1000 / g.scale).toFixed(2)} mm on paper.
      </p>
      {!g.fits && (
        <div role="alert" className="mb-2 rounded-lg bg-warning-soft px-2.5 py-2 text-[11px] text-warning" data-testid="sheet-fit-warning">
          At 1:{g.scale.toLocaleString("en-US")} the drawing is {Math.round(g.drawing[0])} × {Math.round(g.drawing[1])} mm, larger than the {Math.round(g.frame.w)} × {Math.round(g.frame.h)} mm frame on {o.paper}; its edges would be cut off.
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button type="button" className="rounded-md border border-warning/40 px-2 py-0.5 font-medium hover:bg-warning/10" onClick={() => set({ scale: g.fitScale })}>Use 1:{g.fitScale.toLocaleString("en-US")}</button>
            {bigger.slice(0, 2).map((p) => <button key={p} type="button" className="rounded-md border border-warning/40 px-2 py-0.5 font-medium hover:bg-warning/10" onClick={() => set({ paper: p })}>Use {p}</button>)}
          </div>
        </div>
      )}
      <Row label="Format">
        <select aria-label="Format of the plan" className={smallSelect} value={o.format} onChange={(e) => set({ format: e.target.value as Plan["sheet"]["format"] })}>
          <option value="pdf">PDF</option>
          <option value="svg">SVG</option>
          <option value="png">PNG</option>
          <option value="jpg">JPEG</option>
          <option value="dxf">DXF (CAD, real coordinates)</option>
        </select>
      </Row>
      <p className="mb-2 text-[11px] text-muted" data-testid="sheet-format-note">
        {o.format === "dxf"
          ? "The drawing in real-world metres for AutoCAD, ArchiCAD or Revit: UTM eastings and northings when the plan is on the map, one CAD layer per plan layer. No sheet, fills or pictures."
          : vectorOnly
          ? `Vector: lines and text stay sharp at any zoom and can be edited in Illustrator or Inkscape. Resolution does not apply.`
          : presentation && (o.format === "pdf" || o.format === "svg")
            ? "The presentation is an image (textures and shadows) at the resolution below; the frame, title and scale bar stay vector."
            : "An image of the whole sheet at the resolution below."}
      </p>
      {!vectorOnly && (
        <>
          <Row label="Quality">
            <div className="flex items-center gap-1.5">
              <select aria-label="Image quality" className={smallSelect} value={preset} onChange={(e) => e.target.value !== "custom" && set({ dpi: QUALITY_PRESETS[e.target.value as QualityPreset] })}>
                {(Object.keys(QUALITY_PRESETS) as QualityPreset[]).map((q) => <option key={q} value={q}>{QUALITY_NAME[q]} ({QUALITY_PRESETS[q]})</option>)}
                <option value="custom" disabled={preset !== "custom"}>Custom</option>
              </select>
              <select aria-label="Resolution" className={smallSelect} value={o.dpi} onChange={(e) => set({ dpi: Number(e.target.value) })}>
                {DPI_CHOICES.map((d) => <option key={d} value={d}>{d} dpi</option>)}
              </select>
            </div>
          </Row>
          {o.dpi > maxDpi && (
            <p role="alert" className="mb-2 rounded-lg bg-warning-soft px-2.5 py-2 text-[11px] text-warning" data-testid="sheet-dpi-warning">
              {o.dpi} dpi on {o.paper} needs more pixels than a browser can draw; the file will be made at {maxDpi} dpi. Choose PDF or SVG of the drawing view for a vector sheet.
            </p>
          )}
        </>
      )}
      {o.format === "jpg" && (
        <Row label="JPEG quality">
          <select aria-label="JPEG quality" className={smallSelect} value={o.jpegQuality} onChange={(e) => set({ jpegQuality: Number(e.target.value) })}>
            {[0.6, 0.75, 0.85, 0.9, 0.95, 1].map((q) => <option key={q} value={q}>{Math.round(q * 100)}%</option>)}
          </select>
        </Row>
      )}
      {o.format === "png" && <Switch checked={o.transparent} onChange={(v) => set({ transparent: v })} label="Transparent background" description={presentation ? "Around the frame; the presentation itself stays opaque" : "No white paper behind the drawing"} />}
      <Row label="Drawing no.">
        <input key={o.number} aria-label="Drawing number" defaultValue={o.number} maxLength={40} placeholder="e.g. A-101" className={cn(smallInput, "w-28")}
          onBlur={(e) => e.target.value.trim() !== o.number && set({ number: e.target.value.trim() })} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      </Row>
      <details className="mt-2 rounded-lg border border-border px-2.5 py-1.5" data-testid="sheet-include">
        <summary className="cursor-pointer text-xs font-medium text-fg">On the sheet {o.omit.length ? `(${o.omit.length} left off)` : ""}</summary>
        <div className="mt-1.5 space-y-0.5 pb-1">
          <p className="text-[11px] text-muted">Surroundings</p>
          {SURROUNDINGS.filter(([k]) => presentation || k !== "trees").map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!off.has(`u:${k}`)} onChange={(e) => toggle(`u:${k}`, e.target.checked)} />{label}</label>
          ))}
          <p className="pt-1 text-[11px] text-muted">Plan layers</p>
          {plan.layers.filter((l) => l.visible).map((l) => (
            <label key={l.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!off.has(`l:${l.id}`)} onChange={(e) => toggle(`l:${l.id}`, e.target.checked)} /><span className="truncate">{l.name}</span></label>
          ))}
        </div>
      </details>
      <Button className="mt-3 w-full" icon={<Download className="size-4" />} onClick={onExport} loading={exporting}>Download the plan</Button>
      {onSave && <SaveButton className="mt-2" onSave={onSave} saving={saving} disabled={exporting} />}
    </PanelSection>
  );
}

function NumberRow({ label, unit, value, min, onChange }: { label: string; unit: string; value: number; min: number; onChange: (v: number) => void }) {
  return (
    <Row label={label}>
      <div className="flex items-center gap-1.5">
        <input key={value} inputMode="decimal" aria-label={label} defaultValue={+value.toFixed(3)} className={cn(smallInput, "w-20")}
          onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v >= min && v !== value) onChange(Math.round(v * 1000) / 1000); }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        <span className="w-4 text-xs text-muted">{unit}</span>
      </div>
    </Row>
  );
}
