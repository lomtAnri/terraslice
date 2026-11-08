"use client";

import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import type { PublicUser } from "@/lib/auth/types";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";

/** Signed-in state for static marketing pages, fetched after load so the pages stay cacheable. */
export function HeaderAuth({ nav }: { nav: { href: string; label: string }[] }) {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d: { user: PublicUser | null }) => { if (!cancelled) setUser(d.user); })
      .catch(() => { if (!cancelled) setUser(null); });
    return () => { cancelled = true; };
  }, []);
  return (
    <>
      {user ? (
        <>
          <ButtonLink href="/dashboard" variant="ghost" size="sm" className="hidden sm:inline-flex">Dashboard</ButtonLink>
          <ButtonLink href="/studio" size="sm" className="hidden sm:inline-flex">Open studio</ButtonLink>
          <UserMenu user={user} />
        </>
      ) : (
        <>
          <ButtonLink href="/login" variant="ghost" size="sm" className={`hidden sm:inline-flex ${user === undefined ? "invisible" : ""}`}>Sign in</ButtonLink>
          <ButtonLink href="/studio" size="sm">Open studio</ButtonLink>
        </>
      )}
      <MobileNav items={nav} signedIn={!!user} />
    </>
  );
}
