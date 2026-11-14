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
    <nav aria-label="App" className="hidden items-center gap-0.5 sm:flex">
      {ITEMS.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className={cn("relative rounded-md px-2.5 py-1.5 text-[13px] transition-colors", active ? "font-medium text-fg after:absolute after:inset-x-2.5 after:-bottom-[13px] after:h-0.5 after:rounded-full after:bg-fg" : "text-muted hover:bg-surface-2 hover:text-fg")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
