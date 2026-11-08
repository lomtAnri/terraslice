"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const ITEMS = [
  { href: "/dashboard", label: "Projects" },
  { href: "/account", label: "Account" },
  { href: "/billing", label: "Billing" },
];

export function AppNav() {
  const path = usePathname();
  return (
    <nav aria-label="App" className="hidden items-center gap-1 sm:flex">
      {ITEMS.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className={cn("rounded-lg px-3 py-2 text-sm transition-colors", active ? "bg-surface-2 font-medium text-fg" : "text-muted hover:bg-surface-2 hover:text-fg")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
