import { createHash } from "node:crypto";

/**
 * A short, readable device name from a User-Agent ("Chrome on Windows"). Good enough for a list of
 * sessions; it is a hint for the owner, not an identity.
 */
export function deviceName(ua: string | null | undefined): string {
  if (!ua) return "Unknown device";
  const browser =
    /Edg(e|A|iOS)?\//.test(ua) ? "Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /SamsungBrowser\//.test(ua) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//.test(ua) ? "Firefox"
    : /CriOS\/|Chrome\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) && /Version\//.test(ua) ? "Safari"
    : /curl\/|python-requests|node-fetch|undici|Playwright/i.test(ua) ? "Script"
    : "Browser";
  const os =
    /iPhone/.test(ua) ? "iPhone"
    : /iPad/.test(ua) ? "iPad"
    : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows"
    : /Mac OS X|Macintosh/.test(ua) ? "macOS"
    : /CrOS/.test(ua) ? "ChromeOS"
    : /Linux/.test(ua) ? "Linux"
    : "";
  return os ? `${browser} on ${os}` : browser;
}

/**
 * The id a session is shown under. The stored id is the SHA-256 of the cookie token; hashing it once
 * more gives a handle that can be listed and revoked without the stored value ever leaving the server.
 */
export const publicSessionId = (storedId: string) => createHash("sha256").update(`session:${storedId}`).digest("hex").slice(0, 24);
