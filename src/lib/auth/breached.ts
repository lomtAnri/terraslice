import "server-only";
import { createHash } from "node:crypto";
import { HttpError } from "../server/http";
import { log } from "../server/log";

/**
 * Is this password in the Have I Been Pwned list of leaked passwords? Uses the k-anonymity range
 * API: only the first five characters of the password's SHA-1 leave the server, never the password
 * or its full hash. Fails open (a slow or missing answer never blocks a sign-up). PWNED_PASSWORDS=off
 * turns the check off (tests, offline installs).
 */
export async function breachCount(password: string, fetcher: typeof fetch = fetch): Promise<number | null> {
  if ((process.env.PWNED_PASSWORDS ?? "on").toLowerCase() === "off") return null;
  const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5), suffix = sha1.slice(5);
  try {
    const res = await fetcher(`${process.env.PWNED_PASSWORDS_URL || "https://api.pwnedpasswords.com"}/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "TOPOLUMA password check" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    for (const line of (await res.text()).split("\n")) {
      const [hash, count] = line.trim().split(":");
      if (hash === suffix) return Number(count) || 0;
    }
    return 0;
  } catch (e) {
    log.warn("auth.pwned_check_skipped", { error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

/** Throw a field error when the password is known from data breaches. */
export async function assertNotBreached(password: string, field = "password") {
  const n = await breachCount(password);
  if (n && n > 0) {
    const msg = "This password has appeared in known data breaches. Choose a different one.";
    throw new HttpError(400, msg, { [field]: msg });
  }
}
