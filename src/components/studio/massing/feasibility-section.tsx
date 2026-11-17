"use client";

import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { DEFAULT_ASSUMPTIONS, DEFAULT_MIX, USE_LABEL, type Assumptions, type Targets, type UnitType } from "@/lib/massing/model";
import { patchActive } from "@/lib/massing/scenarios";
import { COMPARE_ROWS, fmtValue } from "@/lib/massing/summary";
import { newId, USES } from "@/lib/plan/model";
import { PanelSection, smallInput } from "../ui";
import { Estimate, NumIn, NumRow, plural, StatusIcon, type MassingCtx } from "./controls";

export function FeasibilitySection({ c }: { c: MassingCtx }) {
  const cur = c.current;
  const M = cur.metrics;
  const A = cur.assumptions;
  const setA = (patch: Partial<Assumptions>) => c.update((s) => patchActive(s, { assumptions: { ...A, ...patch } }));
  const setT = (patch: Partial<Targets>) => c.update((s) => patchActive(s, { targets: { ...targetsOf(c), ...patch } }));
  const setMix = (mix: UnitType[]) => c.update((s) => patchActive(s, { mix }));
  const [showFloors, setShowFloors] = useState(false);
  const totalShare = cur.mix.reduce((s, u) => s + u.share, 0);
  const T = targetsOf(c);
  const stats = COMPARE_ROWS.filter((r) => ["gfa", "net", "far", "coverage", "footprint", "open", "units", "density", "res", "nonres", "volume", "avgh", "maxh", "levels", "preq", "pprov"].includes(r.id));

  return (
    <>
      <PanelSection title="Key figures" action={<Estimate />} description={M.volumes.length ? undefined : "Add buildings to see figures."}>
        <dl className="grid grid-cols-2 gap-1.5" data-testid="feasibility-metrics">
          {stats.map((r) => (
            <div key={r.id} className="rounded-lg border border-border bg-surface-2/50 px-2.5 py-1.5">
              <dt className="text-[10px] uppercase tracking-wide text-muted">{r.label}</dt>
              <dd className="font-mono text-[13px] tabular-nums" data-metric={r.id}>{fmtValue(r.get(M), r.format)}</dd>
            </div>
          ))}
          {M.green !== null && <div className="rounded-lg border border-border bg-surface-2/50 px-2.5 py-1.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Green (drawn)</dt><dd className="font-mono text-[13px] tabular-nums">{fmtValue(M.green, "m2")}</dd></div>}
        </dl>
        {M.parcelArea === null && M.volumes.length > 0 && <p className="mt-2 text-[11px] text-warning">No parcel: floor area ratio, coverage, open space and density need one.</p>}
        {M.volumes.some((v) => v.floorsFromHeight) && <p className="mt-2 text-[11px] text-muted">Some volumes have a height but no floors set; their floors are worked out from the height.</p>}
      </PanelSection>
      <PanelSection title="Rules" description={cur.compliance.results.length ? `${plural(cur.compliance.fails, "rule")} broken${cur.compliance.warns ? `, ${plural(cur.compliance.warns, "check")}` : ""}. Click one to pick the volumes.` : "Set rules in the Parcel tab and under Site."}>
        <ul className="space-y-1" data-testid="rule-list">
          {cur.compliance.results.map((r) => (
            <li key={r.id}>
              <button type="button" disabled={!r.volumes?.length} onClick={() => r.volumes?.length && c.setSelection(r.volumes)} className="flex w-full items-start gap-2 rounded-md px-1 py-1 text-left text-xs enabled:hover:bg-surface-2" data-status={r.status}>
                <StatusIcon status={r.status} className="mt-px" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.label}</span>
                  {r.detail && <span className="block text-[11px] text-muted">{r.detail}</span>}
                </span>
                <span className="text-right font-mono text-[11px] tabular-nums">{r.value}{r.limit && <span className="block text-muted">{r.limit}</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      </PanelSection>
      <PanelSection title="Targets" description="What this scenario should reach. Empty fields are not checked.">
        <NumRow label="Gross floor area" unit="m²" value={T.gfa} min={0} max={10_000_000} nullable onChange={(v) => setT({ gfa: v })} />
        <NumRow label="Dwellings" unit="" value={T.units} min={0} max={100_000} step={1} nullable onChange={(v) => setT({ units: v === null ? null : Math.round(v) })} />
        <NumRow label="Floor area ratio" unit="" value={T.far} min={0} max={100} nullable onChange={(v) => setT({ far: v })} />
        <NumRow label="Residential share" unit="%" value={T.residential === null ? null : T.residential * 100} min={0} max={100} nullable onChange={(v) => setT({ residential: v === null ? null : v / 100 })} />
        {cur.targets.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs" data-testid="target-list">
            {cur.targets.map((t) => (
              <li key={t.id} className="flex items-center gap-2"><StatusIcon status={t.met ? "ok" : "fail"} /><span className="flex-1">{t.label}</span>
                <span className="font-mono tabular-nums">{t.id === "residential" ? fmtValue(t.value, "pct") : t.id === "far" ? fmtValue(t.value, "ratio") : t.id === "units" ? fmtValue(t.value, "int") : fmtValue(t.value, "m2")} <span className="text-muted">/ {t.id === "residential" ? fmtValue(t.target, "pct") : t.id === "far" ? fmtValue(t.target, "ratio") : t.id === "units" ? fmtValue(t.target, "int") : fmtValue(t.target, "m2")}</span></span></li>
            ))}
          </ul>
        )}
      </PanelSection>
      <PanelSection title="Dwelling mix" description="Average sizes and shares. Dwellings are counted floor by floor from the net area — a schedule, not apartment layouts." action={<Estimate />}>
        <table className="w-full text-xs" data-testid="unit-mix">
          <thead><tr className="text-left text-[10px] uppercase tracking-wide text-muted"><th className="pb-1 font-medium">Type</th><th className="pb-1 text-right font-medium">m²</th><th className="pb-1 text-right font-medium">Share</th><th className="pb-1 text-right font-medium">Count</th><th /></tr></thead>
          <tbody>
            {cur.mix.map((u, i) => (
              <tr key={u.id}>
                <td className="py-0.5 pr-1"><input aria-label={`Name of dwelling type ${i + 1}`} defaultValue={u.name} key={`un-${u.id}-${u.name}`} onBlur={(e) => { const v = e.target.value.trim().slice(0, 40); if (v && v !== u.name) setMix(cur.mix.map((x) => (x.id === u.id ? { ...x, name: v } : x))); }} className={cn(smallInput, "w-full text-left font-sans")} /></td>
                <td className="py-0.5"><NumIn label={`Area of ${u.name}`} value={u.area} min={15} max={1000} className="w-14" onChange={(v) => v !== null && setMix(cur.mix.map((x) => (x.id === u.id ? { ...x, area: v } : x)))} /></td>
                <td className="py-0.5"><NumIn label={`Share of ${u.name}`} value={Math.round(u.share * 1000) / 10} min={0} max={100} className="w-14" onChange={(v) => v !== null && setMix(cur.mix.map((x) => (x.id === u.id ? { ...x, share: v / 100 } : x)))} /></td>
                <td className="py-0.5 text-right font-mono tabular-nums">{M.unitsByType[i] ?? 0}</td>
                <td className="py-0.5 pl-1"><button type="button" aria-label={`Remove ${u.name}`} disabled={cur.mix.length <= 1} onClick={() => setMix(cur.mix.filter((x) => x.id !== u.id))} className="text-muted hover:text-danger disabled:opacity-30"><Trash2 className="size-3.5" /></button></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="font-medium"><td className="pt-1">Total</td><td /><td className={cn("pt-1 text-right font-mono", Math.abs(totalShare - 1) > 0.001 && "text-warning")}>{Math.round(totalShare * 1000) / 10} %</td><td className="pt-1 text-right font-mono">{M.units}</td><td /></tr></tfoot>
        </table>
        {Math.abs(totalShare - 1) > 0.001 && <p className="mt-1 text-[11px] text-warning">Shares add up to {Math.round(totalShare * 1000) / 10} %; they are scaled to 100 %.</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="xs" variant="outline" icon={<Plus className="size-3.5" />} disabled={cur.mix.length >= 8} onClick={() => setMix([...cur.mix, { id: newId("u"), name: `Type ${cur.mix.length + 1}`, area: 60, share: 0 }])}>Add a type</Button>
          <Button size="xs" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={() => setMix(structuredClone(DEFAULT_MIX))}>Default mix</Button>
          <Button size="xs" variant="ghost" onClick={() => setShowFloors((v) => !v)} aria-expanded={showFloors}>{showFloors ? "Hide" : "Show"} the floor schedule</Button>
        </div>
        {showFloors && (
          <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-border" data-testid="floor-schedule">
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-surface"><tr className="text-left text-muted"><th className="px-1.5 py-1 font-medium">Volume</th><th className="px-1 text-right font-medium">Level</th><th className="px-1 text-right font-medium">Net m²</th><th className="px-1.5 text-right font-medium">Dwellings</th></tr></thead>
              <tbody>
                {M.floors.slice(0, 300).map((f, i) => (
                  <tr key={i} className="border-t border-border"><td className="max-w-[9rem] truncate px-1.5 py-0.5">{f.volume}</td><td className="px-1 text-right font-mono">{f.level}</td><td className="px-1 text-right font-mono">{Math.round(f.net)}</td><td className="px-1.5 text-right font-mono">{f.use === "residential" ? f.units.reduce((s, x) => s + x, 0) : f.use === "parking" ? "P" : "—"}</td></tr>
                ))}
              </tbody>
            </table>
            {M.floors.length > 300 && <p className="px-1.5 py-1 text-[11px] text-muted">{M.floors.length - 300} more floors are in the spreadsheet.</p>}
          </div>
        )}
      </PanelSection>
      <PanelSection title="Assumptions" description="Used for this scenario. Change them to test the numbers." action={<Button size="xs" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={() => c.update((s) => patchActive(s, { assumptions: structuredClone(DEFAULT_ASSUMPTIONS) }))}>Reset</Button>}>
        <table className="w-full text-xs" data-testid="assumptions">
          <thead><tr className="text-left text-[10px] uppercase tracking-wide text-muted"><th className="pb-1 font-medium">Use</th><th className="pb-1 text-right font-medium">Floor height</th><th className="pb-1 text-right font-medium">Efficiency</th></tr></thead>
          <tbody>
            {USES.map((u) => (
              <tr key={u}>
                <td className="py-0.5">{USE_LABEL[u]}</td>
                <td className="py-0.5 text-right"><NumIn label={`Floor-to-floor, ${USE_LABEL[u]}`} value={A.ftf[u]} min={2} max={12} unit="m" className="w-14" onChange={(v) => v !== null && setA({ ftf: { ...A.ftf, [u]: v } })} /></td>
                <td className="py-0.5 text-right"><NumIn label={`Efficiency, ${USE_LABEL[u]}`} value={Math.round(A.efficiency[u] * 100)} min={30} max={100} unit="%" className="w-14" onChange={(v) => v !== null && setA({ efficiency: { ...A.efficiency, [u]: v / 100 } })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2">
          <NumRow label="Parking per dwelling" unit="" value={A.parkingPerUnit} min={0} max={5} onChange={(v) => v !== null && setA({ parkingPerUnit: v })} />
          <NumRow label="Parking per 100 m²" hint="Of non-residential floor area" unit="" value={A.parkingPer100} min={0} max={20} onChange={(v) => v !== null && setA({ parkingPer100: v })} />
          <NumRow label="Area per space" hint="In parking volumes, with aisles and ramps" unit="m²" value={A.areaPerSpace} min={10} max={80} onChange={(v) => v !== null && setA({ areaPerSpace: v })} />
          <NumRow label="Hipped roof pitch" unit="°" value={A.roofPitch} min={5} max={60} onChange={(v) => v !== null && setA({ roofPitch: v })} />
          <Switch checked={A.parkingInFar} onChange={(v) => setA({ parkingInFar: v })} label="Parking floors count in FAR" />
        </div>
        <details className="mt-3 text-[11px] leading-relaxed text-muted">
          <summary className="cursor-pointer font-medium text-fg">How the figures are worked out</summary>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li>Footprint: the area of each drawn outline. Floors: as set, or height ÷ floor-to-floor.</li>
            <li>Gross floor area: footprint × floors for every volume. A stepped building is several stacked volumes, so each floor counts with its own area.</li>
            <li>Net area: gross × the efficiency of the use. Mixed use: the lower floors at the mixed-use efficiency, the rest as residential.</li>
            <li>Coverage: the union of all outlines inside the parcel ÷ parcel area. FAR: gross floor area ÷ parcel area.</li>
            <li>Dwellings: per residential floor, net area ÷ the mix&apos;s average size, rounded down and split by the mix; their area never exceeds the floor&apos;s net area.</li>
            <li>Parking: required from the ratios; provided = bays of the parking rows drawn on the plan + parking-volume area ÷ area per space.</li>
            <li>Height: measured to the eaves or the flat roof; hipped roofs add volume above it.</li>
          </ul>
        </details>
      </PanelSection>
      <p className="px-4 pb-4 text-[11px] leading-relaxed text-muted">All figures are early-stage estimates for comparing options. They are not survey, legal or approved planning quantities.</p>
    </>
  );
}

function targetsOf(c: MassingCtx): Targets {
  return c.settings.massing.scenarios.find((s) => s.id === c.settings.massing.active)?.targets ?? { gfa: null, units: null, far: null, residential: null };
}

