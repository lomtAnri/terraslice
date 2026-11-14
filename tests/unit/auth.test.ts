import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deviceName, publicSessionId } from "@/lib/auth/devices";
import { breachCount } from "@/lib/auth/breached";
import { emailChangeConfirmMail, emailChangeRequestedMail, emailChangedMail, layout, passwordChangedMail, resetMail, verifyMail } from "@/lib/server/mail";

describe("device names for the session list", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Chrome on Windows"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", "Edge on Windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15", "Safari on macOS"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1", "Chrome on iPhone"],
    ["Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0", "Firefox on Android"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0", "Firefox on Linux"],
    ["curl/8.5.0", "Script"],
  ])("%s → %s", (ua, name) => expect(deviceName(ua)).toBe(name));

  it("copes with a missing header", () => {
    expect(deviceName(null)).toBe("Unknown device");
    expect(deviceName("")).toBe("Unknown device");
  });

  it("lists sessions under a derived id, never the stored one", () => {
    const stored = createHash("sha256").update("cookie-token").digest("hex");
    const id = publicSessionId(stored);
    expect(id).toMatch(/^[0-9a-f]{24}$/);
    expect(stored).not.toContain(id);
    expect(publicSessionId(stored)).toBe(id);
    expect(publicSessionId(stored.replace(/.$/, "0"))).not.toBe(id);
  });
});

describe("leaked password check (k-anonymity)", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  const sha1 = (p: string) => createHash("sha1").update(p).digest("hex").toUpperCase();

  it("sends only the first five characters of the hash and finds the suffix", async () => {
    const h = sha1("password123");
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(String(url));
      return new Response(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${h.slice(5)}:2512\r\nFFFFF:0`);
    }) as unknown as typeof fetch;
    expect(await breachCount("password123", fake)).toBe(2512);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(new RegExp(`/range/${h.slice(0, 5)}$`));
    expect(calls[0]).not.toContain(h.slice(5));
    expect(calls[0]).not.toContain("password123");
  });

  it("answers 0 when the password is not listed, and null (fail open) on errors", async () => {
    const empty = (async () => new Response("00000000000000000000000000000000000:3")) as unknown as typeof fetch;
    expect(await breachCount("a very unusual passphrase 7", empty)).toBe(0);
    const down = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    expect(await breachCount("whatever", down)).toBeNull();
    const broken = (async () => { throw new Error("network"); }) as unknown as typeof fetch;
    expect(await breachCount("whatever", broken)).toBeNull();
  });

  it("can be turned off", async () => {
    vi.stubEnv("PWNED_PASSWORDS", "off");
    const never = vi.fn();
    expect(await breachCount("password", never as unknown as typeof fetch)).toBeNull();
    expect(never).not.toHaveBeenCalled();
  });
});

describe("transactional email templates", () => {
  it("escapes user text, carries the mark, a preheader and a plain-text twin", () => {
    const { html, text } = layout({ preheader: "Pre <b>", title: "Hi & bye", lines: ["Hello <script>alert(1)</script>"], button: { label: "Go", url: "https://topoluma.com/x?token=a&b=1" }, note: "Note" });
    expect(html).toContain("Hi &amp; bye");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("/email/topoluma-mark.png");
    expect(html).toContain("Pre &lt;b&gt;");
    expect(html).toContain('href="https://topoluma.com/x?token=a&amp;b=1"');
    expect(text).toContain("https://topoluma.com/x?token=a&b=1");
    expect(text).toContain("Hello <script>alert(1)</script>");
    expect(text).not.toContain("<td");
  });

  it("has a clear subject and one action for each message", () => {
    const link = "https://topoluma.com/reset-password?token=abc";
    expect(resetMail("a@b.co", "Ana", link)).toMatchObject({ to: "a@b.co", subject: "Reset your TOPOLUMA password" });
    expect(resetMail("a@b.co", "Ana", link).html).toContain("Choose a new password");
    expect(verifyMail("a@b.co", "Ana", link).html).toContain("Confirm my email");
    expect(emailChangeConfirmMail("new@b.co", "Ana", link)).toMatchObject({ to: "new@b.co", subject: "Confirm your new email for TOPOLUMA" });
    expect(passwordChangedMail("a@b.co", "Ana").text).toContain("/forgot-password");
  });

  it("never shows the full new address to the old one", () => {
    for (const m of [emailChangeRequestedMail("old@b.co", "Ana", "nino.beridze@example.com"), emailChangedMail("old@b.co", "Ana", "nino.beridze@example.com")]) {
      expect(m.to).toBe("old@b.co");
      expect(m.text).toContain("n***@example.com");
      expect(m.text).not.toContain("nino.beridze");
      expect(m.html).not.toContain("nino.beridze");
    }
  });
});

describe("without an email service", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("knows when a message can reach anyone", async () => {
    const { mailReachable } = await import("@/lib/server/mail");
    vi.stubEnv("MAIL_DRIVER", "");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("MAIL_OUTBOX_DIR", "");
    expect(mailReachable()).toBe(false); // serverless, nothing connected: links would be lost
    vi.stubEnv("MAIL_OUTBOX_DIR", "/tmp/outbox");
    expect(mailReachable()).toBe(true); // a readable outbox (tests)
    vi.stubEnv("MAIL_OUTBOX_DIR", "");
    vi.stubEnv("MAIL_DRIVER", "resend");
    expect(mailReachable()).toBe(true);
    vi.stubEnv("MAIL_DRIVER", "");
    vi.stubEnv("VERCEL", "");
    expect(mailReachable()).toBe(true); // a local install keeps an outbox folder
  });

  it("sends nothing, writes nothing and does not fail the request on a serverless host", async () => {
    const { sendMail, resetMail } = await import("@/lib/server/mail");
    vi.stubEnv("MAIL_DRIVER", "");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("MAIL_OUTBOX_DIR", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(sendMail(resetMail("a@b.co", "Ana", "https://topoluma.com/reset-password?token=x"))).resolves.toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
