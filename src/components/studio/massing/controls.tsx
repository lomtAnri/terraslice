"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { LngLat, XY } from "@/lib/geo/types";
import type { RuleStatus } from "@/lib/massing/feasibility";
import type { ScenarioSummary, SiteContext } from "@/lib/massing/summary";
import type { Plan } from "@/lib/plan/model";
import type { Settings } from "@/lib/settings";
import type { PlanTool } from "../plan/plan-editor";
import { Row, smallInput } from "../ui";

export type MassingSection = "site" | "massing" | "feasibility" | "scenarios" | "presentation" | "export";
export type MassingView = "plan" | "3d";

/** Everything the massing sections share: the project, its scenarios worked out, and what they can do. */
export interface MassingCtx {
  settings: Settings;
  update: (fn: (s: Settings) => Settings) => void;
  commitPlan: (plan: Plan, key?: string) => void;
  /** after a scenario switch: the plan's undo steps belong to the other scenario */
  resetHistory: () => void;
  selection: string[];
  setSelection: (ids: string[]) => void;
  summaries: ScenarioSummary[];
  current: ScenarioSummary;
  site: SiteContext & { buildableArea: number | null };
  /** where new typologies go and how they are turned */
  place: { at: XY; angle: number };
  toLL: ((p: XY) => LngLat) | null;
  origin: LngLat | null;
  name: string;
  placeName: string | null;
  projectId: string | null;
  signedIn: boolean;
  dirty: boolean;
  setView: (v: MassingView) => void;
  setSection: (s: MassingSection) => void;
  onTool: (t: PlanTool) => void;
  onOpenTab: (t: "parcel" | "layers" | "export") => void;
  actions: { remove: () => void; duplicate: () => void };
  /** the presentation image as PNG, or null when the 3D model is not ready */
  renderImage: (o?: { maxWidth?: number }) => Promise<Uint8Array | null>;
  presentationReady: boolean;
  logExport: (formats: string[], fileName: string, size: number) => void;
  toast: (t: { kind: "success" | "error" | "info"; title: string; body?: string }) => void;
}

/** A number field that commits on blur or Enter; empty means "not set" when `nullable`. */
export function NumIn({ value, onChange, min, max, step, label, nullable, className, unit, placeholder }: {
  value: number | null; onChange: (v: number | null) => void; min: number; max: number; step?: number; label: string; nullable?: boolean; className?: string; unit?: string; placeholder?: string;
}) {
  const shown = value === null ? "" : String(Math.round(value * 1000) / 1000);
  return (
    <span className="inline-flex items-center gap-1">
      <input key={shown} inputMode="decimal" aria-label={label} defaultValue={shown} placeholder={placeholder ?? (nullable ? "—" : undefined)} className={cn(smallInput, "w-20", className)}
        onBlur={(e) => {
          const t = e.target.value.trim().replace(",", ".");
          if (!t) { if (nullable && value !== null) onChange(null); else e.target.value = shown; return; }
          const v = Number(t);
          if (!Number.isFinite(v)) { e.target.value = shown; return; }
          let c = Math.min(max, Math.max(min, v));
          if (step && step >= 1) c = Math.round(c);
          if (c !== value) onChange(c); else e.target.value = shown;
        }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      {unit !== undefined && <span className="w-7 text-[11px] text-muted">{unit}</span>}
    </span>
  );
}

export function NumRow(p: Parameters<typeof NumIn>[0] & { hint?: ReactNode }) {
  return <Row label={p.label} hint={p.hint}><NumIn {...p} /></Row>;
}

export function StatusIcon({ status, className }: { status: RuleStatus; className?: string }) {
  const c = cn("size-4 shrink-0", className);
  if (status === "ok") return <CheckCircle2 className={cn(c, "text-accent")} aria-label="Meets" />;
  if (status === "fail") return <XCircle className={cn(c, "text-danger")} aria-label="Breaks" />;
  if (status === "warn") return <AlertTriangle className={cn(c, "text-warning")} aria-label="Check" />;
  return <CircleDashed className={cn(c, "text-muted")} aria-label="Not checked" />;
}

export function Estimate() {
  return <span className="rounded-full border border-border px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-muted" title="Worked out from the drawn massing and the assumptions; not survey or legal quantities">Estimate</span>;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
