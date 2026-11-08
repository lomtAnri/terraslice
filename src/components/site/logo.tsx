import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden="true">
      <rect width="32" height="32" rx="8.5" fill="var(--accent)" />
      <path d="M6 23.5c3.2-1.6 5.8-6.8 10-6.8s6.8 5.2 10 6.8" fill="none" stroke="var(--accent-fg)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M10.2 16.4c1.6-1.9 3.4-4.9 5.8-4.9s4.2 3 5.8 4.9" fill="none" stroke="var(--accent-fg)" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.8" />
      <path d="M13.6 10.2c.8-.9 1.5-2.2 2.4-2.2s1.6 1.3 2.4 2.2" fill="none" stroke="var(--accent-fg)" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.6" />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2 rounded-lg font-semibold tracking-tight text-fg", className)} aria-label="Terraslice home">
      <LogoMark className="transition-transform group-hover:-rotate-6" />
      <span className="text-[17px]">Terraslice</span>
    </Link>
  );
}
