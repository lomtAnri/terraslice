"use client";

import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { MAX_SCENARIOS } from "@/lib/massing/model";
import { addScenario, deleteScenario, duplicateScenario, nextScenarioName, patchActive, renameScenario, switchScenario } from "@/lib/massing/scenarios";
import { COMPARE_ROWS, fmtValue } from "@/lib/massing/summary";
import { PanelSection, smallInput } from "../ui";
import type { MassingCtx } from "./controls";

export function ScenariosSection({ c }: { c: MassingCtx }) {
  const m = c.settings.massing;
  const [editing, setEditing] = useState<string | null>(null);
  const [onlyPass, setOnlyPass] = useState(false);
  const [onlyTargets, setOnlyTargets] = useState(false);
  const full = m.scenarios.length >= MAX_SCENARIOS;

  const switchTo = (id: string) => {
    if (id === m.active) return;
    c.update((s) => switchScenario(s, id));
    c.resetHistory();
    c.setSelection([]);
  };
  const add = (copy: boolean) => {
    if (full) { c.toast({ kind: "error", title: `At most ${MAX_SCENARIOS} scenarios` }); return; }
    c.update((s) => { const r = addScenario(s, nextScenarioName(s.massing.scenarios), copy); return r ? switchScenario(r.settings, r.id) : s; });
    c.resetHistory();
    c.setSelection([]);
  };
  const shown = c.summaries.filter((s) => (!onlyPass || s.compliance.fails === 0) && (!onlyTargets || s.targets.every((t) => t.met)));
  // the best value of each row among the scenarios shown, where more (or less) is better
  const best = (id: string) => {
    const row = COMPARE_ROWS.find((r) => r.id === id)!;
    if (!row.better || shown.length < 2) return null;
    const vals = shown.map((s) => row.get(s.metrics)).filter((v): v is number => v !== null && Number.isFinite(v));
    return vals.length ? (row.better === "high" ? Math.max(...vals) : Math.min(...vals)) : null;
  };
  const cur = m.scenarios.find((s) => s.id === m.active);

  return (
    <>
      <PanelSection title="Scenarios" description="Each scenario keeps its own buildings, assumptions, mix and targets. Zones and locked buildings are shared by all of them.">
        <ul className="space-y-1" data-testid="scenario-list">
          {m.scenarios.map((s) => {
            const sum = c.summaries.find((x) => x.id === s.id);
            return (
              <li key={s.id} className={cn("flex items-center gap-2 rounded-lg border px-2 py-1.5", s.id === m.active ? "border-accent/50 bg-accent/5" : "border-border")}>
                <input type="radio" name="active-scenario" aria-label={`Make ${s.name} active`} checked={s.id === m.active} onChange={() => switchTo(s.id)} className="accent-[var(--accent)]" />
                {editing === s.id ? (
                  <input autoFocus aria-label="Scenario name" defaultValue={s.name} className={cn(smallInput, "w-auto min-w-0 flex-1 text-left font-sans")} onBlur={(e) => { c.update((x) => renameScenario(x, s.id, e.target.value)); setEditing(null); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditing(null); }} />
                ) : (
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => switchTo(s.id)} onDoubleClick={() => setEditing(s.id)}>
                    <span className="block truncate text-xs font-medium">{s.name}</span>
                    {sum && <span className="block font-mono text-[10px] text-muted">{fmtValue(sum.metrics.gfa, "m2")} · {sum.metrics.units} dw · {sum.compliance.fails ? `${sum.compliance.fails} broken` : "rules met"}</span>}
                  </button>
                )}
                <button type="button" aria-label={`Rename ${s.name}`} onClick={() => setEditing(s.id)} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"><Pencil className="size-3.5" /></button>
                <button type="button" aria-label={`Duplicate ${s.name}`} disabled={full} onClick={() => c.update((x) => duplicateScenario(x, s.id)?.settings ?? x)} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30"><Copy className="size-3.5" /></button>
                <button type="button" aria-label={`Delete ${s.name}`} disabled={m.scenarios.length <= 1} onClick={() => { if (window.confirm(`Delete “${s.name}” and its buildings?`)) { c.update((x) => deleteScenario(x, s.id)); if (s.id === m.active) { c.resetHistory(); c.setSelection([]); } } }} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger disabled:opacity-30"><Trash2 className="size-3.5" /></button>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Button size="sm" variant="outline" icon={<Copy className="size-4" />} disabled={full} onClick={() => add(true)}>Copy current</Button>
          <Button size="sm" variant="outline" icon={<Plus className="size-4" />} disabled={full} onClick={() => add(false)}>New empty</Button>
        </div>
        {cur && (
          <label className="mt-3 block text-xs text-muted">Note on “{cur.name}”
            <textarea key={`note-${cur.id}`} defaultValue={cur.note} maxLength={500} rows={2} onBlur={(e) => { if (e.target.value !== cur.note) c.update((s) => patchActive(s, { note: e.target.value.slice(0, 500) })); }} className="mt-1 w-full rounded-md border border-border-strong/80 bg-surface px-2 py-1.5 text-[13px] text-fg focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/20" />
          </label>
        )}
        <p className="mt-2 text-[11px] text-muted">Switching scenarios starts a new undo history for the plan.</p>
      </PanelSection>
      <PanelSection title="Compare" description="Side by side, from the same formulas. The best value of each row is marked.">
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={onlyPass} onChange={(e) => setOnlyPass(e.target.checked)} />Only those meeting every rule</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={onlyTargets} onChange={(e) => setOnlyTargets(e.target.checked)} />Only those meeting their targets</label>
        </div>
        {shown.length ? (
          <div className="-mx-1 overflow-x-auto" data-testid="scenario-compare">
            <table className="w-full text-[11px]">
              <thead><tr><th className="sticky left-0 bg-surface px-1 py-1 text-left font-medium text-muted">Metric</th>{shown.map((s) => <th key={s.id} className={cn("px-1.5 py-1 text-right font-medium", s.active && "text-accent")}>{s.name}</th>)}</tr></thead>
              <tbody>
                {COMPARE_ROWS.map((r) => {
                  const b = best(r.id);
                  return (
                    <tr key={r.id} className="border-t border-border">
                      <td className="sticky left-0 bg-surface px-1 py-0.5 text-muted">{r.label}</td>
                      {shown.map((s) => { const v = r.get(s.metrics); return <td key={s.id} className={cn("whitespace-nowrap px-1.5 py-0.5 text-right font-mono tabular-nums", b !== null && v === b && "font-semibold text-accent")}>{fmtValue(v, r.format)}</td>; })}
                    </tr>
                  );
                })}
                <tr className="border-t border-border"><td className="sticky left-0 bg-surface px-1 py-0.5 text-muted">Rules broken</td>{shown.map((s) => <td key={s.id} className={cn("px-1.5 py-0.5 text-right font-mono", s.compliance.fails ? "text-danger" : "text-accent")}>{s.compliance.fails}</td>)}</tr>
                <tr className="border-t border-border"><td className="sticky left-0 bg-surface px-1 py-0.5 text-muted">Targets met</td>{shown.map((s) => <td key={s.id} className="px-1.5 py-0.5 text-right font-mono">{s.targets.length ? `${s.targets.filter((t) => t.met).length}/${s.targets.length}` : "—"}</td>)}</tr>
              </tbody>
            </table>
          </div>
        ) : <p className="text-xs text-muted">No scenario passes these filters.</p>}
      </PanelSection>
    </>
  );
}
