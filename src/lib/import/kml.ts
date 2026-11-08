import { unzipSync, strFromU8 } from "fflate";
import type { XY } from "../geo/types";
import { ImportError, type ParsedFile, type SrcFeature } from "./types";

/** A minimal XML tree: enough for KML (elements, attributes, text, CDATA). Works without a DOM. */
interface El { name: string; attrs: Record<string, string>; children: El[]; text: string }

function parseXml(src: string): El {
  const root: El = { name: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) { const local = m[2].replace(/^.*:/, ""); for (let k = stack.length - 1; k > 0; k--) if (stack[k].name === local) { stack.length = k; break; } }
    else if (m[3]) {
      const attrs: Record<string, string> = {};
      for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1].replace(/^.*:/, "")] = decode(a[2] ?? a[3] ?? "");
      const el: El = { name: m[3].replace(/^.*:/, ""), attrs, children: [], text: "" };
      top.children.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6] !== undefined) top.text += decode(m[6]);
  }
  return root;
}

const kids = (e: El, name: string) => e.children.filter((c) => c.name === name);
const kid = (e: El, name: string) => e.children.find((c) => c.name === name);
function* deep(e: El, name: string): Generator<El> { for (const c of e.children) { if (c.name === name) yield c; yield* deep(c, name); } }

/** "lon,lat[,alt] lon,lat …" */
const coords = (s: string): XY[] => s.trim().split(/\s+/).map((t) => t.split(",").map(Number)).filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0], p[1]] as XY);
/** KML aabbggrr → #rrggbb */
const kmlColor = (s?: string) => (s && /^[0-9a-f]{8}$/i.test(s.trim()) ? `#${s.trim().slice(6, 8)}${s.trim().slice(4, 6)}${s.trim().slice(2, 4)}` : undefined);

export function parseKml(text: string, layerName: string): ParsedFile {
  const root = parseXml(text);
  const kml = [...deep(root, "kml")][0] ?? root;
  if (!kml.children.length) throw new ImportError("This file is not KML.");
  // shared styles: id → line/poly colour
  const styles = new Map<string, string>();
  for (const s of deep(kml, "Style")) {
    const c = kmlColor(kid(kid(s, "LineStyle") ?? s, "color")?.text) ?? kmlColor(kid(kid(s, "PolyStyle") ?? s, "color")?.text);
    if (s.attrs.id && c) styles.set(s.attrs.id, c);
  }
  for (const m of deep(kml, "StyleMap")) {
    const normal = kids(m, "Pair").find((p) => kid(p, "key")?.text.trim() === "normal");
    const url = normal && kid(normal, "styleUrl")?.text.trim().replace(/^#/, "");
    if (m.attrs.id && url && styles.has(url)) styles.set(m.attrs.id, styles.get(url)!);
  }
  const features: SrcFeature[] = [];
  const unsupported: Record<string, number> = {};
  const walk = (e: El, layer: string) => {
    for (const c of e.children) {
      if (c.name === "Folder" || c.name === "Document") { walk(c, kid(c, "name")?.text.trim() || layer); continue; }
      if (c.name !== "Placemark") { if (["GroundOverlay", "ScreenOverlay", "PhotoOverlay", "NetworkLink", "Model"].includes(c.name)) unsupported[c.name] = (unsupported[c.name] ?? 0) + 1; continue; }
      const name = kid(c, "name")?.text.trim();
      const desc = kid(c, "description")?.text.trim();
      const inline = kid(c, "Style");
      const color = (inline && (kmlColor(kid(kid(inline, "LineStyle") ?? inline, "color")?.text) ?? kmlColor(kid(kid(inline, "PolyStyle") ?? inline, "color")?.text)))
        ?? styles.get(kid(c, "styleUrl")?.text.trim().replace(/^#/, "") ?? "");
      const props: Record<string, string> = {};
      if (name) props.name = name;
      if (desc) props.description = desc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
      for (const d of deep(c, "Data")) { const v = kid(d, "value")?.text.trim(); if (d.attrs.name && v !== undefined) props[d.attrs.name] = v; }
      for (const d of deep(c, "SimpleData")) if (d.attrs.name) props[d.attrs.name] = d.text.trim();
      const add = (g: SrcFeature["geometry"], entity: string) => features.push({ layer, geometry: g, entity, color, props, ...(g.type === "Point" && name ? { text: name } : {}) });
      const geom = (g: El) => {
        if (g.name === "Point") { const p = coords(kid(g, "coordinates")?.text ?? "")[0]; if (p) add({ type: "Point", coordinates: p }, "Point"); }
        else if (g.name === "LineString" || g.name === "LinearRing") { const l = coords(kid(g, "coordinates")?.text ?? ""); if (l.length > 1) add({ type: "LineString", coordinates: l }, g.name); }
        else if (g.name === "Polygon") {
          const ring = (b?: El) => { const r = coords([...deep(b ?? g, "coordinates")][0]?.text ?? ""); if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop(); return r; };
          const outer = ring(kid(g, "outerBoundaryIs"));
          const holes = kids(g, "innerBoundaryIs").map(ring).filter((r) => r.length >= 3);
          if (outer.length >= 3) add({ type: "Polygon", coordinates: [outer, ...holes] }, "Polygon");
        } else if (g.name === "MultiGeometry") g.children.forEach(geom);
        else if (g.name === "Track" || g.name === "MultiTrack") unsupported[g.name] = (unsupported[g.name] ?? 0) + 1;
      };
      c.children.forEach(geom);
    }
  };
  walk(kml, layerName);
  const warnings = features.length ? [] : ["No placemarks with geometry were found."];
  const layers = [...new Set(features.map((f) => f.layer))].map((n) => ({ name: n }));
  return { format: "kml", features, layers, crs: { kind: "wgs84" }, unsupported, warnings };
}

/** KMZ: a zip with doc.kml (or another .kml) inside. */
export function parseKmz(bytes: Uint8Array, layerName: string): ParsedFile {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw new ImportError("This KMZ file could not be opened (not a zip archive)."); }
  const name = Object.keys(files).find((n) => /(^|\/)doc\.kml$/i.test(n)) ?? Object.keys(files).find((n) => /\.kml$/i.test(n));
  if (!name) throw new ImportError("There is no KML document inside this KMZ.");
  return { ...parseKml(strFromU8(files[name]), layerName), format: "kmz" };
}
