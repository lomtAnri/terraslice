import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SocialLinks, SocialSection } from "@/components/site/social-links";
import { organizationLd } from "@/lib/seo";
import { activeSocialProfiles, isValidProfileUrl, SOCIAL_ICON_PATHS, SOCIAL_PROFILES, type SocialProfile } from "@/lib/social";

const sample = (id: SocialProfile["id"], url: string): SocialProfile => ({ ...SOCIAL_PROFILES.find((p) => p.id === id)!, url });

describe("social profile config", () => {
  it("accepts only https URLs on the platform's own domain", () => {
    const ig = SOCIAL_PROFILES.find((p) => p.id === "instagram")!;
    expect(isValidProfileUrl({ ...ig, url: "https://www.instagram.com/example/" })).toBe(true);
    expect(isValidProfileUrl({ ...ig, url: "https://instagram.com/example" })).toBe(true);
    expect(isValidProfileUrl({ ...ig, url: "" })).toBe(false);
    expect(isValidProfileUrl({ ...ig, url: "http://www.instagram.com/example" })).toBe(false);
    expect(isValidProfileUrl({ ...ig, url: "https://instagram.com.evil.example/x" })).toBe(false);
    expect(isValidProfileUrl({ ...ig, url: "https://notinstagram.com/x" })).toBe(false);
    expect(isValidProfileUrl({ ...ig, url: "https://user:pw@instagram.com/x" })).toBe(false);
    expect(isValidProfileUrl({ ...ig, url: "javascript:alert(1)" })).toBe(false);
    const x = SOCIAL_PROFILES.find((p) => p.id === "x")!;
    expect(isValidProfileUrl({ ...x, url: "https://x.com/example" })).toBe(true);
    expect(isValidProfileUrl({ ...x, url: "https://twitter.com/example" })).toBe(true);
  });

  it("every URL filled in the config is valid (catches typos before they ship)", () => {
    for (const p of SOCIAL_PROFILES) if (p.url) expect(isValidProfileUrl(p), `${p.id}: ${p.url}`).toBe(true);
  });

  it("has an icon for every platform and unique ids", () => {
    expect(new Set(SOCIAL_PROFILES.map((p) => p.id)).size).toBe(SOCIAL_PROFILES.length);
    for (const p of SOCIAL_PROFILES) expect(SOCIAL_ICON_PATHS[p.id]).toMatch(/^M/);
  });

  it("hides invalid and empty entries", () => {
    const list = [sample("instagram", "https://www.instagram.com/example/"), sample("x", ""), sample("youtube", "https://evil.example/@x")];
    expect(activeSocialProfiles(list).map((p) => p.id)).toEqual(["instagram"]);
  });
});

describe("social components", () => {
  it("render nothing without configured profiles", () => {
    expect(renderToStaticMarkup(createElement(SocialLinks, { profiles: [] }))).toBe("");
    expect(renderToStaticMarkup(createElement(SocialSection, { profiles: [] }))).toBe("");
  });

  it("open profiles safely in a new tab with an accessible label", () => {
    const html = renderToStaticMarkup(createElement(SocialLinks, { profiles: [sample("linkedin", "https://www.linkedin.com/company/example/")] }));
    expect(html).toContain('href="https://www.linkedin.com/company/example/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="TOPOLUMA on LinkedIn (opens in a new tab)"');
    const section = renderToStaticMarkup(createElement(SocialSection, { profiles: [sample("youtube", "https://www.youtube.com/@example")] }));
    expect(section).toContain("Follow TOPOLUMA");
    expect(section).toContain('rel="noopener noreferrer"');
  });

  it("adds sameAs to the Organization data only for real profiles", () => {
    const ld = organizationLd() as Record<string, unknown>;
    const active = activeSocialProfiles();
    if (active.length) expect(ld.sameAs).toEqual(active.map((p) => p.url));
    else expect(ld).not.toHaveProperty("sameAs");
  });
});

describe("social asset package", () => {
  const dir = path.resolve(__dirname, "../../public/brand/social");
  it("ships every PNG listed in the manifest at the stated size", () => {
    const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8")) as { files: { file: string; w: number; h: number }[] };
    expect(manifest.files.length).toBeGreaterThan(60);
    for (const f of manifest.files) {
      const buf = readFileSync(path.join(dir, f.file));
      // PNG IHDR: width and height are big-endian at bytes 16 and 20
      expect([buf.readUInt32BE(16), buf.readUInt32BE(20)], f.file).toEqual([f.w, f.h]);
    }
  });

  it("includes the required folders and platform files", () => {
    for (const rel of [
      "logos/topoluma-mark.png", "logos/topoluma-logo-on-dark.png", "logos/topoluma-logo-on-light.png", "logos/topoluma-icon-square.png", "logos/favicon/favicon.ico",
      "profile-images/dark/instagram-profile-1080.png", "profile-images/dark/linkedin-logo-400.png",
      "banners/facebook-cover-1640x624.png", "banners/linkedin-cover-1128x191.png", "banners/x-header-1500x500.png", "banners/youtube-banner-2560x1440.png",
      "post-templates/template-portrait-1080x1350.svg", "stories/story-cta-1080x1920.png", "thumbnails/youtube-thumbnail-template-1280x720.png",
    ]) expect(existsSync(path.join(dir, rel)), rel).toBe(true);
  });
});
