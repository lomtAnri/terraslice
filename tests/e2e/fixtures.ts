import { crc32, deflateSync } from "node:zlib";
import type { BrowserContext, Page } from "@playwright/test";

/** Test site: central Tbilisi. */
export const SITE = { lng: 44.8015, lat: 41.6938 };

const R = 6378137;
const toLocal = (lng: number, lat: number) => [((lng - SITE.lng) * Math.PI * R * Math.cos((SITE.lat * Math.PI) / 180)) / 180, ((lat - SITE.lat) * Math.PI * R) / 180];

/** Smooth synthetic terrain: a hill 60 m above a 450 m plain that tilts east. */
export function height(lng: number, lat: number) {
  const [x, y] = toLocal(lng, lat);
  return 450 + 60 * Math.exp(-((x - 80) ** 2 + (y + 40) ** 2) / (2 * 220 ** 2)) + 0.015 * x;
}

export function png(width: number, height: number, rgba: Uint8Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

export function terrariumTile(z: number, x: number, y: number, size = 256): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  const n = Math.pow(2, z) * size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const gx = x * size + i + 0.5, gy = y * size + j + 0.5;
    const lng = (gx / n) * 360 - 180;
    const lat = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - (2 * Math.PI * gy) / n));
    // the tilt would leave the Terrarium range far away (zoomed-out tiles); real terrain stays within it
    const v = Math.min(9000, Math.max(-500, height(lng, lat))) + 32768;
    const k = (j * size + i) * 4;
    rgba[k] = Math.floor(v / 256); rgba[k + 1] = Math.floor(v % 256); rgba[k + 2] = Math.floor((v % 1) * 256); rgba[k + 3] = 255;
  }
  return png(size, size, rgba);
}

/** Deepest zoom the mock Mapterhorn serves (512 px tiles); deeper requests get 404 like the real service outside high-resolution areas. */
export const MAPTERHORN_MAX_ZOOM = 13;

/** A 16 px tile of one colour with slight texture, so it reads as imagery (a flat tile counts as empty). */
export function textured(r: number, g: number, b: number) {
  const n = 16, rgba = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const d = ((i * 7919) % 13) - 6;
    rgba.set([r + d, g + d, b + d, 255], i * 4);
  }
  return png(n, n, rgba);
}

/** Colours of the mocked imagery providers, for pixel checks. */
export const IMAGERY_COLORS = { esri: [210, 60, 50], eox: [40, 170, 70], gibs: [50, 90, 210], usgs: [220, 190, 40], oam: [150, 60, 190] } as const;

/** A mock OpenAerialMap survey over Freedom Square, Tbilisi. */
export const OAM_ITEM = {
  type: "Feature", id: "e2e-survey-1", bbox: [44.795, 41.689, 44.808, 41.698],
  properties: { title: "Test drone survey", gsd: 0.12, license: "CC-BY-4.0", start_datetime: "2025-05-31T20:00:00Z", "oam:platform_type": "uav", providers: [{ name: "E2E pilot" }] },
};

export const STYLE = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {},
  layers: [{ id: "bg", type: "background", paint: { "background-color": "#eeeae2" } }],
};

/** Serve map styles, glyphs, satellite and elevation tiles locally (the sandbox has no internet). */
export async function mockTiles(ctx: BrowserContext | Page) {
  await ctx.route(/tiles\.openfreemap\.org\/styles\//, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(STYLE), headers: { "access-control-allow-origin": "*" } }));
  await ctx.route(/tiles\.openfreemap\.org\/fonts\//, (r) => r.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.alloc(0), headers: { "access-control-allow-origin": "*" } }));
  await ctx.route(/tiles\.openfreemap\.org\/planet/, (r) => r.fulfill({ status: 503, body: "" }));
  const tile = (c: readonly number[]) => ({ status: 200, contentType: "image/png", body: textured(c[0], c[1], c[2]), headers: { "access-control-allow-origin": "*" } });
  await ctx.route(/ibasemaps-api\.arcgis\.com/, (r) => r.fulfill(tile(IMAGERY_COLORS.esri)));
  await ctx.route(/tiles\.maps\.eox\.at/, (r) => r.fulfill(tile(IMAGERY_COLORS.eox)));
  // NASA GIBS: a date with no imagery (2016-01-01) answers 404 like a missing day
  await ctx.route(/gibs\.earthdata\.nasa\.gov/, (r) => r.request().url().includes("/2016-01-01/") ? r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }) : r.fulfill(tile(IMAGERY_COLORS.gibs)));
  await ctx.route(/basemap\.nationalmap\.gov/, (r) => r.fulfill(tile(IMAGERY_COLORS.usgs)));
  await ctx.route(/api\.imagery\.hotosm\.org\/stac\/search/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ type: "FeatureCollection", features: [OAM_ITEM] }), headers: { "access-control-allow-origin": "*" } }));
  await ctx.route(/api\.imagery\.hotosm\.org\/raster\//, (r) => r.fulfill(tile(IMAGERY_COLORS.oam)));
  await ctx.route(/services\.arcgisonline\.com\/arcgis\/rest\/services\/World_Imagery\/MapServer\/identify/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ results: [{ layerName: "World Imagery", attributes: { "DATE (YYYYMMDD)": "20251009", "RESOLUTION (M)": "0.34", "ACCURACY (M)": "8.47", DESCRIPTION: "LG02" } }] }), headers: { "access-control-allow-origin": "*" } }));
  await ctx.route(/tiles\.mapterhorn\.com\/(\d+)\/(\d+)\/(\d+)\.webp/, (r) => {
    const [z, x, y] = /\/(\d+)\/(\d+)\/(\d+)\.webp/.exec(r.request().url())!.slice(1).map(Number);
    if (z > MAPTERHORN_MAX_ZOOM) return r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
    // PNG bytes under a .webp name: browsers decode by content, as they would the real WebP
    return r.fulfill({ status: 200, contentType: "image/png", body: terrariumTile(z, x, y, 512), headers: { "access-control-allow-origin": "*" } });
  });
  await ctx.route(/elevation-tiles-prod\/terrarium\/(\d+)\/(\d+)\/(\d+)\.png/, (r) => {
    const m = /terrarium\/(\d+)\/(\d+)\/(\d+)\.png/.exec(r.request().url())!;
    r.fulfill({ status: 200, contentType: "image/png", body: terrariumTile(+m[1], +m[2], +m[3]), headers: { "access-control-allow-origin": "*" } });
  });
}
