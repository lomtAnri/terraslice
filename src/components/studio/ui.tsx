import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PanelSection({ title, description, children, action, className }: { title: string; description?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-tight text-fg">{title}</h3>
          {description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-1.5">
      <div className="min-w-0">
        <div className="text-[13px] text-fg">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <div className="flex items-center justify-end">{children}</div>
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2/60 px-3 py-2">
      <div className="eyebrow !text-[10px]">{label}</div>
      <div className="mt-0.5 font-mono text-[13px] tabular-nums text-fg">{value}</div>
    </div>
  );
}

export const smallSelect = "h-8 rounded-md border border-border-strong/80 bg-surface px-2 text-[13px] text-fg transition-[border-color,box-shadow] hover:border-border-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/20";
export const smallInput = "h-8 w-24 rounded-md border border-border-strong/80 bg-surface px-2 text-right font-mono text-[13px] tabular-nums text-fg transition-[border-color,box-shadow] hover:border-border-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/20 aria-[invalid=true]:border-danger";
