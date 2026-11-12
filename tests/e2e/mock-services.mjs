// Stand-ins for Overpass and Photon used by the Next.js server during end-to-end tests.
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const PORT = Number(process.env.MOCK_PORT || 4010);
const SITE = { lng: 44.8015, lat: 41.6938 };
const R = 6378137;
const at = (dx, dy) => ({ lon: SITE.lng + (dx * 180) / (Math.PI * R * Math.cos((SITE.lat * Math.PI) / 180)), lat: SITE.lat + (dy * 180) / (Math.PI * R) });
const rect = (x0, y0, x1, y1) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), at(x0, y0)];

const elements = [
  { type: "way", id: 1, tags: { building: "apartments", "building:levels": "5", name: "Block A" }, geometry: rect(-30, -20, 10, 15) },
  { type: "way", id: 2, tags: { building: "house" }, geometry: rect(60, 40, 75, 52) },
  { type: "way", id: 3, tags: { building: "yes", height: "18" }, geometry: rect(-120, 60, -90, 95) },
  { type: "way", id: 4, tags: { highway: "primary", name: "Rustaveli Avenue" }, geometry: [at(-400, 0), at(0, 25), at(140, 27)] },
  // the avenue crosses the river on a bridge, and the footway crosses the railway on a footbridge
  { type: "way", id: 41, tags: { highway: "primary", name: "Rustaveli Avenue", bridge: "yes", layer: "1" }, geometry: [at(140, 27), at(195, 28)] },
  { type: "way", id: 42, tags: { highway: "primary", name: "Rustaveli Avenue" }, geometry: [at(195, 28), at(400, 30)] },
  { type: "way", id: 5, tags: { highway: "footway" }, geometry: [at(-60, -300), at(-60, -185)] },
  { type: "way", id: 51, tags: { highway: "footway", bridge: "yes", layer: "1" }, geometry: [at(-60, -185), at(-60, -105)] },
  { type: "way", id: 52, tags: { highway: "footway" }, geometry: [at(-60, -105), at(-60, 300)] },
  { type: "way", id: 6, tags: { railway: "rail" }, geometry: [at(-400, -150), at(400, -140)] },
  { type: "way", id: 7, tags: { waterway: "river", name: "Mtkvari" }, geometry: [at(150, -400), at(170, 0), at(160, 400)] },
  { type: "way", id: 8, tags: { natural: "water" }, geometry: rect(200, -90, 260, -50) },
  { type: "way", id: 9, tags: { landuse: "forest" }, geometry: rect(-280, -260, -180, -170) },
  { type: "way", id: 10, tags: { leisure: "park", name: "Park" }, geometry: rect(-250, 150, -150, 250) },
  { type: "node", id: 11, ...at(20, 5), tags: { natural: "tree", height: "12" } },
  { type: "node", id: 12, ...at(-150, -40), tags: { natural: "tree" } },
  // a small grove in the park
  ...Array.from({ length: 16 }, (_, k) => ({ type: "node", id: 100 + k, ...at(-235 + (k % 4) * 25, 165 + Math.floor(k / 4) * 25), tags: { natural: "tree", height: String(8 + (k % 5) * 2) } })),
];

let overpassMode = process.env.OVERPASS_MODE || "ok";
let flakySeen = new Set();
/** bbox widths (degrees of longitude) of the Overpass queries received since the last reset */
let overpassLog = [];

let worldcoverMode = "ok";
/** Terraslice's own map data: "off" (empty manifest), "on" (a test region over the site) */
let geodataMode = "off";
const server = createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const send = (status, body, type = "application/json") => { res.writeHead(status, { "content-type": type }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
  if (url.pathname === "/__mode") {
    if (url.searchParams.has("overpass")) { overpassMode = url.searchParams.get("overpass") || "ok"; flakySeen = new Set(); overpassLog = []; }
    if (url.searchParams.has("log")) return send(200, { overpassMode, queries: overpassLog });
    if (url.searchParams.has("geodata")) geodataMode = url.searchParams.get("geodata") || "off";
    if (url.searchParams.has("worldcover")) worldcoverMode = url.searchParams.get("worldcover") || "ok";
    return send(200, { overpassMode, worldcoverMode });
  }
  if (url.pathname === "/geodata/manifest.json") {
    // the archive itself is served to the browser by the test (https://geodata.test/…, with Range)
    const datasets = geodataMode === "on" ? [{
      id: "ge-tbilisi-test", name: "Tbilisi centre (test)", country: "GE", bbox: [44.765, 41.675, 44.835, 41.725],
      url: "https://geodata.test/osm/ge-tbilisi-test/test.pmtiles", version: "test", built: "2026-11-13T00:00:00Z",
      bytes: 1382, features: 14, tiles: 2, schema: 1, source: "test fixture", license: "ODbL-1.0", attribution: "© OpenStreetMap contributors",
    }] : [];
    return send(200, { version: 1, updated: "2026-11-13T00:00:00Z", datasets });
  }
  if (url.pathname === "/api/interpreter") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const query = decodeURIComponent(body.replace(/^data=/, "").replace(/\+/g, " "));
      const m = /\[bbox:([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\]/.exec(query);
      const span = m ? Number(m[4]) - Number(m[2]) : 0;
      overpassLog.push({ span });
      if (overpassMode === "fail") return send(504, "# 504 Gateway Timeout", "text/plain");
      // the first query for each box fails, as public servers do when busy
      if (overpassMode === "flaky" && !flakySeen.has(m?.[0])) { flakySeen.add(m?.[0]); return send(429, "rate limited", "text/plain"); }
      // wide boxes are too dense for one response (~6 MB once normalised): the client has to split them
      if (overpassMode === "dense" && span > 0.008) {
        const s0 = Number(m[1]), w0 = Number(m[2]);
        const trees = Array.from({ length: 70_000 }, (_, k) => ({ type: "node", id: 1_000_000 + k, lat: s0 + 0.00001 * (k % 300), lon: w0 + 0.00001 * Math.floor(k / 300), tags: { natural: "tree", height: "11", species: "Platanus orientalis" } }));
        return send(200, { version: 0.6, elements: [...elements, ...trees] });
      }
      send(200, { version: 0.6, elements });
    });
    return;
  }
  if (url.pathname === "/api/" || url.pathname === "/api") {
    const q = (url.searchParams.get("q") || "").toLowerCase();
    if (q.includes("nowhere")) return send(200, { type: "FeatureCollection", features: [] });
    return send(200, { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [SITE.lng, SITE.lat] }, properties: { name: "Freedom Square", city: "Tbilisi", country: "Georgia", osm_value: "square" } }] });
  }
  if (url.pathname.startsWith("/worldcover/")) {
    // ESA WorldCover Cloud Optimized GeoTIFFs, served with HTTP Range like S3 (403 for missing files)
    const file = path.resolve("tests/fixtures/worldcover", path.basename(url.pathname));
    let size;
    try { size = statSync(file).size; } catch { res.writeHead(403); return res.end("AccessDenied"); }
    if (worldcoverMode === "fail") { res.writeHead(500); return res.end("InternalError"); }
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    if (!m) { res.writeHead(200, { "content-length": size, "accept-ranges": "bytes" }); return createReadStream(file).pipe(res); }
    const start = Number(m[1]), end = Math.min(size - 1, m[2] ? Number(m[2]) : size - 1);
    res.writeHead(206, { "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1, "accept-ranges": "bytes" });
    return createReadStream(file, { start, end }).pipe(res);
  }
  if (url.pathname === "/v1/archive") {
    // Open-Meteo historical weather: hourly wind, mostly from the west-north-west, stronger in winter
    const start = Date.parse(`${url.searchParams.get("start_date")}T00:00Z`), end = Date.parse(`${url.searchParams.get("end_date")}T23:00Z`);
    const time = [], speed = [], dir = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let t = start; t <= end; t += 3600e3) {
      const iso = new Date(t).toISOString().slice(0, 16), m = new Date(t).getUTCMonth();
      const winter = m <= 1 || m === 11;
      time.push(iso);
      speed.push(+(rnd() < 0.06 ? rnd() * 0.4 : (winter ? 3 : 1.5) + rnd() * 6).toFixed(1));
      dir.push(Math.round((rnd() < 0.7 ? 292 + (rnd() - 0.5) * 50 : 110 + (rnd() - 0.5) * 60) + 360) % 360);
    }
    return send(200, { latitude: Number(url.searchParams.get("latitude")), longitude: Number(url.searchParams.get("longitude")), hourly_units: { wind_speed_10m: "m/s" }, hourly: { time, wind_speed_10m: speed, wind_direction_10m: dir } });
  }
  if (url.pathname === "/reverse") return send(200, { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [SITE.lng, SITE.lat] }, properties: { name: "Old Tbilisi", city: "Tbilisi", country: "Georgia" } }] });
  send(404, { error: "not found" });
});
server.listen(PORT, () => console.log(`mock services on ${PORT}`));
