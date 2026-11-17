"use client";

import { ArrowDown, ArrowUp, Eye, EyeOff, LandPlot, Shapes, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { Switch } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { RULE_PRESETS } from "@/lib/geo/parcel";
import { fmtValue } from "@/lib/massing/summary";
import { ZONES, type PlanElement, type ZoneKind } from "@/lib/plan/model";
import { CONTEXT_KINDS, type ContextKind, type ImportMeta } from "@/lib/settings";
import { PanelSection, smallInput, smallSelect } from "../ui";
import { NumIn, NumRow, type MassingCtx } from "./controls";

const ZONE_LABEL: Record<ZoneKind, string> = { nobuild: "No building", protected: "Protected (keep clear)", height: "Height limit" };
const KIND_LABEL: Record<ContextKind, string> = { context: "Context", boundary: "Property boundary", zoning: "Zoning", flood: "Flood", noise: "Noise", restricted: "Restricted area", utilities: "Utilities", heritage: "Heritage", other: "Other" };

export function SiteSection({ c }: { c: MassingCtx }) {
  const { settings: S, site } = c;
  const P = site.parcel;
  const R = site.parcelRules;
  const names = RULE_PRESETS[site.preset].names;
  const fmt = RULE_PRESETS[site.preset].formats;
  const rules = S.massing.rules;
  const setRules = (patch: Partial<typeof rules>) => c.update((s) => ({ ...s, massing: { ...s.massing, rules: { ...s.massing.rules, ...patch } } }));
  const zones = S.plan.elements.filter((e) => e.role === "zone");
  const sel = S.plan.elements.filter((e) => c.selection.includes(e.id));
  const shapes = sel.filter((e) => (e.kind === "polygon" || e.kind === "rect") && e.role !== "building" && e.role !== "zone" && e.pts.length >= 3);
  const changeEl = (id: string, patch: Partial<PlanElement>) => c.commitPlan({ ...S.plan, elements: S.plan.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) }, `zone:${id}:${Object.keys(patch).join()}`);
  const toZone = () => {
    const ids = new Set(shapes.map((e) => e.id));
    c.commitPlan({ ...S.plan, elements: S.plan.elements.map((e) => (ids.has(e.id) ? { ...e, role: "zone" as const, zone: "nobuild" as const, material: undefined, stroke: "#e5484d", fill: "#e5484d", fillOpacity: 0.12, dash: "dash" as const, hatch: "lines" as const, hatchSpacing: 2, hatchAngle: 45, text: e.text ?? "No-build zone" } : e)) });
  };
  const imports = S.imports;
  const setImport = (id: string, patch: Partial<ImportMeta>) => c.update((s) => ({ ...s, imports: s.imports.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
  const move = (i: number, d: -1 | 1) => c.update((s) => { const a = [...s.imports]; const j = i + d; if (j < 0 || j >= a.length) return s; [a[i], a[j]] = [a[j], a[i]]; return { ...s, imports: a }; });
  const show = (v: number | null, f: "pct" | "ratio") => (v === null ? "Not set" : f === "pct" ? fmtValue(v, "pct") : fmtValue(v, "ratio"));

  return (
    <>
      <PanelSection title="Parcel" description={P ? site.source ?? "Drawn on the map" : undefined}>
        {P ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs" data-testid="massing-parcel">
            <dt className="text-muted">Area</dt><dd className="text-right font-mono tabular-nums">{fmtValue(P.area, "m2")}</dd>
            <dt className="text-muted">Buildable after setbacks</dt><dd className="text-right font-mono tabular-nums">{fmtValue(site.buildableArea, "m2")}</dd>
          </dl>
        ) : (
          <EmptyState icon={<LandPlot />} title="No parcel yet" body="Draw or pick the parcel to check coverage, floor area ratio, setbacks and density." action={<Button size="sm" variant="outline" onClick={() => c.onOpenTab("parcel")}>Open the Parcel tab</Button>} />
        )}
      </PanelSection>
      <PanelSection title="Planning rules" description={`${RULE_PRESETS[site.preset].label} names. Set in the Parcel tab, checked against every scenario.`} action={<Button size="xs" variant="outline" onClick={() => c.onOpenTab("parcel")}>Edit</Button>}>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted">{names.coverage}</dt><dd className="text-right font-mono">{show(R.coverage, fmt.coverage)}</dd>
          <dt className="text-muted">{names.far}</dt><dd className="text-right font-mono">{show(R.far, fmt.far)}</dd>
          <dt className="text-muted">{names.green}</dt><dd className="text-right font-mono">{show(R.green, fmt.green)}</dd>
          <dt className="text-muted">Height limit</dt><dd className="text-right font-mono">{R.maxHeight !== null ? fmtValue(R.maxHeight, "m") : "Not set"}</dd>
          <dt className="text-muted">Most storeys</dt><dd className="text-right font-mono">{R.maxFloors ?? "Not set"}</dd>
          <dt className="text-muted">Setbacks</dt><dd className="text-right font-mono">{`${S.parcel.setbacks.front} / ${S.parcel.setbacks.side} / ${S.parcel.setbacks.rear} m`}</dd>
        </dl>
      </PanelSection>
      <PanelSection title="Site rules" description="Extra limits for this study. Leave a field empty to skip it.">
        <NumRow label="Building separation" hint="Smallest clear gap between buildings" unit="m" value={rules.minSeparation} min={0} max={500} nullable onChange={(v) => setRules({ minSeparation: v })} />
        <NumRow label="Largest footprint" hint="Of one building" unit="m²" value={rules.maxFootprint} min={1} max={1_000_000} nullable onChange={(v) => setRules({ maxFootprint: v })} />
        <NumRow label="Density" hint="Most dwellings per hectare" unit="/ha" value={rules.maxDensity} min={1} max={10_000} nullable onChange={(v) => setRules({ maxDensity: v })} />
        <Switch checked={rules.parking} onChange={(v) => setRules({ parking: v })} label="Check parking" description="Provided against required (assumptions in Feasibility)" />
      </PanelSection>
      <PanelSection title="Zones" description="Areas you draw where building is not allowed, must stay clear, or has a lower height limit.">
        {zones.length ? (
          <ul className="space-y-2" data-testid="zone-list">
            {zones.map((z) => (
              <li key={z.id} className="rounded-lg border border-border p-2">
                <div className="flex items-center gap-1.5">
                  <input aria-label="Zone name" defaultValue={z.text ?? ""} key={`zn-${z.id}-${z.text}`} onBlur={(e) => { const v = e.target.value.trim().slice(0, 80); if (v !== (z.text ?? "")) changeEl(z.id, { text: v || undefined }); }} className={cn(smallInput, "w-auto min-w-0 flex-1 text-left font-sans")} />
                  <button type="button" aria-label="Select zone" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" onClick={() => { c.setSelection([z.id]); c.setView("plan"); }}><Shapes className="size-3.5" /></button>
                  <button type="button" aria-label="Remove zone" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger" onClick={() => c.commitPlan({ ...S.plan, elements: S.plan.elements.filter((e) => e.id !== z.id) })}><Trash2 className="size-3.5" /></button>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <select aria-label="Zone kind" className={cn(smallSelect, "flex-1")} value={z.zone ?? "nobuild"} onChange={(e) => changeEl(z.id, { zone: e.target.value as ZoneKind, height: e.target.value === "height" ? z.height ?? 12 : z.height })}>
                    {ZONES.map((k) => <option key={k} value={k}>{ZONE_LABEL[k]}</option>)}
                  </select>
                  {z.zone === "height" && <NumIn label="Zone height limit" value={z.height ?? 12} min={0} max={1000} unit="m" onChange={(v) => changeEl(z.id, { height: v ?? 0 })} />}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-muted">No zones yet.</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="xs" variant="outline" onClick={() => c.onTool("polygon")}>Draw a shape</Button>
          <Button size="xs" variant="outline" disabled={!shapes.length} onClick={toZone} data-testid="make-zone">Selected shape → zone</Button>
        </div>
        <p className="mt-2 text-[11px] text-muted">Draw a closed shape on the plan, select it and turn it into a zone. A shape copied from an imported file works too.</p>
      </PanelSection>
      <PanelSection title="Context layers" description="Your imported files as overlays: what each shows, its source, date and credit, and drawing order.">
        {imports.length ? (
          <ul className="space-y-2" data-testid="context-layers">
            {imports.map((m, i) => (
              <li key={m.id} className="rounded-lg border border-border p-2">
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label={m.visible ? `Hide ${m.name}` : `Show ${m.name}`} onClick={() => setImport(m.id, { visible: !m.visible })} className="text-muted hover:text-fg">{m.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium" title={m.name}>{m.name}</span>
                  <button type="button" aria-label={`Move ${m.name} down`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-0.5 text-muted hover:text-fg disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
                  <button type="button" aria-label={`Move ${m.name} up`} disabled={i === imports.length - 1} onClick={() => move(i, 1)} className="rounded p-0.5 text-muted hover:text-fg disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <select aria-label={`What ${m.name} shows`} className={smallSelect} value={m.layerKind ?? "context"} onChange={(e) => setImport(m.id, { layerKind: e.target.value as ContextKind })}>
                    {CONTEXT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                  </select>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted">Opacity
                    <input type="range" min={0.1} max={1} step={0.05} value={m.opacity} aria-label={`Opacity of ${m.name}`} onChange={(e) => setImport(m.id, { opacity: Number(e.target.value) })} className="min-w-0 flex-1 accent-[var(--accent)]" />
                  </label>
                  <input aria-label={`Source of ${m.name}`} placeholder="Source (agency, dataset)" defaultValue={m.source ?? ""} key={`src-${m.id}-${m.source}`} onBlur={(e) => setImport(m.id, { source: e.target.value.trim().slice(0, 200) || undefined })} className={cn(smallInput, "w-full text-left font-sans text-xs")} />
                  <input aria-label={`Date of ${m.name}`} placeholder="Date (e.g. 2025)" defaultValue={m.dataDate ?? ""} key={`dt-${m.id}-${m.dataDate}`} onBlur={(e) => setImport(m.id, { dataDate: e.target.value.trim().slice(0, 20) || undefined })} className={cn(smallInput, "w-full text-left font-sans text-xs")} />
                  <input aria-label={`Credit for ${m.name}`} placeholder="Attribution / licence" defaultValue={m.attribution ?? ""} key={`at-${m.id}-${m.attribution}`} onBlur={(e) => setImport(m.id, { attribution: e.target.value.trim().slice(0, 300) || undefined })} className={cn(smallInput, "col-span-2 w-full text-left font-sans text-xs")} />
                </div>
                <p className="mt-1 text-[10px] text-muted">{m.crs.kind === "epsg" ? `EPSG:${m.crs.code}` : m.crs.kind === "utm" ? `UTM ${m.crs.zone}${m.crs.south ? "S" : "N"}` : m.crs.kind === "wgs84" ? "WGS 84" : m.crs.kind === "proj4" ? m.crs.name ?? "Custom projection" : "Local coordinates"} · {m.units}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-muted">No files yet. Import flood, noise, zoning or boundary data from the official source as GeoJSON, KML, Shapefile or DXF.</p>}
        <div className="mt-2"><Button size="xs" variant="outline" onClick={() => c.onOpenTab("layers")}>Import files and set layer colours</Button></div>
        <p className="mt-2 text-[11px] text-muted">TOPOLUMA does not supply flood, noise, zoning or cadastral data. Overlays show only files you import, with the source you note here.</p>
      </PanelSection>
      <p className="px-4 pb-4 text-[11px] leading-relaxed text-muted">Rules and zones are the values you enter for this study. They are not official planning or legal information.</p>
    </>
  );
}

