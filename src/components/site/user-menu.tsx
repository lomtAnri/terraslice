"use client";

import { LayoutGrid, LogOut, Map, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PublicUser } from "@/lib/auth/types";
import { api } from "@/lib/client/api";
import { Menu, MenuItem } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
}

export function UserMenu({ user }: { user: PublicUser }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } catch (e) {
      toast({ kind: "error", title: "Could not sign out", body: e instanceof Error ? e.message : undefined });
      setBusy(false);
    }
  };
  return (
    <Menu
      label="Account"
      trigger={({ open, toggle }) => (
        <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="menu" className="flex size-8 items-center justify-center rounded-full border border-border bg-surface-2 text-xs font-semibold text-fg ring-offset-2 ring-offset-bg transition hover:ring-2 hover:ring-accent/40" aria-label={`Account menu for ${user.name}`}>
          {initials(user.name)}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-border" />
          <MenuItem icon={<LayoutGrid />} onClick={() => { close(); router.push("/dashboard"); }}>Dashboard</MenuItem>
          <MenuItem icon={<Map />} onClick={() => { close(); router.push("/studio"); }}>New project</MenuItem>
          <MenuItem icon={<UserRound />} onClick={() => { close(); router.push("/account"); }}>Account settings</MenuItem>
          <div className="my-1 h-px bg-border" />
          <MenuItem icon={<LogOut />} onClick={signOut} disabled={busy}>{busy ? "Signing out…" : "Sign out"}</MenuItem>
        </>
      )}
    </Menu>
  );
}
