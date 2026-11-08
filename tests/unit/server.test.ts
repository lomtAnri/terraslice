import { describe, expect, it } from "vitest";
import { maskText, redact } from "@/lib/server/log";
import { LIMITS, resetThrottle, take, throttle, ThrottleError } from "@/lib/server/throttle";
import { route } from "@/lib/server/http";

describe("rate limiting of the anonymous endpoints", () => {
  it("allows up to the limit in the window, then refuses with a retry time, then recovers", () => {
    resetThrottle();
    const lim = { max: 3, windowMs: 60_000 };
    const t0 = 1_000_000;
    expect(take("a", lim, t0).ok).toBe(true);
    expect(take("a", lim, t0 + 1000).ok).toBe(true);
    expect(take("a", lim, t0 + 2000).remaining).toBe(0);
    const no = take("a", lim, t0 + 3000);
    expect(no.ok).toBe(false);
    expect(no.retryAfterS).toBe(57);
    // another client is not affected
    expect(take("b", lim, t0 + 3000).ok).toBe(true);
    // the oldest request leaves the window
    expect(take("a", lim, t0 + 60_001).ok).toBe(true);
  });

  it("answers 429 with Retry-After through the route wrapper", async () => {
    resetThrottle();
    const h = route(async (req: Request) => { throttle("osm", "10.0.0.1"); return new Response(req.method); });
    for (let i = 0; i < LIMITS.osm.max; i++) expect((await h(new Request("http://x/api/osm"), {})).status).toBe(200);
    const r = await h(new Request("http://x/api/osm"), {});
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await r.json()).error.message).toMatch(/Too many requests/);
    expect(new ThrottleError(30).message).toMatch(/30 seconds/);
  });
});

describe("server logs", () => {
  it("hides secrets, masks email addresses and tokens in links", () => {
    const out = redact({ email: "nino.beridze@example.com", password: "hunter22", nested: { apiKey: "k", note: "see https://x.io/reset-password?token=abcDEF123&x=1" }, list: ["a@b.co"] }) as Record<string, unknown>;
    expect(out.password).toBe("[redacted]");
    expect(out.email).toBe("n***@example.com");
    expect((out.nested as Record<string, string>).apiKey).toBe("[redacted]");
    expect((out.nested as Record<string, string>).note).toBe("see https://x.io/reset-password?token=[redacted]&x=1");
    expect(out.list).toEqual(["a***@b.co"]);
    const e = redact(new Error("user z@q.io failed")) as Record<string, string>;
    expect(e.message).toBe("user z***@q.io failed");
    expect(maskText("no secrets here")).toBe("no secrets here");
  });
});
