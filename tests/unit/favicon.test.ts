import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const pub = (f: string) => readFileSync(join(process.cwd(), "public", f));
/** width and height from a PNG's IHDR chunk */
const pngSize = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];

describe("favicon files", () => {
  it("PNG icons are square at the size their name and link promise", () => {
    for (const [file, size] of [["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["favicon-48x48.png", 48], ["favicon-96x96.png", 96],
      ["icon1.png", 192], ["apple-touch-icon.png", 180], ["android-chrome-192x192.png", 192], ["android-chrome-512x512.png", 512]] as const) {
      const b = pub(file);
      expect(b.subarray(1, 4).toString(), file).toBe("PNG");
      expect(pngSize(b), file).toEqual([size, size]);
    }
  });

  it("favicon.ico holds 16, 32 and 48 px images", () => {
    const b = pub("favicon.ico");
    expect(b.readUInt16LE(2)).toBe(1); // icon type
    const n = b.readUInt16LE(4);
    const sizes = Array.from({ length: n }, (_, i) => b[6 + 16 * i] || 256);
    expect(sizes.sort((a, z) => a - z)).toEqual([16, 32, 48]);
  });

  it("the SVG favicon is the brand mark and the legacy icon URLs keep the same images", () => {
    expect(pub("favicon.svg").toString()).toContain('fill="#86ad8f"');
    expect(pub("icon.svg").equals(pub("favicon.svg"))).toBe(true);
    expect(pub("favicon-48x48.png").equals(pub("brand/social/logos/favicon/favicon-48.png"))).toBe(true);
    expect(pub("icon1.png").equals(pub("brand/social/logos/favicon/favicon-192.png"))).toBe(true);
  });

  it("the standard-size files are exact copies of the brand kit", () => {
    for (const [file, kit] of [["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["android-chrome-192x192.png", 192], ["android-chrome-512x512.png", 512]] as const) {
      expect(pub(file).equals(pub(`brand/social/logos/favicon/favicon-${kit}.png`)), file).toBe(true);
    }
  });
});
