"use client";

import { Map as MlMap, NavigationControl, ScaleControl, getVersion, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "@/components/site/logo";
import { basemapStyle } from "@/lib/client/map-style";
import { demTileUrl, registerDemProtocol } from "@/lib/client/dem-protocol";
import { cn } from "@/lib/cn";
import { USE_COLOR, USE_LABEL } from "@/lib/massing/model";
import type { ShareSnapshot } from "@/lib/massing/share";
import { COMPARE_ROWS, fmtValue } from "@/lib/massing/summary";
import { USES } from "@/lib/plan/model";

/**
 * The read-only view behind a share link: the chosen scenarios as 3D volumes on the terrain, with
 * the figures and rule results the owner chose to show. It only ever sees the snapshot.
 */
export function SharedViewer({ snapshot: s }: { snapshot: ShareSnapshot }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);
  const sc = s.scenarios[Math.min(active, s.scenarios.length - 1)];

  const volumes = useMemo((): GeoJSON.FeatureCollection => ({
    type: "FeatureCollection" as const,
    features: sc.volumes.map((v) => ({ type: "Feature" as const, properties: { base: v.base, top: v.top, color: USE_COLOR[v.use], name: v.name }, geometry: { type: "Polygon" as const, coordinates: [[...v.ring, v.ring[0]]] } })),
  }), [sc]);
  const latest = useRef(volumes);
  useEffect(() => { latest.current = volumes; });

  useEffect(() => {
    if (!box.current) return;
    setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${getVersion()}`);
    registerDemProtocol();
    let map: MlMap;
    try {
      map = new MlMap({ container: box.current, style: basemapStyle("map", false), center: s.center, zoom: 16.5, pitch: 60, bearing: -25, maxPitch: 75, attributionControl: { compact: true } });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- WebGL can only be tried once the container exists
    } catch { setFailed(true); return; }
    mapRef.current = map;
    map.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new ScaleControl({ unit: "metric", maxWidth: 120 }), "bottom-left");
    map.on("style.load", () => {
      map.addSource("dem", { type: "raster-dem", tiles: [demTileUrl()], tileSize: 256, maxzoom: 15, encoding: "terrarium", attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>' });
      map.setTerrain({ source: "dem", exaggeration: 1 });
      const empty = { type: "FeatureCollection" as const, features: [] };
      map.addSource("parcel", { type: "geojson", data: s.parcel ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...s.parcel, s.parcel[0]]] } } : empty });
      map.addSource("zones", { type: "geojson", data: { type: "FeatureCollection", features: s.zones.map((z) => ({ type: "Feature", properties: { kind: z.kind }, geometry: { type: "Polygon", coordinates: [[...z.ring, z.ring[0]]] } })) } });
      map.addSource("vols", { type: "geojson", data: latest.current });
      map.addLayer({ id: "parcel", type: "line", source: "parcel", paint: { "line-color": "#e5532a", "line-width": 2.5 } });
      map.addLayer({ id: "zones", type: "fill", source: "zones", paint: { "fill-color": ["match", ["get", "kind"], "height", "#d97706", "protected", "#7c3aed", "#e5484d"] as never, "fill-opacity": 0.18 } });
      map.addLayer({ id: "vols", type: "fill-extrusion", source: "vols", paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-base": ["get", "base"], "fill-extrusion-height": ["get", "top"], "fill-extrusion-opacity": 0.95, "fill-extrusion-vertical-gradient": true } });
    });
    return () => { map.remove(); mapRef.current = null; };
  }, [s]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    (map.getSource("vols") as GeoJSONSource | undefined)?.setData(volumes);
  }, [volumes]);

  const uses = USES.filter((u) => sc.volumes.some((v) => v.use === u));
  return (
    <div className="flex h-dvh flex-col bg-bg md:flex-row">
      <aside className="order-2 flex max-h-[48dvh] w-full shrink-0 flex-col overflow-y-auto border-t border-border bg-surface md:order-1 md:max-h-none md:w-[360px] md:border-r md:border-t-0">
        <div className="border-b border-border px-4 py-3"><Logo href="/" /></div>
        <div className="px-4 py-4">
          <p className="eyebrow">Shared massing study · read only</p>
          <h1 className="mt-1 text-lg font-semibold tracking-tight" data-testid="share-title">{s.title}</h1>
          {s.place && <p className="text-xs text-muted">{s.place}</p>}
          <p className="mt-1 text-[11px] text-muted">Shared {new Date(s.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
        </div>
        {s.scenarios.length > 1 && (
          <div role="tablist" aria-label="Scenarios" className="flex flex-wrap gap-1 px-4 pb-3">
            {s.scenarios.map((x, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", i === active ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg")}>{x.name}</button>
            ))}
          </div>
        )}
        <div className="px-4 pb-3">
          {s.scenarios.length === 1 && <p className="text-sm font-medium">{sc.name}</p>}
          {sc.note && <p className="mt-1 text-xs text-muted">{sc.note}</p>}
          <p className="mt-2 text-xs text-muted">{sc.volumes.length} volume{sc.volumes.length === 1 ? "" : "s"}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {uses.map((u) => <li key={u} className="flex items-center gap-1.5 text-xs"><span className="size-2.5 rounded-sm" style={{ background: USE_COLOR[u] }} />{USE_LABEL[u]}</li>)}
          </ul>
        </div>
        {sc.metrics && (
          <dl className="mx-4 mb-4 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-lg border border-border bg-surface-2/50 p-3 text-xs" data-testid="share-metrics">
            {COMPARE_ROWS.filter((r) => sc.metrics![r.id] !== undefined).map((r) => (
              <div key={r.id} className="contents"><dt className="text-muted">{r.label}</dt><dd className="text-right font-mono tabular-nums">{fmtValue(sc.metrics![r.id] ?? null, r.format)}</dd></div>
            ))}
          </dl>
        )}
        {sc.rules && sc.rules.length > 0 && (
          <ul className="mx-4 mb-4 space-y-1 text-xs" data-testid="share-rules">
            {sc.rules.map((r, i) => (
              <li key={i} className="flex items-start justify-between gap-2">
                <span className="flex items-center gap-1.5"><span className={cn("size-2 rounded-full", r.status === "ok" ? "bg-accent" : r.status === "fail" ? "bg-danger" : r.status === "warn" ? "bg-warning" : "bg-border-strong")} />{r.label}</span>
                <span className="text-right font-mono text-[11px] text-muted">{r.value}{r.limit ? ` / ${r.limit}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-auto px-4 pb-4 text-[11px] leading-relaxed text-muted">Early-stage massing with estimated figures. Planning values were entered by the author and are not official zoning information.</p>
      </aside>
      <div className="relative order-1 min-h-0 flex-1 md:order-2">
        {failed ? <div className="grid size-full place-items-center p-6 text-sm text-muted">The 3D view needs WebGL, which this browser does not offer.</div> : <div ref={box} className="absolute inset-0" role="application" aria-label="3D view of the shared massing" />}
      </div>
    </div>
  );
}
