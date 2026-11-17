"use client";

import { Box, PenTool } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { switchScenario } from "@/lib/massing/scenarios";
import { fmtValue } from "@/lib/massing/summary";
import { smallSelect } from "../ui";
import type { MassingCtx, MassingSection, MassingView } from "./controls";
import { FeasibilitySection } from "./feasibility-section";
import { MassingSection as MassingTools } from "./massing-section";
import { ExportSection, PresentationSection } from "./output-sections";
import { ScenariosSection } from "./scenarios-section";
import { SiteSection } from "./site-section";

const SECTIONS: { id: MassingSection; label: string }[] = [
  { id: "site", label: "Site" },
  { id: "massing", label: "Massing" },
  { id: "feasibility", label: "Feasibility" },
  { id: "scenarios", label: "Scenarios" },
  { id: "presentation", label: "Presentation" },
  { id: "export", label: "Export" },
];

/** The Massing tab: site rules and zones, massing tools, feasibility, scenarios, presentation and output. */
export function MassingPanel({ c, section, view, onRender, rendering }: { c: MassingCtx; section: MassingSection; view: MassingView; onRender: () => void; rendering: boolean }) {
  const m = c.settings.massing;
  const M = c.current.metrics;
  const fails = c.current.compliance.fails;
  // each step starts at its top
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const sc = root.current?.closest("[role=tabpanel]"); if (sc) sc.scrollTop = 0; }, [section]);
  return (
    <div data-testid="massing-panel" ref={root}>
      <div className="sticky top-0 z-10 border-b border-border bg-surface px-4 pb-3 pt-3">
        <div className="flex items-center gap-2">
          <select aria-label="Active scenario" className={cn(smallSelect, "min-w-0 flex-1")} value={m.active} onChange={(e) => { c.update((s) => switchScenario(s, e.target.value)); c.resetHistory(); c.setSelection([]); }}>
            {m.scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <div className="flex rounded-lg border border-border bg-surface-2 p-0.5" role="radiogroup" aria-label="Massing view">
            {([["plan", "Plan", PenTool], ["3d", "3D", Box]] as const).map(([v, label, Icon]) => (
              <button key={v} type="button" role="radio" aria-checked={view === v && section !== "presentation"} onClick={() => { c.setView(v as MassingView); if (section === "presentation") c.setSection("massing"); }} className={cn("flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium", view === v && section !== "presentation" ? "bg-surface text-fg shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-border" : "text-muted hover:text-fg")}>
                <Icon className="size-3.5" />{label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-muted" data-testid="massing-summary">
          <span>{fmtValue(M.gfa, "m2")} GFA</span>
          <span>FAR {fmtValue(M.far, "ratio")}</span>
          <span>{M.units} dw</span>
          <button type="button" onClick={() => c.setSection("feasibility")} className={cn("rounded-full px-1.5 py-px font-sans font-medium", fails ? "bg-danger-soft text-danger" : c.current.compliance.results.length ? "bg-accent/10 text-accent" : "bg-surface-2")}>
            {fails ? `${fails} broken` : c.current.compliance.results.length ? "Rules met" : "No rules"}
          </button>
        </div>
        <div role="tablist" aria-label="Massing steps" className="mt-3 grid grid-cols-3 gap-1">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={section === s.id} onClick={() => c.setSection(s.id)} className={cn("h-7 rounded-md text-xs font-medium transition-colors", section === s.id ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg")}>{s.label}</button>
          ))}
        </div>
      </div>
      {section === "site" && <SiteSection c={c} />}
      {section === "massing" && <MassingTools c={c} />}
      {section === "feasibility" && <FeasibilitySection c={c} />}
      {section === "scenarios" && <ScenariosSection c={c} />}
      {section === "presentation" && <PresentationSection c={c} onRender={onRender} rendering={rendering} />}
      {section === "export" && <ExportSection c={c} />}
    </div>
  );
}
