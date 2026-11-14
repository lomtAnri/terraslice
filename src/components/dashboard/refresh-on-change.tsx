"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PROJECTS_CHANGED } from "./saved-files";

/** Re-renders the server parts of the dashboard (the overview numbers) when projects change. */
export function RefreshOnChange() {
  const router = useRouter();
  useEffect(() => {
    const on = () => router.refresh();
    window.addEventListener(PROJECTS_CHANGED, on);
    return () => window.removeEventListener(PROJECTS_CHANGED, on);
  }, [router]);
  return null;
}
