import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Surface container: hairline border, 12 px radius, the soft shadow only when it floats. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-border bg-surface", className)} {...rest} />;
}

/** Section heading used across the dashboard and settings pages. */
export function SectionHeader({ title, description, id, actions, eyebrow }: { title: ReactNode; description?: ReactNode; id?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h2 id={id} className="text-[17px] font-semibold tracking-tight text-fg">{title}</h2>
        {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";
const tones: Record<Tone, string> = {
  neutral: "border-border bg-surface-2 text-muted",
  accent: "border-transparent bg-accent-soft text-accent",
  success: "border-transparent bg-success-soft text-success",
  warning: "border-transparent bg-warning-soft text-warning",
  danger: "border-transparent bg-danger-soft text-danger",
};

/** Small status or format tag. */
export function Badge({ tone = "neutral", mono, className, children }: { tone?: Tone; mono?: boolean; className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex h-5 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium", mono && "font-mono uppercase tracking-wide", tones[tone], className)}>{children}</span>;
}

/** Empty state: a contour motif, a line of text and an optional action. */
export function EmptyState({ icon, title, body, action, className }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("relative flex flex-col items-center gap-2 overflow-hidden px-6 py-12 text-center", className)}>
      <svg aria-hidden="true" viewBox="0 0 200 80" className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-[min(520px,100%)] -translate-y-1/2 text-contour opacity-[0.18]">
        {[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx="100" cy="40" rx={20 + i * 19} ry={9 + i * 7.5} fill="none" stroke="currentColor" strokeWidth={i === 2 ? 1 : 0.5} />)}
      </svg>
      {icon && <span className="relative grid size-10 place-items-center rounded-xl border border-border bg-surface text-muted shadow-soft [&>svg]:size-5">{icon}</span>}
      <p className="relative mt-1 text-sm font-medium text-fg">{title}</p>
      {body && <p className="relative max-w-sm text-[13px] text-muted">{body}</p>}
      {action && <div className="relative mt-3">{action}</div>}
    </div>
  );
}

/** Table classes shared by the dashboard tables. */
export const table = {
  wrap: "overflow-x-auto",
  table: "w-full text-[13px]",
  head: "border-b border-border bg-surface-2/60 text-left",
  th: "eyebrow px-4 py-2.5 font-normal",
  row: "border-b border-border last:border-0 transition-colors hover:bg-surface-2/50",
  td: "px-4 py-3",
};

/** A tooltip shown on hover and keyboard focus (CSS only); the label is also the accessible name. */
export function Tip({ label, side = "bottom", children, className }: { label: string; side?: "bottom" | "right" | "top"; children: ReactNode; className?: string }) {
  const pos = side === "right" ? "left-full top-1/2 ml-2 -translate-y-1/2" : side === "top" ? "bottom-full left-1/2 mb-2 -translate-x-1/2" : "left-1/2 top-full mt-2 -translate-x-1/2";
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span role="presentation" className={cn("pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-fg px-2 py-1 text-[11px] font-medium text-bg opacity-0 shadow-float transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100", pos)}>{label}</span>
    </span>
  );
}
