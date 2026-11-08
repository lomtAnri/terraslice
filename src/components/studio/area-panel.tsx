"use client";

import { Crosshair, LocateFixed, MapPin, Search, SquareDashedMousePointer, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/client/api";
import { formatArea, formatCoord } from "@/lib/format";
import type { Area, LngLat } from "@/lib/geo/types";
import { MAX_AREA_KM2, MAX_SIDE_M, MIN_SIDE_M } from "@/lib/settings";
import { clampArea, type MapMode } from "./map-view";
import { PanelSection, smallInput } from "./ui";

export interface Place { label: string; name: string; center: LngLat; bbox?: [number, number, number, number]; kind: string }

const PRESETS = [250, 500, 1000, 2000, 5000];

export function AreaPanel({ area, setArea, mode, setMode, onPlace, onUseView, onLocate }: {
  area: Area | null;
  setArea: (a: Area) => void;
  mode: MapMode;
  setMode: (m: MapMode) => void;
  onPlace: (p: Place) => void;
  onUseView: () => void;
  onLocate: () => void;
}) {
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<{ key: string; places: Place[]; error: string } | null>(null);
  const [active, setActive] = useState(-1);
  const [closed, setClosed] = useState(false);

  const text = q.trim();
  const coordResult = useMemo<Place[] | null>(() => {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
    if (!m) return null;
    const lat = +m[1], lng = +m[2];
    return Math.abs(lat) <= 84 && Math.abs(lng) <= 180 ? [{ label: `${lat}, ${lng}`, name: "Coordinates", center: [lng, lat], kind: "coordinates" }] : null;
  }, [text]);
  const shouldSearch = text.length >= 2 && !coordResult;

  useEffect(() => {
    if (!shouldSearch) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api<{ places: Place[] }>(`/api/geocode?q=${encodeURIComponent(text)}`).then(
        (r) => { if (!cancelled) setRemote({ key: text, places: r.places, error: "" }); },
        (e) => { if (!cancelled) setRemote({ key: text, places: [], error: e instanceof Error ? e.message : "Search failed." }); },
      );
    }, 320);
    return () => { cancelled = true; clearTimeout(t); };
  }, [text, shouldSearch]);

  const searching = shouldSearch && remote?.key !== text;
  const results: Place[] | null = closed || text.length < 2 ? null : coordResult ?? (remote?.key === text ? remote.places : null);
  const searchErr = remote?.key === text ? remote.error : "";

  const choose = (p: Place) => { onPlace(p); setQ(""); };

  const [draft, setDraft] = useState<{ w: string; h: string; lat: string; lng: string }>({ w: "", h: "", lat: "", lng: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const areaKey = area ? `${area.width}|${area.height}|${area.center.join(",")}` : "";
  const [shownKey, setShownKey] = useState("");
  if (areaKey !== shownKey) {
    setShownKey(areaKey);
    setDraft(area ? { w: String(Math.round(area.width)), h: String(Math.round(area.height)), lat: area.center[1].toFixed(6), lng: area.center[0].toFixed(6) } : { w: "", h: "", lat: "", lng: "" });
    setErrs({});
  }

  const commit = () => {
    if (!area) return;
    const w = Number(draft.w), h = Number(draft.h), lat = Number(draft.lat), lng = Number(draft.lng);
    const e: Record<string, string> = {};
    if (!Number.isFinite(w) || w < MIN_SIDE_M || w > MAX_SIDE_M) e.w = `${MIN_SIDE_M}–${MAX_SIDE_M} m`;
    if (!Number.isFinite(h) || h < MIN_SIDE_M || h > MAX_SIDE_M) e.h = `${MIN_SIDE_M}–${MAX_SIDE_M} m`;
    if (!Number.isFinite(lat) || Math.abs(lat) > 84) e.lat = "−84 to 84";
    if (!Number.isFinite(lng) || Math.abs(lng) > 180) e.lng = "−180 to 180";
    if (!e.w && !e.h && (w * h) / 1e6 > MAX_AREA_KM2) e.w = e.h = `max ${MAX_AREA_KM2} km²`;
    setErrs(e);
    if (Object.keys(e).length) return;
    if (w !== Math.round(area.width) || h !== Math.round(area.height) || lat !== +area.center[1].toFixed(6) || lng !== +area.center[0].toFixed(6)) setArea({ center: [lng, lat], width: w, height: h });
  };

  const km2 = area ? (area.width * area.height) / 1e6 : 0;

  return (
    <div>
      <PanelSection title="Find a place" description="Search an address, town or landmark, or paste coordinates as “lat, lon”.">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setClosed(false); setActive(-1); }}
            onKeyDown={(e) => {
              if (!results?.length) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); choose(results[Math.max(0, active)]); }
              else if (e.key === "Escape") setClosed(true);
            }}
            placeholder="e.g. Kiketi, Georgia"
            aria-label="Search for a place"
            role="combobox"
            aria-expanded={!!results?.length}
            aria-controls="place-results"
            aria-autocomplete="list"
            className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-9 text-sm placeholder:text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
            {searching ? <Spinner className="size-4 text-subtle" /> : q ? <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="rounded p-0.5 text-subtle hover:text-fg"><X className="size-4" /></button> : null}
          </span>
          {results && (
            <ul id="place-results" role="listbox" className="absolute inset-x-0 top-11 z-30 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-float">
              {results.length === 0 ? (
                <li className="px-3 py-2.5 text-sm text-muted">{searchErr || "No places found."}</li>
              ) : results.map((p, i) => (
                <li key={`${p.label}-${i}`} role="option" aria-selected={i === active}>
                  <button type="button" onMouseEnter={() => setActive(i)} onClick={() => choose(p)} className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left ${i === active ? "bg-surface-2" : ""}`}>
                    <MapPin className="mt-0.5 size-4 shrink-0 text-accent" />
                    <span className="min-w-0"><span className="block truncate text-sm">{p.name}</span><span className="block truncate text-xs text-muted">{p.label}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-2 flex gap-2">
          <Button variant="ghost" size="xs" icon={<LocateFixed className="size-3.5" />} onClick={onLocate}>Use my location</Button>
        </div>
      </PanelSection>

      <PanelSection title="Area" description={`Up to ${MAX_AREA_KM2} km². Drag the orange corner handles on the map to resize or the centre handle to move.`}>
        <div className="grid grid-cols-2 gap-2">
          <Button variant={mode === "draw-area" ? "primary" : "outline"} size="sm" icon={<SquareDashedMousePointer className="size-4" />} onClick={() => setMode(mode === "draw-area" ? "idle" : "draw-area")} aria-pressed={mode === "draw-area"}>
            {mode === "draw-area" ? "Drawing…" : "Draw on map"}
          </Button>
          <Button variant="outline" size="sm" icon={<Crosshair className="size-4" />} onClick={onUseView}>Use map view</Button>
        </div>
        {area ? (
          <>
            <div className="mt-4 rounded-xl border border-border bg-surface-2/60 p-3">
              <p className="text-sm font-medium">{formatArea(area.width, area.height)}</p>
              <p className="mt-0.5 font-mono text-xs text-muted">{formatCoord(area.center)}</p>
              {km2 > 25 ? <p className="mt-2 text-xs text-warning">Large area: map layers can take a few minutes in cities, and generated trees are spaced wider.</p>
                : km2 > 6 && <p className="mt-2 text-xs text-warning">Large areas in dense cities can take a while to download map layers.</p>}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2">
              {([["w", "Width (m)"], ["h", "Height (m)"], ["lat", "Centre lat"], ["lng", "Centre lon"]] as const).map(([k, label]) => (
                <label key={k} className="block">
                  <span className="text-xs text-muted">{label}</span>
                  <input
                    className={`${smallInput} mt-1 w-full`}
                    inputMode="decimal"
                    value={draft[k]}
                    aria-invalid={!!errs[k]}
                    onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                    onBlur={commit}
                    onKeyDown={(e) => e.key === "Enter" && commit()}
                  />
                  {errs[k] && <span className="mt-0.5 block text-[11px] text-danger">{errs[k]}</span>}
                </label>
              ))}
            </div>
            <div className="mt-4">
              <p className="mb-1.5 text-xs text-muted">Square around the centre</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((s) => (
                  <button key={s} type="button" onClick={() => setArea(clampArea({ center: area.center, width: s, height: s }))} className="rounded-md border border-border px-2 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-fg">
                    {s >= 1000 ? `${s / 1000} km` : `${s} m`}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border-strong p-4 text-sm text-muted">Search for a place or draw a rectangle on the map to choose the area you want to export.</p>
        )}
      </PanelSection>
    </div>
  );
}
