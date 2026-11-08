import "server-only";
import { randomUUID } from "node:crypto";

/**
 * Server logging: one JSON line per event, so a host's log collector can parse it. Fields whose
 * names suggest secrets are replaced, email addresses are masked, and long values are cut. Never
 * pass request bodies with passwords on purpose; the redaction is a safety net, not a licence.
 */

const SECRET_KEY = /pass(word)?|token|secret|authorization|cookie|api[-_]?key|signature|session/i;
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
/** query strings that carry tokens, e.g. ?token=…, are masked too */
const TOKEN_IN_URL = /([?&](?:token|key|signature|code)=)[^&\s"]+/gi;

export function maskText(s: string): string {
  return s.replace(EMAIL, "$1***@$2").replace(TOKEN_IN_URL, "$1[redacted]");
}

export function redact(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (typeof value === "string") return maskText(value.length > 2000 ? `${value.slice(0, 2000)}…` : value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    const cause = (value as Error & { cause?: unknown }).cause;
    return { name: value.name, message: maskText(value.message), stack: value.stack?.split("\n").slice(0, 8).map(maskText).join("\n"), ...(cause ? { cause: redact(cause, depth + 1) } : {}) };
  }
  if (depth > 4) return "[…]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    return out;
  }
  return String(value);
}

type Level = "info" | "warn" | "error";

function write(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...(redact(fields) as Record<string, unknown>) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, fields?: Record<string, unknown>) => write("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => write("warn", event, fields),
  error: (event: string, fields?: Record<string, unknown>) => write("error", event, fields),
};

export const requestId = () => randomUUID().slice(0, 8);
