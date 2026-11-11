"use client";

import { ExternalLink, RotateCcw, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import {
  BUILDING_CATEGORIES, BUILDING_MODE_NAMES, BUILDING_MODES, categoryLabel, classesFor, NOT_MAPPED,
  type BuildingEdit, type BuildingMode,
} from "@/lib/geo/building-style";
import { smallInput, smallSelect } from "./ui";

/** What the map knows about a building (the properties the engine puts on its outline). */
export interface BuildingInfo {
  id: string; name: string; cls: string; cat: string;
  /** total height above ground, floors (mapped or estimated), storey height, year, footprint */
  h: number; fl: number; flm: boolean; lh: number; yr: number; ar: number;
  edited: boolean;
  /** the category is a guess from the land use around the building */
  inferred: boolean;
}

export function buildingInfo(p: Record<string, unknown>): BuildingInfo {
  const n = (k: string) => Number(p[k]) || 0;
  return {
    id: String(p.id), name: String(p.name ?? ""), cls: String(p.cls ?? ""), cat: String(p.cat ?? NOT_MAPPED.key),
    h: n("h"), fl: n("fl"), flm: !!n("flm"), lh: n("lh") || 3, yr: n("yr"), ar: n("ar"), edited: !!n("ed"), inferred: !!n("inf"),
  };
}

/** Colour mode buttons and the legend; a legend chip hides or shows its class. */
export function BuildingBar({ mode, setMode, hidden, setHidden, counts }: {
  mode: BuildingMode; setMode: (m: BuildingMode) => void;
  hidden: string[]; setHidden: (h: string[]) => void;
  /** buildings per class in this mode, to leave out empty classes */
  counts: Record<string, number>;
}) {
  const classes = classesFor(mode).filter((c) => counts[c.key]);
  return (
    <div className="pointer-events-auto flex max-w-full flex-col items-center gap-1.5">
      <div role="radiogroup" aria-label="Colour buildings by" className="flex max-w-full overflow-x-auto rounded-full border border-border bg-surface p-1 shadow-soft">
        {BUILDING_MODES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setHidden([]); }}
            className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium", mode === m ? "bg-accent text-accent-fg" : "text-muted hover:text-fg")}>
            {BUILDING_MODE_NAMES[m]}
          </button>
        ))}
      </div>
      {classes.length > 0 && (
        <div className="flex max-w-full gap-1.5 overflow-x-auto pb-0.5" data-testid="building-legend">
          {classes.map((c) => {
            const off = hidden.includes(c.key);
            return (
              <button key={c.key} type="button" aria-pressed={!off} title={off ? "Show these buildings" : "Hide these buildings"}
                onClick={() => setHidden(off ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])}
                className={cn("flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border bg-surface px-2.5 py-1 text-xs shadow-soft", off ? "border-border text-subtle line-through" : "border-accent/40 text-fg")}>
                <span className="size-2.5 rounded-full" style={{ background: off ? "transparent" : c.color, boxShadow: `inset 0 0 0 1.5px ${c.color}` }} />
                {c.label}
                <span className="tabular-nums text-subtle">{counts[c.key]}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** A number field that reports on Enter or when it is left, so the site is not rebuilt per keystroke. */
function NumField({ label, value, onCommit, step = 1, min, max, unit, testid }: {
  label: string; value: number | null; onCommit: (v: number | null) => void; step?: number; min: number; max: number; unit?: string; testid?: string;
}) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [was, setWas] = useState(value);
  if (was !== value) { setWas(value); setText(value == null ? "" : String(value)); }
  const commit = () => {
    const t = text.trim();
    if (!t) { if (value != null) onCommit(null); return; }
    const v = Number(t.replace(",", "."));
    if (!Number.isFinite(v) || v < min || v > max) { setText(value == null ? "" : String(value)); return; }
    if (v !== value) onCommit(v);
  };
  return (
    <label className="flex items-center justify-between gap-3 py-1 text-sm">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-1.5">
        <input inputMode="decimal" aria-label={label} data-testid={testid} value={text} step={step} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setText(value == null ? "" : String(value)); }}
          className={cn(smallInput, "w-20 rounded-full")} />
        {unit && <span className="w-5 text-xs text-subtle">{unit}</span>}
      </span>
    </label>
  );
}

const osmLink = (id: string) => {
  const m = /^([nwr])(\d+)/.exec(id);
  return m ? `https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[m[1] as "n" | "w" | "r"]}/${m[2]}` : null;
};

/** The selected building: category, floors and heights to correct, and what is known about it. */
export function BuildingCard({ info, edit, onEdit, onReset, onClose }: {
  info: BuildingInfo; edit: BuildingEdit | undefined;
  onEdit: (e: BuildingEdit) => void; onReset: () => void; onClose: () => void;
}) {
  const cat = BUILDING_CATEGORIES.find((c) => c.key === info.cat);
  const link = osmLink(info.id);
  const tiles = /^t\d/.test(info.id);
  // floors × storey height = total height: changing one keeps the others in step
  const setFloors = (v: number | null) => { if (!v) return; const lh = edit?.levelHeight ?? info.lh; onEdit({ ...edit, levels: Math.round(v), levelHeight: lh, height: r1(Math.round(v) * lh) }); };
  const setStorey = (v: number | null) => { if (!v) return; onEdit({ ...edit, levelHeight: v, levels: info.fl, height: r1(info.fl * v) }); };
  const setHeight = (v: number | null) => { if (!v) return; const lh = edit?.levelHeight ?? info.lh; onEdit({ ...edit, height: v, levels: Math.max(1, Math.round(v / lh)), levelHeight: lh }); };
  return (
    <div data-testid="building-card" className="pointer-events-auto flex max-h-full w-72 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-float">
      <div className="flex items-start justify-between gap-2 px-4 pb-2 pt-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold">{info.name || categoryLabel(info.cat)}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className={cn("rounded-full px-2 py-0.5 font-medium", info.edited ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted")}>{info.edited ? "Edited" : tiles ? "Map tiles" : "OpenStreetMap"}</span>
            {info.name && <span className="flex items-center gap-1 text-muted"><span className="size-2 rounded-full" style={{ background: (cat ?? NOT_MAPPED).color }} />{categoryLabel(info.cat)}</span>}
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close the building card" className="rounded-full p-1 text-muted hover:bg-surface-2 hover:text-fg"><X className="size-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        <h4 className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-subtle">Height</h4>
        <div className="mt-1 rounded-xl border border-accent/25 bg-accent/5 px-3 py-1.5">
          <NumField label="Floors" value={info.fl} onCommit={setFloors} min={1} max={300} testid="building-floors" />
          <NumField label="Floor height" value={r1(edit?.levelHeight ?? info.lh)} onCommit={setStorey} min={2} max={10} step={0.1} unit="m" testid="building-storey" />
          <NumField label="Total height" value={info.h} onCommit={setHeight} min={1} max={1000} step={0.1} unit="m" testid="building-height" />
          {!info.edited && <p className="pb-1 text-[11px] text-subtle">{info.flm ? "Floors mapped in OpenStreetMap." : "Floors estimated from the height."}</p>}
        </div>
        <h4 className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-subtle">Attributes</h4>
        <label className="flex items-center justify-between gap-3 py-1.5 text-sm">
          <span className="text-muted">Category</span>
          <select aria-label="Building category" value={edit?.use ?? info.cat} className={cn(smallSelect, "w-40 rounded-full")}
            onChange={(e) => { const v = e.target.value; const { use: _u, ...rest } = edit ?? {}; void _u; onEdit(v === NOT_MAPPED.key ? rest : { ...rest, use: v }); }}>
            {info.cat === NOT_MAPPED.key && !edit?.use && <option value={NOT_MAPPED.key}>Not mapped</option>}
            {BUILDING_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        {info.inferred && !edit?.use && <p className="-mt-0.5 pb-1 text-[11px] text-subtle" data-testid="building-inferred">Not mapped: guessed from the land use around it. Choose a category to set it.</p>}
        <NumField label="Year built" value={info.yr || null} min={1000} max={2100} testid="building-year"
          onCommit={(v) => { const { year: _y, ...rest } = edit ?? {}; void _y; onEdit(v ? { ...rest, year: Math.round(v) } : rest); }} />
        <dl className="mt-1 space-y-1.5 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-muted">Mapped as</dt><dd className="truncate">{info.cls === "yes" ? "Building" : info.cls.replace(/_/g, " ")}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Footprint</dt><dd className="tabular-nums">{info.ar.toLocaleString("en-US")} m²</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Floor area (est.)</dt><dd className="tabular-nums">{(info.ar * info.fl).toLocaleString("en-US")} m²</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Source</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">OpenStreetMap <ExternalLink className="size-3" /></a> : "Map tiles"}</dd></div>
        </dl>
        {info.edited && (
          <button type="button" onClick={onReset} className="mt-3 flex items-center gap-1.5 text-xs font-medium text-muted hover:text-fg"><RotateCcw className="size-3.5" />Back to the mapped values</button>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-subtle">
          {tiles ? "This building came from simplified map tiles, so a change may not find it again next time." : "Changes are saved with the project and used by the 3D view, shadows, sun hours, diagrams and exports."}
        </p>
      </div>
    </div>
  );
}
