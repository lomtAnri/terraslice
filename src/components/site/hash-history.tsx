"use client";

import { useEffect } from "react";

/**
 * Plain in-page links (`<a href="#faq">`, the skip link, the guide's table of
 * contents) create history entries without the Next.js router state. When the
 * visitor later presses Back onto such an entry, the router ignores it and the
 * previous page stays on screen. Copy the router state into those entries so
 * Back and Forward always restore the right page.
 */
export function HashHistoryFix() {
  useEffect(() => {
    let saved: unknown = window.history.state;
    const remember = () => {
      if (window.history.state != null) saved = window.history.state;
    };
    const onHashChange = () => {
      if (window.history.state == null && saved != null) window.history.replaceState(saved, "", window.location.href);
      remember();
    };
    // capture runs before the browser performs the hash navigation
    document.addEventListener("click", remember, true);
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("popstate", remember);
    return () => {
      document.removeEventListener("click", remember, true);
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("popstate", remember);
    };
  }, []);
  return null;
}
