"use client";

import { Crosshair, MousePointerClick, Move, PenLine, RotateCcw, Square, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { compass, fmtArea, fmtLength, fromShown, lengthFrom, lengthIn, RULE_PRESET_KEYS, RULE_PRESETS, toShown, type EdgeKind, type ParcelAnalysis, type RuleField, type UnitSystem } from "@/lib/geo/parcel";
import type { Settings } from "@/lib/settings";
import { PanelSection, Row, smallInput, smallSelect } from "./ui";

type P = Settings["parcel"];
const KINDS: EdgeKind[] = ["front", "side", "rear"];
const MAX_EDGE_ROWS = 40;

export function ParcelPanel({ settings, update, analysis, ready, hasImports, mode, onDraw, onPick, onEdit, onUndo, canUndo, onZoom, onUseAsArea, outsideArea }: {
  settings: Settings;
  update: (fn: (s: Settings) => Settings) => void;
  analysis: ParcelAnalysis | null;
  /** the preview is generated: streets, buildings and terrain are known */
  ready: boolean;
  hasImports: boolean;
  mode: "idle" | "draw-parcel" | "pick-parcel" | string;
  onDraw: () => void;
  onPick: () => void;
  /** move, add and remove corners on the map */
  onEdit: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onZoom: () => void;
  onUseAsArea: () => void;
  /** the parcel is not inside the area (or there is no area) */
  outsideArea: boolean;
}) {
  const p = settings.parcel;
  const u = p.units;
  const set = (patch: Partial<P>) => update((s) => ({ ...s, parcel: { ...s.parcel, ...patch } }));
  const preset = RULE_PRESETS[p.preset];
  const a = analysis;

  const tools = (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={mode === "draw-parcel" ? "primary" : "outline"} icon={<PenLine className="size-4" />} onClick={onDraw}>{mode === "draw-parcel" ? "Drawing… (Esc to stop)" : p.ring ? "Draw again" : "Draw on the map"}</Button>
      <Button size="sm" variant={mode === "pick-parcel" ? "primary" : "outline"} icon={<MousePointerClick className="size-4" />} onClick={onPick} disabled={!hasImports}>{mode === "pick-parcel" ? "Click a shape…" : "Pick from a file"}</Button>
      {p.ring && <Button size="sm" variant={mode === "edit-parcel" ? "primary" : "outline"} icon={<Move className="size-4" />} onClick={onEdit}>{mode === "edit-parcel" ? "Done editing" : "Edit corners"}</Button>}
      {p.ring && mode === "edit-parcel" && <Button size="sm" variant="ghost" icon={<Undo2 className="size-4" />} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl/Cmd+Z)">Undo</Button>}
    </div>
  );

  if (!p.ring) {
    return (
      <PanelSection title="Parcel" description="Draw the plot boundary on the map, or pick a closed shape from an imported DXF, KML or GeoJSON file. Works anywhere in the world.">
        {tools}
        {!hasImports && <p className="mt-2 text-[11px] text-muted">To pick from a file, import it in Layers first.</p>}
      </PanelSection>
    );
  }

  const ruleInput = (field: RuleField) => {
    const f = preset.formats[field];
    return (
      <Row label={preset.names[field]}>
        <div className="flex items-center gap-1.5">
          <input key={`${p.preset}-${field}`} inputMode="decimal" aria-label={preset.names[field]} placeholder="—" defaultValue={toShown(p.rules[field], f)}
            onChange={(e) => set({ rules: { ...p.rules, [field]: fromShown(e.target.value, f) } })} className={cn(smallInput, "w-20")} />
          <span className="w-4 text-xs text-muted">{f === "pct" ? "%" : "×"}</span>
        </div>
      </Row>
    );
  };
  const numInput = (label: string, value: number | null, onChange: (v: number | null) => void, unit: string, int = false) => (
    <Row label={label}>
      <div className="flex items-center gap-1.5">
        <input inputMode="decimal" aria-label={label} placeholder="—" defaultValue={value ?? ""} key={`${label}-${u}`}
          onChange={(e) => { const v = parseFloat(e.target.value.replace(",", ".")); onChange(Number.isFinite(v) && v >= 0 ? (int ? Math.max(1, Math.round(v)) : v) : null); }} className={cn(smallInput, "w-20")} />
        <span className="w-4 text-xs text-muted">{unit}</span>
      </div>
    </Row>
  );
  const L = a?.limits;
  const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
  const edges = a?.edges ?? [];
  const setKind = (i: number, k: EdgeKind) => set({ kinds: edges.map((e, j) => (j === i ? k : e.kind)) });

  return (
    <div>
      <PanelSection title="Parcel" description={p.source ?? undefined}>
        {tools}
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
          <button type="button" className="inline-flex items-center gap-1 text-accent hover:underline" onClick={onZoom}><Crosshair className="size-3.5" />Zoom to parcel</button>
          <button type="button" className="inline-flex items-center gap-1 text-accent hover:underline" onClick={onUseAsArea}><Square className="size-3.5" />Set the area around it</button>
          <button type="button" className="inline-flex items-center gap-1 text-muted hover:text-danger" onClick={() => set({ ring: null, source: null, kinds: null })}><Trash2 className="size-3.5" />Remove</button>
        </div>
        {mode === "edit-parcel" && <p className="mt-2 text-[11px] text-muted">Drag a corner to move it, drag the dot in the middle of a side to add a corner, and double-click a corner to remove it. The figures update as you go.</p>}
        {outsideArea && <p className="mt-2 rounded-lg bg-warning/10 p-2 text-[11px]">The parcel is not inside the area, so streets, buildings and terrain are not known for it. Set the area around it and generate the preview.</p>}
        {a && !a.valid && <p className="mt-2 flex gap-1.5 text-xs text-danger"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />The boundary crosses itself, so areas may be wrong. Draw it again.</p>}
      </PanelSection>

      {a && (
        <PanelSection title="Size">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs" data-testid="parcel-size">
            <Fig k="Area" v={fmtArea(a.area, u)} />
            <Fig k="Perimeter" v={fmtLength(a.perimeter, u)} />
            <Fig k="Corners" v={String(edges.length)} />
            <Fig k="Longest side" v={fmtLength(Math.max(...edges.map((e) => e.length)), u)} />
            {a.terrain && <Fig k="Height difference" v={`${fmtLength(a.terrain.max - a.terrain.min, u)}`} />}
            {a.terrain && <Fig k="Average slope" v={`${a.terrain.slope.toFixed(1)} %`} />}
            {a.existing && <Fig k="Buildings on it" v={a.existing.count ? `${a.existing.count} · ${fmtArea(a.existing.footprint, u)}` : "None mapped"} />}
            {a.existing && a.existing.count > 0 && <Fig k="Built now" v={`${pct(a.existing.coverage)} · FAR ${a.existing.far.toFixed(2)}`} />}
          </dl>
          {!ready && <p className="mt-2 text-[11px] text-muted">Generate the preview to add the slope, the buildings on the parcel and the street sides.</p>}
        </PanelSection>
      )}

      {a?.terrain && (a.terrain.earthworks.parcel || a.terrain.earthworks.buildable) && (
        <PanelSection title="Earthworks (estimate)" description={"To level the ground to one flat platform at the height where cut and fill balance. From the elevation model (often 30 m pixels), so small banks and walls are not seen: an early estimate, not a survey quantity."}>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs" data-testid="parcel-earthworks">
            {([["Whole parcel", a.terrain.earthworks.parcel], ["Buildable area", a.terrain.earthworks.buildable]] as const).flatMap(([k, e]) => e ? [
              <Fig key={`${k}-l`} k={`${k}: platform`} v={`${fmtLength(e.level, u)} a.s.l.`} />,
              <Fig key={`${k}-v`} k={`${k}: cut = fill`} v={fmtVolume(e.cut, u)} />,
            ] : [])}
          </dl>
        </PanelSection>
      )}

      {a && (
        <PanelSection title="Sides" description={p.kinds ? "Front, side and rear set by hand." : a.frontFound ? `Front found from the street: ${[...new Set(edges.filter((e) => e.street).map((e) => e.street))].join(", ")}.` : ready ? "No street was found along the parcel. Mark the front sides by hand." : "Front sides are found from the streets once the preview is generated, or mark them by hand."}>
          {edges.length <= MAX_EDGE_ROWS ? (
            <table className="w-full text-xs" data-testid="parcel-sides">
              <thead className="text-[11px] text-muted"><tr><th className="py-1 text-left font-normal">#</th><th className="text-right font-normal">Length</th><th className="text-center font-normal">Faces</th><th className="text-right font-normal">Side</th></tr></thead>
              <tbody>
                {edges.map((e, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="py-1 text-muted">{i + 1}</td>
                    <td className="text-right font-mono tabular-nums">{fmtLength(e.length, u)}</td>
                    <td className="text-center">{compass(e.facing)}</td>
                    <td className="text-right">
                      <select aria-label={`Side ${i + 1}`} value={e.kind} onChange={(ev) => setKind(i, ev.target.value as EdgeKind)} className={cn(smallSelect, "py-0.5", e.kind === "front" && "font-semibold text-accent")}>
                        {KINDS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-xs text-muted">{edges.length} sides (a curved boundary): front, side and rear are found from the streets.</p>}
          {p.kinds && <button type="button" onClick={() => set({ kinds: null })} className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline"><RotateCcw className="size-3" />Find from the streets again</button>}
        </PanelSection>
      )}

      <PanelSection title="Setbacks" description="Distance to keep from each kind of side. The green dashed area on the map is what is left to build on.">
        <div className="space-y-2.5">
          {KINDS.map((k) => (
            <Row key={k} label={`${k[0].toUpperCase() + k.slice(1)} setback`}>
              <div className="flex items-center gap-1.5">
                <input type="number" min={0} step={0.5} aria-label={`${k} setback`} value={lengthIn(p.setbacks[k], u)}
                  onChange={(e) => { const v = Number(e.target.value); if (v >= 0) set({ setbacks: { ...p.setbacks, [k]: lengthFrom(v, u) } }); }} className={cn(smallInput, "w-20")} />
                <span className="w-4 text-xs text-muted">{u === "imperial" ? "ft" : "m"}</span>
              </div>
            </Row>
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Planning rules" description="Enter the numbers from your local zoning or building permit; the names follow the country you choose.">
        <div className="space-y-2.5">
          <Row label="Names">
            <select aria-label="Rule names" className={smallSelect} value={p.preset} onChange={(e) => set({ preset: e.target.value as P["preset"] })}>
              {RULE_PRESET_KEYS.map((k) => <option key={k} value={k}>{RULE_PRESETS[k].label}</option>)}
            </select>
          </Row>
          {ruleInput("coverage")}
          {ruleInput("far")}
          {ruleInput("green")}
          {numInput("Height limit", p.rules.maxHeight === null ? null : lengthIn(p.rules.maxHeight, u), (v) => set({ rules: { ...p.rules, maxHeight: v === null ? null : lengthFrom(v, u) } }), u === "imperial" ? "ft" : "m")}
          {numInput("Floors limit", p.rules.maxFloors, (v) => set({ rules: { ...p.rules, maxFloors: v } }), "", true)}
        </div>
      </PanelSection>

      {a && L && (
        <PanelSection title="What you can build">
          <dl className="space-y-1.5 text-xs" data-testid="parcel-limits">
            <Lim k="Buildable area (after setbacks)" v={`${fmtArea(a.buildableArea, u)} · ${pct(a.area ? a.buildableArea / a.area : 0)}`} />
            <Lim k="Largest footprint" v={L.footprint !== null ? fmtArea(L.footprint, u) : "—"} note={L.footprintBy === "coverage" ? `set by ${preset.names.coverage}` : "set by the setbacks"} />
            <Lim k="Largest floor area" v={L.floorArea !== null ? fmtArea(L.floorArea, u) : "—"} note={L.floorArea === null ? `enter ${preset.names.far}` : `set by ${preset.names.far}`} />
            {L.floorsToUseFar !== null && <Lim k="Floors to use it all" v={L.floorsToUseFar.toFixed(1)} note="on the largest footprint" />}
            {L.floorsAllowed !== null && <Lim k="Floors the height rules allow" v={String(L.floorsAllowed)} note={`${fmtLength(settings.buildings.levelHeight, u)} per floor, as in Layers`} />}
            {L.floorAreaWithHeight !== null && <Lim k="Floor area with the height limit" v={fmtArea(L.floorAreaWithHeight, u)} />}
            {L.green !== null && <Lim k="Smallest green area" v={fmtArea(L.green, u)} note={`set by ${preset.names.green}`} />}
          </dl>
          {L.conflict && <p className="mt-2 flex gap-1.5 text-xs text-danger"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />The largest footprint and the green area together are more than the parcel.</p>}
          <p className="mt-2 text-[11px] text-muted">A check of the numbers you entered, not a legal assessment: confirm with your local authority.</p>
        </PanelSection>
      )}

      <PanelSection title="Display">
        <div className="space-y-3">
          <Row label="Units">
            <Segmented value={u} onChange={(v) => set({ units: v })} options={[{ value: "metric" as const, label: "Metric" }, { value: "imperial" as const, label: "Imperial" }]} label="Units" size="sm" />
          </Row>
          <Switch checked={p.onDiagrams} onChange={(v) => set({ onDiagrams: v })} label="Show the parcel on the analysis diagrams" />
        </div>
      </PanelSection>
    </div>
  );
}

const fmtVolume = (m3: number, u: UnitSystem) => (u === "imperial" ? `${Math.round(m3 * 1.30795).toLocaleString("en-US")} yd³` : `${Math.round(m3).toLocaleString("en-US")} m³`);

function Fig({ k, v }: { k: string; v: string }) {
  return <div className="min-w-0"><dt className="text-[11px] text-muted">{k}</dt><dd className="truncate font-mono tabular-nums" title={v}>{v}</dd></div>;
}
function Lim({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-1.5 last:border-0">
      <dt className="min-w-0"><span>{k}</span>{note && <span className="block text-[11px] text-muted">{note}</span>}</dt>
      <dd className="shrink-0 font-mono tabular-nums">{v}</dd>
    </div>
  );
}
