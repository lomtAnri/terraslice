"use client";

import { Eye, PencilLine, ScanLine, Trash2, CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import type { SectionProfile } from "@/lib/geo/section";
import { MAX_SECTIONS, type Section } from "@/lib/settings";
import type { MapMode } from "./map-view";
import { PanelSection, smallSelect } from "./ui";

export function SectionsPanel({ sections, profiles, active, setActive, mode, setMode, ready, updateSection, removeSection, exportSection, busy, canSave }: {
  sections: Section[];
  profiles: Record<string, SectionProfile>;
  active: string | null;
  setActive: (id: string | null) => void;
  mode: MapMode;
  setMode: (m: MapMode) => void;
  ready: boolean;
  updateSection: (id: string, patch: Partial<Section>) => void;
  removeSection: (id: string) => void;
  exportSection: (id: string, format: "dxf" | "pdf" | "svg" | "csv", save?: boolean) => void;
  /** offer "Save" next to the downloads (signed in, storage configured) */
  canSave?: boolean;
  busy: string | null;
}) {
  const full = sections.length >= MAX_SECTIONS;
  return (
    <div>
      <PanelSection title="Site sections" description="Cut through the terrain. Buildings on the line are drawn cut; buildings and trees behind it are drawn in elevation.">
        <Button className="w-full" variant={mode === "draw-section" ? "primary" : "outline"} icon={<ScanLine className="size-4" />} disabled={!ready || full} onClick={() => setMode(mode === "draw-section" ? "idle" : "draw-section")} aria-pressed={mode === "draw-section"}>
          {mode === "draw-section" ? "Click start, then end point…" : full ? `Up to ${MAX_SECTIONS} sections` : "Draw a section"}
        </Button>
        {!ready && <p className="mt-2 text-xs text-muted">Generate the preview first — sections are cut through the loaded terrain.</p>}
      </PanelSection>
      {sections.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <ScanLine className="mx-auto size-6 text-subtle" />
          <p className="mt-2 text-sm text-muted">No sections yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {sections.map((s) => {
            const p = profiles[s.id];
            return (
              <li key={s.id} className={cn("px-5 py-4", active === s.id && "bg-accent-soft/40")}>
                <div className="flex items-center gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-fg text-xs font-bold text-bg">{s.name}</span>
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">Section name</span>
                    <input value={s.name} maxLength={24} onChange={(e) => updateSection(s.id, { name: e.target.value.trimStart() })} onBlur={() => { if (!s.name.trim()) updateSection(s.id, { name: "S" }); }} className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium hover:border-border focus:border-accent focus:outline-none" />
                  </label>
                  <button type="button" onClick={() => setActive(active === s.id ? null : s.id)} className={cn("rounded-md p-1.5 hover:bg-surface-2", active === s.id ? "text-accent" : "text-muted")} aria-label={active === s.id ? `Hide profile ${s.name}` : `Show profile ${s.name}`} aria-pressed={active === s.id}>
                    <Eye className="size-4" />
                  </button>
                  <button type="button" onClick={() => removeSection(s.id)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete section ${s.name}`}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="mt-1 pl-9 font-mono text-xs text-muted">
                  {p ? `${p.length.toFixed(0)} m · ${p.minZ.toFixed(0)}–${p.maxZ.toFixed(0)} m · ${p.cuts.length} cut, ${p.behind.length} behind` : ready ? <span className="inline-flex items-center gap-1"><Spinner className="size-3" /> computing</span> : "not computed"}
                </p>
                <div className="mt-3 space-y-2 pl-9">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">Looking</span>
                    <div className="w-40"><Segmented size="sm" label="Viewing side" value={s.side} onChange={(v) => updateSection(s.id, { side: v })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} /></div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">Depth behind</span>
                    <select aria-label="Elevation depth" className={smallSelect} value={s.depth} onChange={(e) => updateSection(s.id, { depth: Number(e.target.value) })}>
                      {[0, 10, 25, 50, 100, 200, 500].map((d) => <option key={d} value={d}>{d === 0 ? "Cut only" : `${d} m`}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">Vertical scale</span>
                    <select aria-label="Vertical exaggeration" className={smallSelect} value={s.exaggeration} onChange={(e) => updateSection(s.id, { exaggeration: Number(e.target.value) })}>
                      {[1, 1.5, 2, 3, 5, 10].map((x) => <option key={x} value={x}>{x}×</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(["dxf", "pdf", "svg", "csv"] as const).map((f) => (
                      <Button key={f} size="xs" variant="subtle" disabled={!ready || !!busy} loading={busy === `${s.id}:${f}`} onClick={() => exportSection(s.id, f)}>{f.toUpperCase()}</Button>
                    ))}
                  </div>
                  {canSave && (
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Save ${s.name} to my files`}>
                      <span className="flex items-center gap-1 text-xs text-muted"><CloudUpload className="size-3.5" />Save</span>
                      {(["dxf", "pdf", "svg", "csv"] as const).map((f) => (
                        <Button key={f} size="xs" variant="outline" disabled={!ready || !!busy} loading={busy === `${s.id}:${f}:save`} onClick={() => exportSection(s.id, f, true)} aria-label={`Save ${f.toUpperCase()} to my files`}>{f.toUpperCase()}</Button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {sections.length > 0 && <p className="flex items-center gap-1.5 px-5 py-4 text-xs text-muted"><PencilLine className="size-3.5" />Click a section line on the map to show its profile.</p>}
    </div>
  );
}
