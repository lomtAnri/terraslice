"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export function MobileNav({ items, signedIn }: { items: { href: string; label: string }[]; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <div className="md:hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"} className="inline-flex size-9 items-center justify-center rounded-lg text-fg hover:bg-surface-2">
        {open ? <X className="size-5" /> : <MenuIcon className="size-5" />}
      </button>
      {open && (
        <div id="mobile-nav" className="fixed inset-x-0 bottom-0 top-16 z-40 animate-fade-in overflow-y-auto border-t border-border bg-bg px-4 pb-8 pt-4">
          <nav aria-label="Mobile" className="flex flex-col">
            {items.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="border-b border-border py-3.5 text-base text-fg">
                {n.label}
              </a>
            ))}
            {signedIn ? (
              <>
                <Link href="/dashboard" className="border-b border-border py-3.5 text-base text-fg">Dashboard</Link>
                <Link href="/account" className="border-b border-border py-3.5 text-base text-fg">Account</Link>
              </>
            ) : (
              <>
                <Link href="/login" className="border-b border-border py-3.5 text-base text-fg">Sign in</Link>
                <Link href="/signup" className="border-b border-border py-3.5 text-base text-fg">Create account</Link>
              </>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
