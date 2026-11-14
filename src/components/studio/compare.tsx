"use client";

import { ArrowLeftRight, ChevronLeft, ChevronRight, Columns2, Crosshair, Info, Loader2, RotateCcw, Sparkles, SplitSquareHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { esriMetadataAt, probeTiles, searchOam, type EsriPointMetadata } from "@/lib/client/imagery";
import { cn } from "@/lib/cn";
import {
  builtinProviders, defaultHlsDate, formatResolution, oamProvider, QUALITY_LABEL, qualityOf, recommend,
  type ImageryProvider, type OamItem, type ProbeResult, type ProviderId, type QualityLevel, type Recommendation,
} from "@/lib/imagery/providers";
import type { LngLat } from "@/lib/geo/types";
import type { ImageryStatus } from "./map-view";

const ARCGIS_KEY = process.env.NEXT_PUBLIC_ARCGIS_API_KEY ?? "";
const LOCAL_KEY = "topoluma:imagery";

export interface MapViewState { center: LngLat; zoom: number; bounds: [number, number, number, number] }
export interface ProviderMeta { resolutionM: number | null; date: string | null; source?: string | null; accuracyM?: number | null; loading?: boolean }

/**
 * Imagery providers, the user's preferred one, and the comparison state. Only the two compared
 * providers ever load tiles; metadata lookups are debounced and cancelled when the view moves on.
 */
export function useImagery(signedIn: boolean) {
  const [hlsDate, setHlsDate] = useState(defaultHlsDate);
  const [oam, setOam] = useState<OamItem[]>([]);
  const builtin = useMemo(() => builtinProviders({ arcgisKey: ARCGIS_KEY, hlsDate }), [hlsDate]);
  const providers = useMemo(() => [...builtin, ...oam.map(oamProvider)], [builtin, oam]);
  const byId = useCallback((id: ProviderId) => providers.find((p) => p.id === id), [providers]);
  const fallback: ProviderId = ARCGIS_KEY ? "esri" : "s2-2016";

  // preferred provider for the Satellite basemap: the account's when signed in, else this browser's
  const [preferred, setPreferredState] = useState<ProviderId>(fallback);
  useEffect(() => {
    let cancelled = false;
    const apply = (id: string | null | undefined) => {
      if (!cancelled && id && builtin.some((p) => p.id === id)) setPreferredState(id as ProviderId);
    };
    try { apply(localStorage.getItem(LOCAL_KEY)); } catch { /* storage unavailable */ }
    if (signedIn) {
      fetch("/api/account/preferences", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j: { imagery?: string | null } | null) => apply(j?.imagery)).catch(() => {});
    }
    return () => { cancelled = true; };
    // the preference is read once per sign-in state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);
  const setPreferred = useCallback(async (id: ProviderId) => {
    setPreferredState(id);
    try { localStorage.setItem(LOCAL_KEY, id); } catch { /* storage unavailable */ }
    if (signedIn) {
      const r = await fetch("/api/account/preferences", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ imagery: id }) });
      if (!r.ok) throw new Error("Could not save the preference.");
    }
  }, [signedIn]);
  const preferredProvider = byId(preferred) ?? byId(fallback)!;

  // comparison
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"swipe" | "side">("swipe");
  const [aId, setA] = useState<ProviderId>(fallback);
  const [bId, setB] = useState<ProviderId>(fallback === "esri" ? "s2-2016" : "hls");
  const [split, setSplit] = useState(0.5);
  const [status, setStatus] = useState<{ a: ImageryStatus; b: ImageryStatus } | null>(null);
  const a = byId(aId) ?? byId(fallback)!;
  const b = byId(bId) ?? byId(fallback === "esri" ? "s2-2016" : "hls")!;

  // the view, and metadata for it while the comparison is open
  const [view, setView] = useState<MapViewState | null>(null);
  const [esriMeta, setEsriMeta] = useState<(EsriPointMetadata & { loading?: boolean }) | null>(null);
  useEffect(() => {
    if (!open || !view) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      if (ARCGIS_KEY && (aId === "esri" || bId === "esri")) {
        setEsriMeta((m) => ({ ...(m ?? { date: null, resolutionM: null, accuracyM: null, source: null }), loading: true }));
        void esriMetadataAt(view.center[0], view.center[1], view.zoom, ARCGIS_KEY, ac.signal).then((m) => { if (!ac.signal.aborted) setEsriMeta(m ? { ...m, loading: false } : { date: null, resolutionM: null, accuracyM: null, source: null, loading: false }); });
      }
      // OpenAerialMap surveys around the view; ones already found stay available
      if (view.zoom >= 11) {
        void searchOam(view.bounds, ac.signal).then((items) => {
          if (ac.signal.aborted || !items.length) return;
          setOam((old) => { const m = new Map(old.map((x) => [x.id, x])); for (const it of items) m.set(it.id, it); return [...m.values()].slice(-24); });
        });
      }
    }, 500);
    return () => { clearTimeout(t); ac.abort(); };
  }, [open, view, aId, bId]);

  // how much of the view each compared provider actually covers (a few tiles at the view's zoom)
  const [coverage, setCoverage] = useState<Record<string, number | undefined>>({});
  useEffect(() => {
    if (!open || !view) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      for (const p of [a, b]) {
        void probeTiles(p, view.center, view.zoom, ac.signal).then((r) => {
          if (!ac.signal.aborted) setCoverage((c) => ({ ...c, [`${p.id}|${p.tiles[0]}`]: r.inBounds ? r.coverage ?? undefined : 0 }));
        }).catch(() => {});
      }
    }, 900);
    return () => { clearTimeout(t); ac.abort(); };
  }, [open, view, a, b, mode]);
  const coverageOf = useCallback((p: ImageryProvider) => coverage[`${p.id}|${p.tiles[0]}`], [coverage]);

  const metaFor = useCallback((p: ImageryProvider): ProviderMeta => {
    if (p.id === "esri") return { resolutionM: esriMeta?.resolutionM ?? null, date: esriMeta?.date ?? null, source: esriMeta?.source, accuracyM: esriMeta?.accuracyM, loading: esriMeta?.loading };
    return { resolutionM: p.resolutionM, date: p.date ?? null };
  }, [esriMeta]);

  return {
    providers, byId, builtin, preferred, preferredProvider, setPreferred, hlsDate, setHlsDate,
    open, setOpen, mode, setMode, a, b, setA, setB, split, setSplit, status, setStatus, view, setView, metaFor, coverageOf,
  };
}
export type Imagery = ReturnType<typeof useImagery>;

const QUALITY_CLASS: Record<QualityLevel, string> = {
  high: "bg-success-soft text-success",
  medium: "bg-warning-soft text-warning",
  low: "bg-danger-soft text-danger",
  unknown: "bg-surface-2 text-muted",
};

export function QualityBadge({ q }: { q: QualityLevel }) {
  return <span className={cn("inline-flex h-[18px] items-center rounded px-1.5 text-[10px] font-semibold uppercase tracking-wide", QUALITY_CLASS[q])} title="Approximate rating from resolution and tile coverage, not an accuracy guarantee">{QUALITY_LABEL[q]}</span>;
}

function ProviderSelect({ label, value, onChange, providers, id }: { label: string; value: ProviderId; onChange: (id: ProviderId) => void; providers: ImageryProvider[]; id: string }) {
  const builtin = providers.filter((p) => !p.id.startsWith("oam:"));
  const oam = providers.filter((p) => p.id.startsWith("oam:"));
  return (
    <label className="flex min-w-0 items-center gap-1.5">
      <span className="eyebrow !text-[10px]">{label}</span>
      <select id={id} aria-label={`${label} imagery`} value={value} onChange={(e) => onChange(e.target.value as ProviderId)} className="h-7 min-w-0 max-w-[11rem] truncate rounded-md border border-border-strong/80 bg-surface px-1.5 text-xs text-fg focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/20">
        {builtin.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        {oam.length > 0 && <optgroup label="OpenAerialMap (this area)">{oam.map((p) => <option key={p.id} value={p.id}>{p.name.replace(/^OpenAerialMap: /, "")} · {p.resolutionText}</option>)}</optgroup>}
      </select>
    </label>
  );
}

/** The comparison toolbar: mode, the two providers, divider position, reset, best imagery, close. */
export function CompareBar({ im, onClose, onFindBest }: { im: Imagery; onClose: () => void; onFindBest: () => void }) {
  const usesHls = im.a.id === "hls" || im.b.id === "hls";
  return (
    <div role="toolbar" aria-label="Imagery comparison" data-testid="compare-bar" className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-border bg-surface/95 px-2 py-1.5 shadow-float backdrop-blur md:flex-nowrap">
      <div role="radiogroup" aria-label="Comparison mode" className="flex rounded-md bg-surface-2 p-0.5 ring-1 ring-inset ring-border">
        {([["swipe", "Swipe", SplitSquareHorizontal], ["side", "Side by side", Columns2]] as const).map(([v, label, Icon]) => (
          <button key={v} type="button" role="radio" aria-checked={im.mode === v} onClick={() => im.setMode(v)} className={cn("flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium", im.mode === v ? "bg-surface text-fg shadow-sm ring-1 ring-border" : "text-muted hover:text-fg")}>
            <Icon className="size-3.5" />{label}
          </button>
        ))}
      </div>
      <ProviderSelect id="cmp-a" label="Left" value={im.a.id} onChange={im.setA} providers={im.providers} />
      <button type="button" onClick={() => { const a = im.a.id; im.setA(im.b.id); im.setB(a); }} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Swap left and right imagery" title="Swap"><ArrowLeftRight className="size-3.5" /></button>
      <ProviderSelect id="cmp-b" label="Right" value={im.b.id} onChange={im.setB} providers={im.providers} />
      {usesHls && (
        <label className="flex items-center gap-1 text-[11px] text-muted">
          <span className="sr-only">Date of the NASA HLS image</span>
          <input type="date" value={im.hlsDate} max={new Date().toISOString().slice(0, 10)} min="2015-11-28" onChange={(e) => e.target.value && im.setHlsDate(e.target.value)} aria-label="Date of the NASA HLS image" className="h-7 rounded-md border border-border-strong/80 bg-surface px-1.5 text-xs text-fg" />
        </label>
      )}
      {im.mode === "swipe" && (
        <span className="flex items-center gap-1">
          <span className="w-9 text-right font-mono text-[11px] tabular-nums text-muted" aria-live="polite" data-testid="compare-pct">{Math.round(im.split * 100)}%</span>
          <button type="button" onClick={() => im.setSplit(0.5)} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Reset the divider to the centre" title="Reset to centre"><RotateCcw className="size-3.5" /></button>
        </span>
      )}
      <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
      <Button size="xs" variant="ghost" icon={<Sparkles className="size-3.5" />} onClick={onFindBest}>Find best imagery</Button>
      <button type="button" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close comparison" title="Close comparison"><X className="size-4" /></button>
    </div>
  );
}

/**
 * The swipe divider. Only the handle and a narrow strip along the line take the pointer, so
 * panning the map never moves it; pointer capture keeps a drag going outside the strip. Arrow keys
 * move it by 1 % (Shift: 10 %), Home/End to the edges.
 */
export function SwipeDivider({ split, onChange, labelA, labelB }: { split: number; onChange: (v: number) => void; labelA: string; labelB: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const toSplit = (clientX: number) => {
    const box = ref.current?.parentElement?.getBoundingClientRect();
    if (!box || box.width <= 0) return split;
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  };
  const down = (e: ReactPointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => { if (dragging.current) onChange(toSplit(e.clientX)); };
  const up = (e: ReactPointerEvent) => {
    dragging.current = false;
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* already released */ }
  };
  const key = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const next = e.key === "ArrowLeft" || e.key === "ArrowDown" ? split - step : e.key === "ArrowRight" || e.key === "ArrowUp" ? split + step : e.key === "Home" ? 0 : e.key === "End" ? 1 : null;
    if (next == null) return;
    e.preventDefault();
    onChange(Math.min(1, Math.max(0, Math.round(next * 100) / 100)));
  };
  const pct = Math.round(split * 100);
  return (
    <div ref={ref} className="pointer-events-none absolute inset-y-0 z-20" style={{ left: `${split * 100}%` }} data-testid="compare-divider">
      {/* the line, with a 14 px grab strip */}
      <div className="pointer-events-auto absolute inset-y-0 -left-[7px] w-[14px] cursor-ew-resize touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true">
        <div className="absolute inset-y-0 left-[6px] w-[2px] bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.25),0_0_8px_rgba(0,0,0,0.35)]" />
      </div>
      <div
        role="slider" tabIndex={0} aria-label="Comparison divider" aria-orientation="horizontal"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}% ${labelA} on the left, ${100 - pct}% ${labelB} on the right`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        className="pointer-events-auto absolute top-1/2 -ml-[18px] flex size-9 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full border border-black/10 bg-white text-[#1a1c1e] shadow-[0_2px_10px_rgba(0,0,0,0.35)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        data-testid="compare-handle"
      >
        <ChevronLeft className="-mr-1 size-3.5" /><ChevronRight className="-ml-1 size-3.5" />
      </div>
    </div>
  );
}

/** Label of one compared provider: name, resolution, date, quality, loading and failed tiles. */
export function ProviderChip({ side, provider, meta, status, coverage, className }: { side: "Left" | "Right"; provider: ImageryProvider; meta: ProviderMeta; status?: ImageryStatus; coverage?: number; className?: string }) {
  const [info, setInfo] = useState(false);
  const q = qualityOf(meta.resolutionM, coverage);
  return (
    <div className={cn("pointer-events-auto max-w-[min(20rem,calc(50vw-2rem))] rounded-lg border border-border bg-surface/95 px-2.5 py-1.5 text-xs shadow-soft backdrop-blur", className)} data-testid={`compare-chip-${side.toLowerCase()}`}>
      <div className="flex items-center gap-1.5">
        <span className="eyebrow !text-[9px]">{side}</span>
        <span className="truncate font-semibold text-fg" title={provider.name}>{provider.name}</span>
        {status?.loading && <Loader2 className="size-3 shrink-0 animate-spin text-accent" aria-label="Loading tiles" />}
        <button type="button" onClick={() => setInfo((v) => !v)} aria-expanded={info} aria-label={`About ${provider.name}`} className="ml-auto shrink-0 rounded p-0.5 text-subtle hover:text-fg"><Info className="size-3.5" /></button>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
        <span className="font-mono">{meta.loading ? "…" : meta.resolutionM != null ? formatResolution(meta.resolutionM) : provider.resolutionText}</span>
        <span>{meta.loading ? "" : meta.date ? meta.date.slice(0, 10) : provider.dateText}</span>
        <QualityBadge q={q} />
        {coverage === 0 ? <span className="text-warning" data-testid="no-imagery">No imagery in this view</span>
          : coverage != null && coverage < 0.95 ? <span className="text-warning">Imagery on {Math.round(coverage * 100)}% of the view</span> : null}
        {status && status.failed > 0 && <span className="text-warning">{status.failed} tile{status.failed === 1 ? "" : "s"} failed</span>}
      </div>
      {info && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-border pt-2 text-[11px]">
          <dt className="text-subtle">Resolution</dt><dd>{meta.resolutionM != null ? `${formatResolution(meta.resolutionM)}${provider.id === "esri" ? " here (Esri metadata)" : ""}` : provider.resolutionText}</dd>
          <dt className="text-subtle">Date</dt><dd>{meta.date ?? provider.dateText}</dd>
          {meta.source && <><dt className="text-subtle">Source</dt><dd>{meta.source}{meta.accuracyM ? ` · accuracy ±${meta.accuracyM} m` : ""}</dd></>}
          <dt className="text-subtle">Coverage</dt><dd>{provider.coverage}</dd>
          <dt className="text-subtle">Licence</dt><dd>{provider.license}</dd>
          <dt className="text-subtle">Credit</dt><dd className="[&_a]:underline" dangerouslySetInnerHTML={{ __html: provider.attribution }} />
          {provider.note && <><dt className="text-subtle">Note</dt><dd>{provider.note}</dd></>}
          <dd className="col-span-2 mt-1 text-subtle">Quality is an approximate rating from resolution (and tile coverage when checked), not a professional accuracy guarantee.</dd>
        </dl>
      )}
    </div>
  );
}

/** "Find best available imagery": checks tiles and metadata of every provider for the view. */
export function BestImageryDialog({ im, open, onClose }: { im: Imagery; open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const [state, setState] = useState<{ running: boolean; rec: Recommendation | null; error?: string }>({ running: false, rec: null });
  const acRef = useRef<AbortController | null>(null);
  const run = useCallback(async () => {
    const v = im.view;
    if (!v) { setState({ running: false, rec: null, error: "Move the map to the place you want to check." }); return; }
    acRef.current?.abort();
    const ac = new AbortController();
    acRef.current = ac;
    setState({ running: true, rec: null });
    try {
      const oamItems = v.zoom >= 11 ? await searchOam(v.bounds, ac.signal) : [];
      const list: ImageryProvider[] = [...im.builtin, ...oamItems.slice(0, 4).map(oamProvider)];
      const esri = list.some((p) => p.id === "esri") ? await esriMetadataAt(v.center[0], v.center[1], v.zoom, ARCGIS_KEY, ac.signal) : null;
      const results: ProbeResult[] = await Promise.all(list.map(async (p) => {
        const probe = await probeTiles(p, v.center, v.zoom, ac.signal);
        const meta = p.id === "esri" ? { resolutionM: esri?.resolutionM ?? null, date: esri?.date ?? null } : { resolutionM: p.resolutionM, date: p.date ?? null };
        return { id: p.id, name: p.name, ...probe, ...meta, cloud: null, dateText: p.dateText };
      }));
      if (ac.signal.aborted) return;
      setState({ running: false, rec: recommend(results) });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setState({ running: false, rec: null, error: e instanceof Error ? e.message : "The check failed." });
    }
  }, [im.view, im.builtin]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => void run(), 0);
    return () => { clearTimeout(t); acRef.current?.abort(); };
  }, [open, run]);

  const show = (id: ProviderId, side: "a" | "b") => { (side === "a" ? im.setA : im.setB)(id); onClose(); };
  const applyPreference = async (id: ProviderId, name: string) => {
    try { await im.setPreferred(id); toast({ kind: "success", title: "Satellite view updated", body: `${name} is now your Satellite imagery.` }); }
    catch (e) { toast({ kind: "error", title: "Could not save", body: e instanceof Error ? e.message : undefined }); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Best available imagery here" className="!w-[min(640px,calc(100vw-2rem))]"
      description="Each source's tiles around the centre of the map are loaded and checked, then compared by coverage, resolution and date. Nothing changes until you choose.">
      {state.running ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Loader2 className="size-4 animate-spin text-accent" /> Checking imagery for this view…</p>
      ) : state.error ? (
        <p className="py-4 text-sm text-danger" role="alert">{state.error}</p>
      ) : state.rec ? (
        <div className="space-y-2" data-testid="best-imagery">
          {state.rec.best == null && <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">No source has usable imagery for this view. Try zooming out.</p>}
          <ol className="divide-y divide-border rounded-xl border border-border">
            {state.rec.ranked.map((r) => {
              const builtin = im.builtin.some((p) => p.id === r.id);
              return (
                <li key={r.id} className={cn("px-3 py-2.5", r.id === state.rec!.best && "bg-accent-soft/40")} data-testid="best-row">
                  <div className="flex flex-wrap items-center gap-2">
                    {r.id === state.rec!.best && <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-fg">Recommended</span>}
                    <span className="text-sm font-medium">{r.name}</span>
                    <QualityBadge q={r.quality} />
                    <span className="ml-auto flex gap-1">
                      <Button size="xs" variant="outline" onClick={() => show(r.id, "a")}>Show left</Button>
                      <Button size="xs" variant="outline" onClick={() => show(r.id, "b")}>Show right</Button>
                      {builtin && <Button size="xs" variant="ghost" onClick={() => void applyPreference(r.id, r.name)} disabled={im.preferred === r.id}>{im.preferred === r.id ? "Your Satellite view" : "Use for Satellite view"}</Button>}
                    </span>
                  </div>
                  <ul className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted">{r.reasons.map((t) => <li key={t}>{t}</li>)}</ul>
                </li>
              );
            })}
          </ol>
          <p className="text-[11px] text-subtle">Ratings are approximate, from resolution and the tiles checked here; they are not an accuracy guarantee. Cloud cover is shown only where a source publishes it.</p>
        </div>
      ) : null}
      <div className="mt-3 flex justify-end"><Button size="sm" variant="outline" icon={<Crosshair className="size-3.5" />} onClick={() => void run()} disabled={state.running}>Check again</Button></div>
    </Dialog>
  );
}
