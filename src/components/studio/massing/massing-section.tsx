"use client";

import { Building2, Copy, Layers, Lock, LockOpen, Minus, PenTool, Plus, Trash2, Unlink } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { ftfOf, isVolume, volumeUse, volumeFloors } from "@/lib/massing/feasibility";
import { USE_COLOR, USE_LABEL } from "@/lib/massing/model";
import { fmtValue } from "@/lib/massing/summary";
import { makeTypology, rebuildTypology, toCustom, TYPOLOGY_DEFS } from "@/lib/massing/typology";
import { newId, TYPOLOGIES, USES, type PlanElement, type Use } from "@/lib/plan/model";
import { PanelSection, Row, smallInput, smallSelect } from "../ui";
import { NumIn, plural, type MassingCtx } from "./controls";

const singlePart = (k: (typeof TYPOLOGIES)[number]) => k === "lamella" || k === "villa" || k === "residential" || k === "mixeduse";

export function MassingSection({ c }: { c: MassingCtx }) {
  const { settings: S } = c;
  const A = c.current.assumptions;
  const visible = useMemo(() => new Set(S.plan.layers.filter((l) => l.visible).map((l) => l.id)), [S.plan.layers]);
  const vols = S.plan.elements.filter((e) => isVolume(e) && visible.has(e.layer));
  const byId = new Map(c.current.metrics.volumes.map((v) => [v.id, v]));
  const selVols = vols.filter((e) => c.selection.includes(e.id));
  const shapes = S.plan.elements.filter((e) => c.selection.includes(e.id) && (e.kind === "polygon" || e.kind === "rect") && e.role !== "building" && e.pts.length >= 3);
  const layer = S.plan.layers.find((l) => l.id === "buildings" && !l.locked) ?? S.plan.layers.find((l) => l.id === S.plan.active) ?? S.plan.layers[0];
  const editable = selVols.filter((e) => !e.locked);

  /** Change the selected volumes; floors, floor height and height stay in step. */
  const change = (fn: (e: PlanElement) => PlanElement, key?: string) => {
    const ids = new Set(editable.map((e) => e.id));
    if (!ids.size) return;
    c.commitPlan({ ...S.plan, elements: S.plan.elements.map((e) => (ids.has(e.id) ? fn(e) : e)) }, key ? `${key}:${[...ids].join()}` : undefined);
  };
  const setFloors = (f: (e: PlanElement) => number) => change((e) => {
    const ftf = ftfOf(e, A); const n = Math.max(1, Math.min(300, Math.round(f(e))));
    // a one-volume typology keeps its "floors" parameter in step, so a later rebuild keeps them
    const typo = e.typo && TYPOLOGY_DEFS[e.typo.kind].params.some((p) => p.key === "floors") && singlePart(e.typo.kind) ? { ...e.typo, params: { ...e.typo.params, floors: n } } : e.typo;
    return { ...e, floors: n, ftf, height: Math.round(n * ftf * 100) / 100, typo };
  }, "floors");
  const floorsOf = (e: PlanElement) => volumeFloors(e, ftfOf(e, A)).floors;

  const addTypology = (kind: (typeof TYPOLOGIES)[number]) => {
    if (!layer) return;
    const els = makeTypology(kind, TYPOLOGY_DEFS[kind].defaults, c.place.at, c.place.angle, layer, A);
    c.commitPlan({ ...S.plan, elements: [...S.plan.elements, ...els] });
    c.setSelection(els.map((e) => e.id));
    c.toast({ kind: "success", title: `${TYPOLOGY_DEFS[kind].label} added`, body: "Drag it into place on the plan, or change its size here." });
  };

  // the selection is one typology: its parameters can be changed
  const typoEls = selVols.length && selVols.every((e) => e.typo && e.typo.kind === selVols[0].typo?.kind && e.group === selVols[0].group) ? S.plan.elements.filter((e) => e.typo && (selVols[0].group ? e.group === selVols[0].group : e.id === selVols[0].id)) : null;
  const typo = typoEls?.[0]?.typo ?? null;
  const setParam = (key: string, v: number) => {
    if (!typoEls || !layer) return;
    const r = rebuildTypology(typoEls, { [key]: v }, S.plan.layers.find((l) => l.id === typoEls[0].layer) ?? layer, A);
    if (!r) return;
    const old = new Set(typoEls.map((e) => e.id));
    const at = S.plan.elements.findIndex((e) => old.has(e.id));
    const rest = S.plan.elements.filter((e) => !old.has(e.id));
    c.commitPlan({ ...S.plan, elements: [...rest.slice(0, at), ...r.elements, ...rest.slice(at)] }, `typo:${key}`);
    c.setSelection(r.elements.map((e) => e.id));
    if (!r.exact) c.toast({ kind: "info", title: "Rebuilt from its position", body: "Some corners had been moved by hand, so the typology was rebuilt where it stands." });
  };

  const stack = () => {
    const e = editable[0];
    if (!e) return;
    const v = byId.get(e.id);
    if (!v) return;
    const ftf = ftfOf(e, A);
    const top: PlanElement = { ...structuredClone(e), id: newId(), base: Math.round(v.top * 100) / 100, floors: 3, ftf, height: Math.round(3 * ftf * 100) / 100, typo: undefined, locked: undefined, text: `${v.name} · upper`, group: e.group };
    c.commitPlan({ ...S.plan, elements: [...S.plan.elements, top] });
    c.setSelection([top.id]);
    c.toast({ kind: "info", title: "Volume stacked on top", body: "Move its corners on the plan to set it back, or change its floors here." });
  };

  const first = editable[0] ?? selVols[0];
  const same = <T,>(f: (e: PlanElement) => T) => (selVols.every((e) => f(e) === f(selVols[0])) ? f(selVols[0]) : null);
  const allLocked = selVols.length > 0 && selVols.every((e) => e.locked);

  return (
    <>
      <PanelSection title="Draw" description="Footprints are drawn and edited on the plan: snapping, typed lengths and angles, move, turn, copy and undo all work there.">
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" variant="outline" icon={<Building2 className="size-4" />} onClick={() => c.onTool("building")}>Draw a building</Button>
          <Button size="sm" variant="outline" icon={<PenTool className="size-4" />} onClick={() => { c.setView("plan"); c.onTool("select"); }}>Edit on the plan</Button>
        </div>
        {shapes.length > 0 && <Button className="mt-2 w-full" size="sm" variant="secondary" onClick={() => { const ids = new Set(shapes.map((e) => e.id)); c.commitPlan({ ...S.plan, elements: S.plan.elements.map((e) => (ids.has(e.id) ? { ...e, role: "building" as const, material: undefined, zone: undefined, use: "residential" as Use, floors: 3, ftf: A.ftf.residential, height: 3 * A.ftf.residential, roof: "flat" as const, stroke: "#4a3b33", fill: null, dash: "solid" as const, hatch: undefined } : e)) }); }}>Make the selected {shapes.length === 1 ? "shape a building" : "shapes buildings"}</Button>}
      </PanelSection>
      <PanelSection title="Typologies" description="Parametric building types. Each one lands in the buildable area; drag it into place, then change its size and floors.">
        <div className="grid grid-cols-2 gap-1.5" data-testid="typology-library">
          {TYPOLOGIES.map((k) => (
            <button key={k} type="button" onClick={() => addTypology(k)} className="group rounded-lg border border-border bg-surface px-2.5 py-2 text-left transition-colors hover:border-fg/30 hover:bg-surface-2" aria-label={`Add ${TYPOLOGY_DEFS[k].label}`}>
              <span className="flex items-center gap-1.5 text-xs font-medium"><Plus className="size-3 text-muted group-hover:text-fg" />{TYPOLOGY_DEFS[k].label}</span>
              <span className="mt-0.5 block text-[10px] leading-snug text-muted">{TYPOLOGY_DEFS[k].description}</span>
            </button>
          ))}
        </div>
      </PanelSection>
      {selVols.length > 0 && (
        <PanelSection title={selVols.length === 1 ? byId.get(selVols[0].id)?.name ?? "Volume" : plural(selVols.length, "volume")} description={allLocked ? "Locked: unlock it to change it." : selVols.length > 1 ? "Changes apply to all of them." : undefined}>
          <div data-testid="volume-editor" className={cn(allLocked && "pointer-events-none opacity-50")}>
            {selVols.length === 1 && (
              <Row label="Name">
                <input aria-label="Volume name" defaultValue={first.text ?? ""} key={`vn-${first.id}-${first.text}`} placeholder="e.g. Block A" onBlur={(e) => { const v = e.target.value.trim().slice(0, 60); if (v !== (first.text ?? "")) change((x) => ({ ...x, text: v || undefined })); }} className={cn(smallInput, "w-36 text-left font-sans")} />
              </Row>
            )}
            <Row label="Use">
              <select aria-label="Use" className={smallSelect} value={same(volumeUse) ?? ""} onChange={(e) => { const u = e.target.value as Use; if (u) change((x) => { const ftf = x.ftf ?? A.ftf[u]; const n = floorsOf(x); return { ...x, use: u, ftf, height: Math.round(n * ftf * 100) / 100, floors: n, groundFloors: u === "mixed" ? x.groundFloors ?? 1 : undefined }; }); }}>
                {same(volumeUse) === null && <option value="">Several</option>}
                {USES.map((u) => <option key={u} value={u}>{USE_LABEL[u]}</option>)}
              </select>
            </Row>
            <Row label="Floors">
              <span className="flex items-center gap-1">
                <button type="button" aria-label="One floor less" className="grid size-7 place-items-center rounded-md border border-border hover:bg-surface-2" onClick={() => setFloors((e) => floorsOf(e) - 1)}><Minus className="size-3.5" /></button>
                <NumIn label="Floors" value={same(floorsOf)} min={1} max={300} step={1} className="w-14" onChange={(v) => v !== null && setFloors(() => v)} placeholder="—" />
                <button type="button" aria-label="One floor more" className="grid size-7 place-items-center rounded-md border border-border hover:bg-surface-2" onClick={() => setFloors((e) => floorsOf(e) + 1)}><Plus className="size-3.5" /></button>
              </span>
            </Row>
            <Row label="Floor-to-floor" hint={`Default for ${USE_LABEL[volumeUse(first)].toLowerCase()}: ${A.ftf[volumeUse(first)]} m`}>
              <NumIn label="Floor-to-floor height" value={same((e) => ftfOf(e, A))} min={2} max={12} unit="m" onChange={(v) => v !== null && change((e) => { const n = floorsOf(e); return { ...e, ftf: v, floors: n, height: Math.round(n * v * 100) / 100 }; }, "ftf")} />
            </Row>
            <Row label="Height" hint="Floors × floor-to-floor">
              <span className="font-mono text-[13px] tabular-nums" data-testid="volume-height">{selVols.length === 1 ? fmtValue(byId.get(first.id)?.height ?? null, "m") : "—"}</span>
            </Row>
            <Row label="Starts at" hint="Above the ground, to stack on another volume">
              <NumIn label="Base height" value={same((e) => e.base ?? 0)} min={0} max={1000} unit="m" onChange={(v) => change((e) => ({ ...e, base: v ? v : undefined }), "base")} />
            </Row>
            <Row label="Roof">
              <select aria-label="Roof" className={smallSelect} value={same((e) => (e.roof === "flat" ? "flat" : "hip")) ?? ""} onChange={(e) => e.target.value && change((x) => ({ ...x, roof: e.target.value as "flat" | "hip" }))}>
                {same((e) => e.roof) === null && <option value="">Several</option>}
                <option value="flat">Flat</option>
                <option value="hip">Hipped ({A.roofPitch}°)</option>
              </select>
            </Row>
            {selVols.every((e) => volumeUse(e) === "mixed") && (
              <Row label="Non-residential floors" hint="Lowest floors (shops, offices)">
                <NumIn label="Non-residential floors" value={same((e) => e.groundFloors ?? 1)} min={0} max={300} step={1} onChange={(v) => v !== null && change((e) => ({ ...e, groundFloors: Math.min(v, floorsOf(e)) }))} />
              </Row>
            )}
          </div>
          {typo && typoEls && (
            <div className="mt-3 rounded-lg border border-border bg-surface-2/40 p-2.5" data-testid="typology-params">
              <p className="mb-1 flex items-center justify-between text-xs font-medium">{TYPOLOGY_DEFS[typo.kind].label}<Button size="xs" variant="ghost" icon={<Unlink className="size-3.5" />} onClick={() => { const ids = new Set(typoEls.map((e) => e.id)); c.commitPlan({ ...S.plan, elements: S.plan.elements.map((e) => (ids.has(e.id) ? toCustom([e])[0] : e)) }); c.toast({ kind: "success", title: "Converted to custom buildings", body: "Each volume can now be edited on its own." }); }}>Convert to custom</Button></p>
              {TYPOLOGY_DEFS[typo.kind].params.map((p) => (
                p.unit === "on"
                  ? <Row key={p.key} label={p.label}><input type="checkbox" aria-label={p.label} checked={!!typo.params[p.key]} onChange={(e) => setParam(p.key, e.target.checked ? 1 : 0)} /></Row>
                  : <Row key={p.key} label={p.label}><NumIn label={p.label} value={typo.params[p.key] ?? TYPOLOGY_DEFS[typo.kind].defaults[p.key]} min={p.min} max={p.max} step={p.step} unit={p.unit === "m" ? "m" : ""} onChange={(v) => v !== null && setParam(p.key, v)} /></Row>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Button size="xs" variant="outline" icon={allLocked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />} onClick={() => { const ids = new Set(selVols.map((e) => e.id)); const to = !allLocked; c.commitPlan({ ...S.plan, elements: S.plan.elements.map((e) => (ids.has(e.id) ? { ...e, locked: to || undefined } : e)) }); if (to) c.toast({ kind: "info", title: "Locked", body: "Locked volumes cannot be picked on the plan and stay in every scenario." }); }}>{allLocked ? "Unlock" : "Lock"}</Button>
            <Button size="xs" variant="outline" icon={<Layers className="size-3.5" />} disabled={editable.length !== 1} onClick={stack}>Stack a volume on top</Button>
            <Button size="xs" variant="outline" icon={<Copy className="size-3.5" />} disabled={!editable.length} onClick={c.actions.duplicate}>Duplicate</Button>
            <Button size="xs" variant="outline" icon={<Trash2 className="size-3.5" />} disabled={!editable.length} onClick={c.actions.remove}>Delete</Button>
          </div>
          <p className="mt-2 text-[11px] text-muted">In the 3D view, click a volume, then drag it up or down to push or pull it a floor at a time.</p>
        </PanelSection>
      )}
      <PanelSection title="Volumes" description={vols.length ? `${plural(vols.length, "volume")} in ${plural(c.current.metrics.buildings, "building")}. Shift-click to pick several.` : undefined}>
        {vols.length ? (
          <ul className="-mx-1 divide-y divide-border" data-testid="volume-list">
            {vols.map((e) => {
              const v = byId.get(e.id);
              const fails = c.current.compliance.flags[e.id];
              return (
                <li key={e.id}>
                  <button type="button" onClick={(ev) => c.setSelection(ev.shiftKey ? (c.selection.includes(e.id) ? c.selection.filter((x) => x !== e.id) : [...c.selection, e.id]) : [e.id])}
                    className={cn("flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left text-xs hover:bg-surface-2", c.selection.includes(e.id) && "bg-accent/10")} aria-pressed={c.selection.includes(e.id)}>
                    <span className="size-2.5 shrink-0 rounded-sm" style={{ background: USE_COLOR[volumeUse(e)] }} />
                    <span className="min-w-0 flex-1 truncate">{v?.name ?? "Volume"}</span>
                    {e.locked && <Lock className="size-3 text-muted" aria-label="Locked" />}
                    {fails && <span className="size-1.5 rounded-full bg-danger" title={fails.join(", ")} />}
                    <span className="font-mono tabular-nums text-muted">{v ? `${v.floors}F · ${fmtValue(v.gfa, "m2")}` : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-xs text-muted">No buildings yet. Add a typology or draw one.</p>}
      </PanelSection>
    </>
  );
}
