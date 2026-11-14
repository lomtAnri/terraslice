"use client";

import Link from "next/link";
import { useId } from "react";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/cn";

/**
 * The TOPOLUMA mark. It follows the theme: a graphite tile on light pages, a warm-white tile on
 * dark ones, with the summit always in terrain green. `animated` traces the contours (loading).
 */
export function LogoMark({ className, animated }: { className?: string; animated?: boolean }) {
  const clip = `tile-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7 shrink-0", className)} aria-hidden="true">
      <defs>
        <clipPath id={clip}><rect width="32" height="32" rx={BRAND.tileRadius} /></clipPath>
      </defs>
      <rect width="32" height="32" rx={BRAND.tileRadius} fill="var(--fg)" />
      <g clipPath={`url(#${clip})`} fill="none" stroke="var(--bg)" strokeWidth={BRAND.strokeWidth} strokeLinejoin="round">
        {BRAND.contours.map((d, i) => (
          <path key={i} d={d} pathLength={animated ? 1 : undefined} strokeDasharray={animated ? 1 : undefined} className={animated ? "animate-trace" : undefined} style={animated ? { animationDelay: `${i * 0.18}s` } : undefined} />
        ))}
      </g>
      <path d={BRAND.summit} fill="var(--accent)" />
    </svg>
  );
}

/** The wordmark: set in capitals with open tracking, like a survey sheet title. */
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("text-[15px] font-semibold leading-none tracking-[var(--tracking-brand)] text-fg", className)}>{BRAND.name}</span>;
}

export function Logo({ className, href = "/", compact }: { className?: string; href?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5 rounded-md text-fg", className)} aria-label={`${BRAND.name} home`}>
      <LogoMark className="size-7 transition-transform duration-300 group-hover:scale-[1.04]" />
      {!compact && <Wordmark />}
    </Link>
  );
}

/** Full-area loading state with the tracing mark. */
export function BrandLoader({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col items-center gap-3 text-sm text-muted", className)}>
      <LogoMark animated className="size-10" />
      <span>{label}</span>
    </div>
  );
}
