"use client";

import { Box, Building2, ChevronDown, Cloud, CloudOff, Columns2, Crosshair, LandPlot, Layers3, Loader2, Map as MapIcon, Mountain, PenTool, Play, RefreshCw, Ruler, Save, ScanLine, Download, Square, Sun, Target, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BrandLoader, Logo, LogoMark } from "@/components/site/logo";
import { EmptyState } from "@/components/ui/card";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { UserMenu } from "@/components/site/user-menu";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import type { PublicUser } from "@/lib/auth/types";
import { decodeCover, type CoverGrid } from "@/lib/geo/landcover";
import { api, ApiError } from "@/lib/client/api";
import { loadGeodata } from "@/lib/client/geodata";
import { saveExport, SaveError } from "@/lib/client/saved-exports";
import { extOf, formatBytes, type SavedExportKind } from "@/lib/saved-exports";
import { loadOsmTiles } from "@/lib/client/osm-tiles";
import { downloadBlob, Engine } from "@/lib/client/engine";
import { DEM_URLS, type Basemap } from "@/lib/client/map-style";
import { cn } from "@/lib/cn";
import type { DemInfo, Preview, SceneStats } from "@/lib/engine-protocol";
import type { SectionProfile } from "@/lib/geo/section";
import type { Area, LngLat, OsmFeature } from "@/lib/geo/types";
import type { ProjectDto } from "@/lib/project-types";
import { autoWalkMinutes, DEFAULT_SETTINGS, DIAGRAM_KINDS, defaultRadius, MAX_IMPORTS, maxRadius, normalizeSettings, projectNameSchema, suggestInterval, type ImportMeta, type Section, type Settings } from "@/lib/settings";
import { AreaPanel, type Place } from "./area-panel";
import { ExportPanel } from "./export-panel";
import { LayersPanel } from "./layers-panel";
import { clampArea, MapView, type MapImport, type MapMode, type MapParcel, type MapViewHandle, type Measurement, type ParcelChange } from "./map-view";
import { BestImageryDialog, CompareBar, ProviderChip, SwipeDivider, useImagery } from "./compare";
import { providerSatellite } from "@/lib/client/map-style";
import { ParcelPanel } from "./parcel-panel";
import { analyzeParcel, fmtLength, type ParcelAnalysis } from "@/lib/geo/parcel";
import { ImportPanel, type ImportedFile } from "./import-panel";
import { areaAround, bundleShapefiles, guessCrs, MAX_IMPORT_BYTES, parseFile, toLngLat, type ParsedFile, type Units } from "@/lib/import";
import { clearRecovery, downloadProjectFile, getRecovery, putDraftFiles, putRecovery, takeDraftFiles, uploadProjectFile, type DraftFiles } from "@/lib/client/project-files";
import { formatArea, formatLength } from "@/lib/geo/measure";
import { ProfileChart } from "./profile-chart";
import { SectionsPanel } from "./sections-panel";
import { SunPanel } from "./sun-panel";
import { AnalysisPanel } from "./analysis-panel";
import { BuildingBar, BuildingCard, buildingInfo } from "./buildings";
import { MAX_BUILDING_EDITS, type BuildingEdit, type BuildingMode } from "@/lib/geo/building-style";
import { shadowSuns, upcoming, VIEW_NAME, whenLabel } from "./analysis/options";
import { periodDates, SUN_PERIOD_NAMES } from "@/lib/geo/sunlight";
import type { Diagram, DiagramOptions, DPrim, LegendItem, SiteFigures } from "@/lib/geo/analysis";
import { Projector } from "@/lib/geo/projection";
import type { SunModel } from "@/lib/geo/sun-model";
import type { WindClimate } from "@/lib/geo/wind";
import { BRIDGE_WIDTH } from "@/lib/geo/bridges";
import type { XY } from "@/lib/geo/types";
import { bbox as elementBox, clearing, ringCenter, MAX_ELEMENT_POINTS, MAX_PLAN_ELEMENTS, MAX_PLAN_POINTS, newId, planPoints, PointIndex, roundPt, translate as moveElement, unionBox, type Box as PlanBox, type Plan, type PlanElement, type PlanLayer, type SnapKind } from "@/lib/plan/model";
import { planImages } from "./plan/images";
import type { PlanImportResult } from "./plan/plan-import";
import type { PlanTool, SaveState, Underlay, UnderlayGroup } from "./plan/plan-editor";
import type { PresentScene } from "./plan/render";
import { PlanPanel } from "./plan/plan-panel";
import { MassingPanel } from "./massing/massing-panel";
import type { MassingCtx, MassingSection, MassingView } from "./massing/controls";
import { massingParts, PresentationView, renderPresentation, type Scene3D } from "./massing/presentation";
import { summarize, COMPARE_ROWS, fmtValue, type SiteContext } from "@/lib/massing/summary";
import { volumesToGeoJson, zonesToGeoJson } from "@/lib/massing/geo";
import { multiArea } from "@/lib/massing/geometry";
import { ftfOf } from "@/lib/massing/feasibility";
import { activeScenario } from "@/lib/massing/model";
import { dateLabel, localParts, seasonDates, siteTimeZone, type IsoDate } from "@/lib/geo/sun";
import dynamic from "next/dynamic";

const PlanEditor = dynamic(() => import("./plan/plan-editor").then((m) => m.PlanEditor), { ssr: false, loading: () => <div className="absolute inset-0 grid place-items-center bg-white text-sm text-muted">Loading the plan editor…</div> });
const PlanImportDialog = dynamic(() => import("./plan/plan-import").then((m) => m.PlanImportDialog), { ssr: false });
const SunView = dynamic(() => import("./sun/sun-view").then((m) => m.SunView), { ssr: false, loading: () => <div className="absolute inset-0 grid place-items-center bg-surface text-sm text-muted">Loading the 3D sun study…</div> });

type Tab = "area" | "parcel" | "layers" | "sections" | "sun" | "analysis" | "plan" | "massing" | "export";
type Status = "idle" | "loading" | "ready" | "error";

// storage keys keep the original product id so drafts saved before the rename still load
const DRAFT_KEY = "terraslice:draft";
/** imported files in longitude/latitude, per parsed file: reprojection is skipped while nothing changed */
const PROJECTED = new WeakMap<ParsedFile, { key: string; out: ReturnType<typeof toLngLat> }>();
/** How long to wait for Overpass before showing simplified map tiles instead. */
const OSM_PATIENCE_MS = 20_000;
/** Wait before the background second attempt at detailed map data. */
const OSM_RETRY_MS = 15_000;
const noop = () => () => {};

interface Draft { name: string; area: Area | null; settings: Settings; sections: Section[]; placeName: string | null }

const keyOf = (d: { name: string; area: Area | null; settings: Settings; sections: Section[] }) => JSON.stringify([d.name, d.area, d.settings, d.sections]);

/** A copy of the record without one key. */
function without<T>(r: Record<string, T>, key: string): Record<string, T> {
  const out = { ...r };
  delete out[key];
  return out;
}

function nextSectionName(sections: Section[]): string {
  const used = new Set(sections.map((s) => s.name));
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!used.has(c)) return c;
  return `S${sections.length + 1}`;
}


/** Coordinate note for the plan sheet: plan metres around a geographic origin. */
function planCrsNote(o: [number, number] | null): string {
  if (!o) return "Plan coordinates in metres";
  const [lng, lat] = o;
  return `Metres from ${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(5)}° ${lng >= 0 ? "E" : "W"} (WGS 84), north up`;
}
export function Studio({ user, initial }: { user: PublicUser | null; initial: ProjectDto | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";
  const mapRef = useRef<MapViewHandle>(null);
  const engine = useRef<Engine | null>(null);

  const [projectId, setProjectId] = useState<string | null>(initial?.id ?? null);
  const [name, setName] = useState(initial?.name ?? "Untitled site");
  const [placeName, setPlaceName] = useState<string | null>(initial?.placeName ?? null);
  const [area, setAreaState] = useState<Area | null>(initial?.area ?? null);
  const [settings, setSettings] = useState<Settings>(initial ? normalizeSettings(initial.settings) : DEFAULT_SETTINGS);
  const [sections, setSections] = useState<Section[]>(initial?.sections ?? []);
  const [savedKey, setSavedKey] = useState<string | null>(initial ? keyOf({ name: initial.name, area: initial.area, settings: normalizeSettings(initial.settings), sections: initial.sections }) : null);

  const [tab, setTab] = useState<Tab>(initial ? "layers" : "area");
  const [mode, setMode] = useState<MapMode>("idle");
  const [basemap, setBasemap] = useState<Basemap>("map");
  const [view3d, setView3d] = useState(false);
  const im = useImagery(!!user);
  const [bestOpen, setBestOpen] = useState(false);
  const satellite = useMemo(() => providerSatellite(im.preferredProvider), [im.preferredProvider]);
  const [mobilePanel, setMobilePanel] = useState(true);

  const [demStatus, setDemStatus] = useState<Status>("idle");
  const [demInfo, setDemInfo] = useState<DemInfo | null>(null);
  const [osmStatus, setOsmStatus] = useState<Status>("idle");
  const [osmNote, setOsmNote] = useState("");
  /** where the map layers of the current preview came from (own data, Overpass), for diagnostics */
  const osmSource = useRef("");
  const [mapSource, setMapSource] = useState("");
  const [buildStatus, setBuildStatus] = useState<Status>("idle");
  const [buildError, setBuildError] = useState("");
  const [dataKey, setDataKey] = useState<string | null>(null);
  const [stats, setStats] = useState<SceneStats | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [profiles, setProfiles] = useState<Record<string, SectionProfile>>({});
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ p: LngLat; z: number | null } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sectionBusy, setSectionBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [authPrompt, setAuthPrompt] = useState(false);
  const [sunModel, setSunModel] = useState<{ key: string; model: SunModel } | null>(null);
  const [sunLoading, setSunLoading] = useState(false);
  const [sunTz, setSunTz] = useState<{ at: string; tz: string } | null>(null);
  const [sunDate, setSunDate] = useState<IsoDate | null>(null);
  const [sunMinutes, setSunMinutes] = useState<number | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sunDrape, setSunDrape] = useState<{ key: string; bitmap: ImageBitmap | null } | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [diagram, setDiagram] = useState<{ key: string; d: Diagram } | null>(null);
  const [sketchModel, setSketchModel] = useState<{ key: string; model: SunModel } | null>(null);
  const [sketch, setSketch] = useState<{ key: string; png: Uint8Array } | null>(null);
  const [cardUrl, setCardUrl] = useState<{ key: string; url: string } | null>(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<string | null>(null);
  const [analysisMap, setAnalysisMap] = useState(false);
  // buildings on the map: colour mode, hidden classes and the building being edited
  const [buildingMode, setBuildingMode] = useState<BuildingMode>("plain");
  const [buildingHidden, setBuildingHidden] = useState<string[]>([]);
  const [selBuilding, setSelBuilding] = useState<string | null>(null);
  // imported files: how each is placed and shown lives in the settings (saved with the project);
  // the parsed file and its bytes (uploaded when the project is saved) are kept here
  const [fileData, setFileData] = useState<Record<string, ParsedFile>>({});
  const fileBytes = useRef(new Map<string, { name: string; bytes: Uint8Array }>());
  const [fileStatus, setFileStatus] = useState<Record<string, string>>(() => (initial ? Object.fromEntries(normalizeSettings(initial.settings).imports.map((m) => [m.id, "loading"])) : {}));
  const uploaded = useRef(new Set<string>(initial ? [...normalizeSettings(initial.settings).imports.map((m) => m.id), ...normalizeSettings(initial.settings).plan.assets.map((a) => a.id)] : []));
  // pictures placed in the plan: their bytes (stored with the project like imported files) and a redraw counter
  const assetBytes = useRef(new Map<string, { name: string; bytes: Uint8Array; mime: "image/png" | "image/jpeg" }>());
  const [imagesVersion, setImagesVersion] = useState(0);
  const loadAssetImage = useCallback(async (id: string, bytes: Uint8Array, mime: string) => {
    const bm = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }));
    planImages.set(id, bm);
    setImagesVersion((v) => v + 1);
  }, []);
  const [saveFailed, setSaveFailed] = useState(false);
  const imports = useMemo<ImportedFile[]>(() => settings.imports.flatMap((m) => (fileData[m.id] ? [{ ...m, parsed: fileData[m.id] }] : [])), [settings.imports, fileData]);
  const [importBusy, setImportBusy] = useState(false);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const intervalTouched = useRef(!!initial);
  const generating = useRef(false);

  const areaKey = area ? JSON.stringify(area) : null;
  const stale = dataKey !== null && dataKey !== areaKey;
  const ready = dataKey !== null && !stale && buildStatus === "ready";
  const buildingCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const f of preview?.buildings ?? []) { const k = String(f.properties[`b_${buildingMode}`] ?? ""); out[k] = (out[k] ?? 0) + 1; }
    return out;
  }, [preview, buildingMode]);
  const selFeature = selBuilding ? preview?.buildings.find((f) => f.properties.id === selBuilding) : undefined;
  const selInfo = selFeature ? buildingInfo(selFeature.properties) : null;
  const editBuilding = useCallback((id: string, e: BuildingEdit | null) => {
    setSettings((s) => {
      const edits = { ...s.buildings.edits };
      if (e && Object.keys(e).length) edits[id] = e; else delete edits[id];
      if (Object.keys(edits).length > MAX_BUILDING_EDITS) return s;
      return { ...s, buildings: { ...s.buildings, edits } };
    });
  }, []);
  const busy = demStatus === "loading" || osmStatus === "loading" || buildStatus === "loading";
  const currentKey = useMemo(() => keyOf({ name, area, settings, sections }), [name, area, settings, sections]);
  const dirty = !!area && currentKey !== savedKey;
  const suggested = demInfo && area ? suggestInterval(Math.max(1, (stats ? stats.maxZ - stats.minZ : demInfo.max - demInfo.min))) : null;

  // engine lifecycle
  useEffect(() => {
    const e = new Engine();
    engine.current = e;
    return () => { e.dispose(); engine.current = null; };
  }, []);

  /** Files kept in the browser (imported files and plan pictures) put back after a sign-in or a recovery. */
  const restoreFiles = useCallback((st: Settings, files: DraftFiles) => {
    const assets = new Map(st.plan.assets.map((a) => [a.id, a]));
    for (const [id, f] of Object.entries(files)) {
      const a = assets.get(id);
      if (a) { assetBytes.current.set(id, { name: f.name, bytes: f.bytes, mime: a.mime }); void loadAssetImage(id, f.bytes, a.mime).catch(() => {}); continue; }
      try { const parsed = parseFile(f.name, f.bytes); fileBytes.current.set(id, f); setFileData((x) => ({ ...x, [id]: parsed })); } catch { /* shown as not loaded */ }
    }
  }, [loadAssetImage]);
  /** Every file the project uses, for keeping in the browser. */
  const browserFiles = useCallback((st: Settings): DraftFiles => Object.fromEntries([
    ...st.imports.flatMap((m) => { const b = fileBytes.current.get(m.id); return b ? [[m.id, b] as const] : []; }),
    ...st.plan.assets.flatMap((a) => { const b = assetBytes.current.get(a.id); return b ? [[a.id, { name: b.name, bytes: b.bytes }] as const] : []; }),
  ]), []);

  // restore an unsaved draft after signing in
  useEffect(() => {
    if (initial) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!params.get("restore") || !raw) return;
      sessionStorage.removeItem(DRAFT_KEY);
      const d = JSON.parse(raw) as Draft;
      setName(d.name); setPlaceName(d.placeName); setSettings(normalizeSettings(d.settings)); setSections(d.sections ?? []);
      void takeDraftFiles().then((files) => restoreFiles(normalizeSettings(d.settings), files ?? {}));
      if (d.area) { setAreaState(d.area); setTimeout(() => mapRef.current?.fitArea(d.area!), 300); }
      window.history.replaceState(null, "", "/studio");
      toast({ kind: "info", title: "Your work is back", body: "Save the project to keep it in your dashboard." });
    } catch { /* ignore broken drafts */ }
  }, [initial, toast, restoreFiles]);

  // a saved project's files, fetched and read once when it opens
  useEffect(() => {
    if (!initial) return;
    const metas = normalizeSettings(initial.settings).imports;
    let live = true;
    void (async () => {
      for (const m of metas) {
        try {
          const bytes = await downloadProjectFile(initial.id, m.id);
          const parsed = parseFile(m.name, bytes);
          if (!live) return;
          fileBytes.current.set(m.id, { name: m.name, bytes });
          setFileData((d) => ({ ...d, [m.id]: parsed }));
          setFileStatus((s) => without(s, m.id));
        } catch (e) {
          if (live) setFileStatus((s) => ({ ...s, [m.id]: e instanceof Error ? e.message : "The file could not be loaded." }));
        }
      }
      // pictures placed in the plan
      let missing = 0;
      for (const a of normalizeSettings(initial.settings).plan.assets) {
        try {
          const bytes = await downloadProjectFile(initial.id, a.id);
          if (!live) return;
          assetBytes.current.set(a.id, { name: a.name, bytes, mime: a.mime });
          await loadAssetImage(a.id, bytes, a.mime);
        } catch { missing++; }
      }
      if (live && missing) toast({ kind: "error", title: `${missing} picture${missing === 1 ? "" : "s"} in the plan could not be loaded`, body: "They show as outlined boxes. Import them again if needed." });
    })();
    return () => { live = false; };
  }, [initial, loadAssetImage, toast]);

  // warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty || !user) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, user]);

  const setArea = useCallback((a: Area) => setAreaState(clampArea(a)), []);
  const update = useCallback((fn: (s: Settings) => Settings) => setSettings((s) => fn(s)), []);

  const computeProfiles = useCallback(async (secs: Section[], s: Settings) => {
    const eng = engine.current;
    if (!eng) return;
    const out: Record<string, SectionProfile> = {};
    for (const sec of secs) {
      try { out[sec.id] = (await eng.call({ type: "profile", section: sec, settings: s })).profile; } catch { /* shown as not computed */ }
    }
    setProfiles(out);
  }, []);

  /**
   * Progress of the current job, 0–100. Terrain tiles report real progress; steps that give no
   * progress (map layers, building the scene) creep towards the end of their band.
   */
  const [pct, setPct] = useState<number | null>(null);
  const prog = useRef({ from: 0, to: 0, t0: 0, tau: 1, v: 0, on: false });
  const stage = useCallback((from: number, to: number, tau: number) => {
    const v = Math.max(prog.current.on ? prog.current.v : 0, from);
    prog.current = { from: v, to, t0: performance.now(), tau, v, on: true };
    setPct(Math.floor(v));
  }, []);
  const realProgress = useCallback((v: number) => {
    const p = prog.current;
    if (!p.on || v <= p.v) return;
    p.v = v; p.from = v; p.t0 = performance.now();
    setPct(Math.floor(v));
  }, []);
  const endProgress = useCallback(() => { prog.current.on = false; setPct(null); }, []);
  const progressOn = pct !== null;
  useEffect(() => {
    if (!progressOn) return;
    const t = setInterval(() => {
      const p = prog.current;
      if (!p.on) return;
      const v = p.from + (p.to - p.from) * (1 - Math.exp(-(performance.now() - p.t0) / (p.tau * 1000)));
      if (v > p.v) { p.v = v; setPct(Math.floor(v)); }
    }, 200);
    return () => clearInterval(t);
  }, [progressOn]);

  const rebuild = useCallback(async (s: Settings) => {
    const eng = engine.current;
    if (!eng) return;
    setBuildStatus("loading");
    // on its own (a setting changed) the build is the whole job
    const alone = !generating.current;
    if (alone) stage(0, 95, 1.5);
    try {
      const r = await eng.call({ type: "build", settings: s });
      setStats(r.stats);
      setPreview(r.preview);
      setBuildStatus("ready");
      setBuildError("");
    } catch (e) {
      setBuildStatus("error");
      setBuildError(e instanceof Error ? e.message : "Could not build the preview.");
    } finally {
      if (alone) endProgress();
    }
  }, [stage, endProgress]);

  /** OpenStreetMap layers: Overpass via our API, falling back to vector tiles read by the engine itself. */
  /**
   * Map layers: detailed OpenStreetMap data from Overpass, or simplified vector tiles when Overpass
   * fails or is slow. After OSM_PATIENCE_MS the tiles are used so the preview does not wait for a
   * busy server; if Overpass answers later, `later` brings its data so the preview can be upgraded.
   */
  const loadOsm = useCallback(async (a: Area): Promise<{ features: OsmFeature[] | null; note: string; ok: boolean; later?: Promise<OsmFeature[] | null> }> => {
    // TOPOLUMA's own map data (PMTiles in object storage) where a region covers the area
    try {
      const own = await loadGeodata(a);
      if (own) {
        osmSource.current = `own:${own.dataset.id}@${own.dataset.version}`;
        return { features: own.features, ok: true, note: "" };
      }
    } catch (e) {
      // a covering region that cannot be read: carry on with OpenStreetMap's servers
      console.warn("[geodata] falling back to Overpass:", e instanceof Error ? e.message : e);
    }
    osmSource.current = "overpass";
    type Live = { ok: true; features: OsmFeature[]; truncated: boolean } | { ok: false; error: unknown };
    // tile by tile (small cacheable requests, retried, dense tiles split); a partial result is not used
    const tiles = (): Promise<Live> => loadOsmTiles(a).then(
      (r) => (r.failed
        ? { ok: false as const, error: new Error(r.failed === r.total ? (r.error ?? "Map layers could not be loaded.") : `${r.failed} of ${r.total} map tiles could not be loaded. ${r.error ?? ""}`.trim()) }
        : { ok: true as const, features: r.features, truncated: r.truncated }),
      (error: unknown) => ({ ok: false as const, error }));
    const live = tiles();
    const first = await Promise.race([live, new Promise<null>((r) => setTimeout(() => r(null), OSM_PATIENCE_MS))]);
    const dense = "Very dense area: only the first 150,000 map features were included.";
    if (first?.ok) return { features: first.features, ok: true, note: first.truncated ? dense : "" };
    try {
      const r = await engine.current!.call({ type: "mvt", area: a, tileJson: process.env.NEXT_PUBLIC_VECTOR_TILEJSON || undefined });
      const count = r.count.toLocaleString("en-US");
      osmSource.current = "vector-tiles";
      // features now live in the engine (null = nothing to send)
      if (first) return { features: null, ok: true, note: `Detailed OpenStreetMap data was unavailable, so simplified map tiles were used (${count} features; individually mapped trees are not included).` };
      return {
        features: null, ok: true,
        note: `OpenStreetMap is slow to answer, so simplified map tiles are shown for now (${count} features). The preview updates by itself if the detailed data arrives.`,
        // one more pass if it fails: tiles that did load are cached, so only the missing ones are asked again
        later: live.then(async (l) => {
          if (l.ok) return l.features;
          await new Promise((r) => setTimeout(r, OSM_RETRY_MS));
          const again = await tiles();
          return again.ok ? again.features : null;
        }),
      };
    } catch {
      // no tiles either: wait for Overpass after all
      const l = first ?? (await live);
      if (l.ok) return { features: l.features, ok: true, note: l.truncated ? dense : "" };
      return { features: [], ok: false, note: l.error instanceof Error ? l.error.message : "Map layers could not be loaded." };
    }
  }, []);

  /** ESA WorldCover land cover for generated trees; optional, so failures only leave a note. */
  const loadCover = useCallback(async (a: Area): Promise<{ cover: CoverGrid | null; ok: boolean }> => {
    try {
      const r = await api<{ cover: (Omit<CoverGrid, "data"> & { data: string }) | null }>("/api/landcover", { body: { area: a } });
      return { cover: r.cover ? decodeCover(r.cover) : null, ok: true };
    } catch {
      return { cover: null, ok: false };
    }
  }, []);

  // the data the preview was generated for, and the latest settings and sections, for late map data
  const dataKeyNow = useRef<string | null>(null);
  const buildNow = useRef({ settings, sections });
  useEffect(() => { buildNow.current = { settings, sections }; });
  /** Detailed OSM data that arrived after the tiles were shown: swap it in if the area is the same. */
  const upgradeOsm = useCallback(async (key: string, later: Promise<OsmFeature[] | null>) => {
    const features = await later;
    const eng = engine.current;
    if (!features || !eng || generating.current || dataKeyNow.current !== key) return;
    await eng.call({ type: "features", features });
    if (dataKeyNow.current !== key) return;
    setOsmNote("");
    osmSource.current = "overpass"; setMapSource("overpass");
    await rebuild(buildNow.current.settings);
    await computeProfiles(buildNow.current.sections, buildNow.current.settings);
    toast({ kind: "success", title: "Detailed map data loaded", body: "OpenStreetMap answered, so the preview now has building types, heights and trees from it." });
  }, [rebuild, computeProfiles, toast]);

  const generate = useCallback(async () => {
    const eng = engine.current;
    if (!area || !eng || generating.current) return;
    generating.current = true;
    const key = JSON.stringify(area);
    setMode("idle");
    setDemStatus("loading"); setOsmStatus("loading"); setOsmNote(""); setBuildError(""); setProfiles({});
    // terrain 0–45 % (tile by tile), map layers to 80 %, land cover to 85 %, building the scene to 100 %
    stage(0, 2, 2);
    try {
      const osmP = loadOsm(area);
      const coverP = loadCover(area);
      let info: DemInfo;
      try {
        info = (await eng.call({ type: "dem", area, urls: DEM_URLS }, (f) => realProgress(2 + 43 * f))).info;
      } catch (e) {
        setDemStatus("error");
        setOsmStatus("idle");
        setBuildError(e instanceof Error ? e.message : "Terrain could not be loaded.");
        toast({ kind: "error", title: "Terrain could not be loaded", body: e instanceof Error ? e.message : undefined });
        return;
      }
      setDemInfo(info);
      setDemStatus("ready");
      let s = settings;
      if (!intervalTouched.current) {
        const iv = suggestInterval(Math.max(1, info.max - info.min));
        if (iv !== s.contours.interval) { s = { ...s, contours: { ...s.contours, interval: iv } }; setSettings(s); }
      }
      stage(45, 80, 8);
      const [osm, land] = await Promise.all([osmP, coverP]);
      stage(80, 85, 1);
      if (osm.features) await eng.call({ type: "features", features: osm.features });
      await eng.call({ type: "cover", cover: land.cover });
      const note = [osm.note, land.ok ? "" : "Land cover data was unavailable, so trees come from OpenStreetMap woods and parks only."].filter(Boolean).join(" ");
      setOsmStatus(osm.ok ? "ready" : "error"); setMapSource(osmSource.current);
      setOsmNote(note);
      if (note) toast({ kind: osm.ok ? "info" : "error", title: !osm.ok ? "Map layers unavailable" : osm.note ? "Map layers loaded with a fallback" : "Land cover unavailable", body: note });
      if (info.patchedTiles) toast({ kind: "info", title: "Elevation gaps filled", body: `The elevation source had empty patches in ${info.patchedTiles === 1 ? "one tile" : `${info.patchedTiles} tiles`} here. They were rebuilt from coarser elevation data, so the terrain there is less detailed.` });
      setDataKey(key);
      dataKeyNow.current = key;
      stage(85, 99, 2);
      await rebuild(s);
      await computeProfiles(sections, s);
      realProgress(100);
      if (osm.later) void upgradeOsm(key, osm.later);
    } finally {
      generating.current = false;
      endProgress();
    }
  }, [area, settings, sections, loadOsm, loadCover, rebuild, computeProfiles, toast, stage, realProgress, endProgress, upgradeOsm]);

  const retryOsm = useCallback(async () => {
    const eng = engine.current;
    if (!area || !eng || !ready) return;
    setOsmStatus("loading");
    const osm = await loadOsm(area);
    if (osm.features) await eng.call({ type: "features", features: osm.features });
    setOsmStatus(osm.ok ? "ready" : "error"); setMapSource(osmSource.current);
    setOsmNote(osm.note);
    await rebuild(settings);
    await computeProfiles(sections, settings);
    if (osm.later && dataKeyNow.current) void upgradeOsm(dataKeyNow.current, osm.later);
  }, [area, ready, loadOsm, rebuild, computeProfiles, settings, sections, upgradeOsm]);

  // rebuild locally when settings change (no new downloads needed)
  const buildSettingsKey = JSON.stringify([settings.layers, settings.contours, settings.buildings]);
  const lastBuilt = useRef<string | null>(null);
  useEffect(() => {
    if (dataKey === null || stale || demStatus !== "ready" || generating.current) return;
    if (lastBuilt.current === buildSettingsKey + dataKey) return;
    const t = setTimeout(() => {
      lastBuilt.current = buildSettingsKey + dataKey;
      void rebuild(settings).then(() => computeProfiles(sections, settings));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildSettingsKey, dataKey, stale, demStatus]);

  // recompute profiles when sections change
  const sectionsKey = JSON.stringify(sections);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => void computeProfiles(sections, settings), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionsKey, ready]);

  // cursor elevation
  const onCursor = useCallback((p: LngLat | null) => {
    if (!p) { setCursor(null); return; }
    const eng = engine.current;
    if (!eng || dataKey === null) { setCursor({ p, z: null }); return; }
    eng.call({ type: "sample", points: [p] }).then((r) => setCursor({ p, z: r.heights[0] })).catch(() => setCursor({ p, z: null }));
  }, [dataKey]);

  const onPlace = (p: Place) => {
    setPlaceName(p.label);
    if (name === "Untitled site" || !name.trim()) setName(p.name.slice(0, 100));
    const a = clampArea({ center: p.center, width: 800, height: 800 });
    setArea(a);
    mapRef.current?.fitArea(a);
  };

  const onLocate = () => {
    if (!navigator.geolocation) { toast({ kind: "error", title: "Location is not available in this browser" }); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { const a = clampArea({ center: [pos.coords.longitude, pos.coords.latitude], width: 600, height: 600 }); setArea(a); mapRef.current?.fitArea(a); },
      () => toast({ kind: "error", title: "Could not get your location", body: "Allow location access or search for the place instead." }),
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  };

  const onUseView = () => {
    const a = mapRef.current?.viewArea();
    if (a) setArea(a);
  };

  const createSection = (a: LngLat, b: LngLat) => {
    const dist = Math.hypot((b[0] - a[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 110540);
    if (dist < 5) { toast({ kind: "error", title: "Section too short", body: "Click two points at least a few metres apart." }); return; }
    const sec: Section = { id: crypto.randomUUID().slice(0, 12), name: nextSectionName(sections), a, b, depth: 50, side: "left", exaggeration: 1 };
    setSections((s) => [...s, sec]);
    setActiveSection(sec.id);
    setTab("sections");
  };

  const updateSection = (id: string, patch: Partial<Section>) => setSections((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeSection = (id: string) => { setSections((s) => s.filter((x) => x.id !== id)); if (activeSection === id) setActiveSection(null); };

  // --- saved files (the user's choice: Save keeps a generated file in object storage) -------------
  const [canSave, setCanSave] = useState(false);
  const [savingExport, setSavingExport] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    api<{ enabled: boolean }>("/api/saved-exports?summary=1").then((r) => setCanSave(r.enabled), () => {});
  }, [user]);
  const keepFile = useCallback(async (f: { name: string; data: BlobPart | Uint8Array; mime: string }, kind: SavedExportKind, formats: string[], note?: string): Promise<boolean> => {
    try {
      const s = await saveExport({ name: f.name, data: f.data, kind, formats, projectId: projectId ?? null, note });
      toast({ kind: "success", title: "Saved to your files", body: `${s.fileName} · ${formatBytes(s.sizeBytes)} · ${s.projectName ? `linked to ${s.projectName}` : "not linked to a project yet"}. Find it in Dashboard → Saved files.` });
      return true;
    } catch (e) {
      toast({ kind: "error", title: e instanceof SaveError && e.quotaFull ? "Your saved files are full" : "The file was not saved", body: e instanceof Error ? e.message : undefined });
      return false;
    }
  }, [projectId, toast]);

  const logExport = useCallback((formats: string[], fileName: string, size: number) => {
    if (!user) return;
    api("/api/exports", { body: { projectId: projectId ?? null, formats, fileName, sizeBytes: size } }).catch(() => {});
  }, [user, projectId]);

  const doExport = async (save = false) => {
    const eng = engine.current;
    if (!eng || !ready || exporting) return;
    const formats = settings.output.formats;
    if (!formats.length) return;
    setExporting(true);
    if (save) setSavingExport("site");
    try {
      const r = await eng.call({ type: "export", title: name.trim() || "Untitled site", settings, formats, zip: formats.length > 1 });
      if (save) {
        // one ZIP (with its README) when several formats were made, otherwise each file
        const note = area ? `${Math.round(area.width)} × ${Math.round(area.height)} m · ${settings.output.crs}` : undefined;
        for (const f of r.files) await keepFile(f, "site", r.files.length === 1 ? formats : [extOf(f.name) || formats[0]], note);
        return;
      }
      let total = 0;
      for (const f of r.files) { downloadBlob(f.name, f.data, f.mime); total += f.data.byteLength; }
      logExport(formats, r.files[0]?.name ?? "export", total);
      toast({ kind: "success", title: "Export ready", body: r.files.length === 1 ? r.files[0].name : `${r.files.length} files downloaded` });
    } catch (e) {
      toast({ kind: "error", title: "Export failed", body: e instanceof Error ? e.message : undefined });
    } finally {
      setExporting(false);
      setSavingExport(null);
    }
  };

  const doExportSection = async (id: string, format: "dxf" | "pdf" | "svg" | "csv", save = false) => {
    const eng = engine.current;
    const sec = sections.find((s) => s.id === id);
    if (!eng || !sec || !ready || sectionBusy) return;
    setSectionBusy(`${id}:${format}${save ? ":save" : ""}`);
    try {
      const r = await eng.call({ type: "exportSection", title: name.trim() || "Untitled site", settings, section: sec, format });
      if (save) { await keepFile(r.file, "section", [`section-${format}`], sec.name); return; }
      downloadBlob(r.file.name, r.file.data, r.file.mime);
      logExport([`section-${format}`], r.file.name, r.file.data.byteLength);
    } catch (e) {
      toast({ kind: "error", title: "Section export failed", body: e instanceof Error ? e.message : undefined });
    } finally { setSectionBusy(null); }
  };

  const save = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (saving) return;
    if (!user) { setAuthPrompt(true); return; }
    if (!area) { toast({ kind: "error", title: "Choose an area first" }); setTab("area"); return; }
    const nm = projectNameSchema.safeParse(name);
    if (!nm.success) { toast({ kind: "error", title: nm.error.issues[0].message }); return; }
    setSaving(true);
    try {
      let pn = placeName;
      if (!pn) {
        try {
          const r = await api<{ places: Place[] }>(`/api/geocode?lat=${area.center[1]}&lon=${area.center[0]}`);
          pn = r.places[0]?.label ?? null;
          setPlaceName(pn);
        } catch { /* optional */ }
      }
      const body = { name: nm.data, area, settings, sections: sections.map((s) => ({ ...s, name: s.name.trim() || "S" })), placeName: pn ?? undefined };
      let pid = projectId;
      if (!pid) {
        const r = await api<{ project: ProjectDto }>("/api/projects", { body });
        pid = r.project.id;
        setProjectId(pid);
        uploaded.current.clear();
        window.history.replaceState(null, "", `/studio/${pid}`);
      } else {
        await api(`/api/projects/${pid}`, { method: "PATCH", body });
      }
      // imported files that are not stored with the project yet
      const failed: string[] = [];
      for (const m of settings.imports) {
        const b = fileBytes.current.get(m.id);
        if (uploaded.current.has(m.id) || !b) continue;
        try { await uploadProjectFile(pid, m.id, m.name, b.bytes); uploaded.current.add(m.id); }
        catch (e) { failed.push(`${m.name}: ${e instanceof Error ? e.message : "not saved"}`); }
      }
      // pictures placed in the plan
      for (const a of settings.plan.assets) {
        const b = assetBytes.current.get(a.id);
        if (uploaded.current.has(a.id) || !b) continue;
        try { await uploadProjectFile(pid, a.id, a.name, b.bytes); uploaded.current.add(a.id); }
        catch (e) { failed.push(`${a.name}: ${e instanceof Error ? e.message : "not saved"}`); }
      }
      if (failed.length) {
        setSaveFailed(true);
        toast({ kind: "error", title: failed.length === 1 ? "A file was not saved with the project" : `${failed.length} files were not saved with the project`, body: `${failed.join(" ")} Save again to retry.` });
        return;
      }
      setSavedKey(keyOf({ name: nm.data, area, settings, sections }));
      setSaveFailed(false);
      void clearRecovery();
      if (!opts.silent) toast({ kind: "success", title: projectId ? "Saved" : "Project saved", body: projectId ? undefined : "Find it any time in your dashboard." });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { setAuthPrompt(true); return; }
      setSaveFailed(true);
      if (!opts.silent) toast({ kind: "error", title: "Could not save", body: e instanceof Error ? e.message : undefined });
    } finally { setSaving(false); }
  }, [saving, user, area, name, placeName, settings, sections, projectId, toast]);

  // Cmd/Ctrl+S
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && (e.code === "KeyS" || e.key.toLowerCase() === "s")) { e.preventDefault(); void save(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save]);

  // autosave: a saved project is saved a few seconds after the last change
  useEffect(() => {
    if (!projectId || !user || !dirty || saving || saveFailed) return;
    const t = setTimeout(() => { void save({ silent: true }); }, 4000);
    return () => clearTimeout(t);
  }, [projectId, user, dirty, saving, saveFailed, currentKey, save]);
  // after a failed save, try again on the next change
  const failedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!saveFailed) { failedKey.current = null; return; }
    if (failedKey.current === null) { failedKey.current = currentKey; return; }
    if (failedKey.current !== currentKey) setSaveFailed(false);
  }, [saveFailed, currentKey]);

  // work that is not saved to an account is kept in this browser and offered back next time
  const recoveryFiles = useRef("");
  useEffect(() => {
    if (projectId || !area) return;
    const t = setTimeout(() => {
      const ids = [...settings.imports.map((m) => m.id), ...settings.plan.assets.map((a) => a.id)].join(",");
      const files = ids !== recoveryFiles.current ? browserFiles(settings) : undefined;
      recoveryFiles.current = ids;
      void putRecovery({ name, area, settings, sections, placeName } satisfies Draft, files);
    }, 1500);
    return () => clearTimeout(t);
  }, [projectId, area, name, settings, sections, placeName, browserFiles]);
  const [recovery, setRecovery] = useState<null | { at: number; draft: Draft; files: DraftFiles }>(null);
  useEffect(() => {
    if (initial) return;
    if (new URLSearchParams(window.location.search).get("restore")) return;
    let live = true;
    void getRecovery<Draft>().then((r) => { if (live && r?.draft?.area) setRecovery(r); });
    return () => { live = false; };
  }, [initial]);
  const restoreRecovery = () => {
    if (!recovery) return;
    const d = recovery.draft;
    const st = normalizeSettings(d.settings);
    setName(d.name); setPlaceName(d.placeName); setSettings(st); setSections(d.sections ?? []);
    restoreFiles(st, recovery.files);
    if (d.area) { setAreaState(d.area); setTimeout(() => mapRef.current?.fitArea(d.area!), 300); }
    setRecovery(null);
    toast({ kind: "info", title: "Your unsaved work is back", body: user ? "Save it to keep it in your dashboard." : "Sign in and save it to keep it in your dashboard." });
  };

  const goAuth = async (to: "login" | "signup") => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ name, area, settings, sections, placeName } satisfies Draft)); } catch { /* storage may be full or blocked */ }
    await putDraftFiles(browserFiles(settings));
    router.push(`/${to}?next=${encodeURIComponent("/studio?restore=1")}`);
  };

  // --- massing: which step is open and how the site is shown (the model is built for the presentation and report)
  const [massSection, setMassSection] = useState<MassingSection>("massing");
  const [massView, setMassView] = useState<MassingView>("plan");
  const wantsModel = tab === "massing" && (massSection === "presentation" || massSection === "export");

  // --- sun study ---------------------------------------------------------------------------------
  const tzAt = area ? `${area.center[1].toFixed(3)},${area.center[0].toFixed(3)}` : null;
  const tz = sunTz && sunTz.at === tzAt ? sunTz.tz : null;
  useEffect(() => {
    if ((tab !== "sun" && tab !== "analysis" && !wantsModel) || !area || !tzAt || (sunTz && sunTz.at === tzAt)) return;
    let live = true;
    void siteTimeZone(area.center[1], area.center[0]).then((z) => { if (live) setSunTz({ at: tzAt, tz: z }); });
    return () => { live = false; };
  }, [tab, area, tzAt, sunTz, wantsModel]);
  const sunKey = ready ? JSON.stringify([dataKey, settings.layers, settings.terrain, settings.buildings, settings.contours]) : null;
  const SL = settings.sun.layers;
  const drapeOpts = useMemo(() => ({ contours: SL.contours, roads: SL.roads, water: SL.water, vegetation: SL.vegetation, buildings: SL.buildings }), [SL.contours, SL.roads, SL.water, SL.vegetation, SL.buildings]);
  const drapeKey = JSON.stringify(drapeOpts);
  const sunVisible = useMemo(() => ({ buildings: SL.buildings, trees: SL.trees, bridges: SL.bridges }), [SL.buildings, SL.trees, SL.bridges]);
  // one request per scene; a newer scene supersedes an older request
  const sunReq = useRef<string | null>(null);
  useEffect(() => {
    const eng = engine.current;
    if (!(tab === "sun" || wantsModel) || !sunKey || !eng || (sunModel && sunModel.key === sunKey) || sunReq.current === sunKey) return;
    sunReq.current = sunKey;
    setSunLoading(true);
    eng.call({ type: "sunModel", settings, drape: drapeOpts })
      .then((r) => { if (sunReq.current === sunKey) { setSunModel({ key: sunKey, model: r.model }); setSunDrape({ key: `${sunKey}|${drapeKey}`, bitmap: r.model.drape }); } })
      .catch((e) => { if (sunReq.current === sunKey) toast({ kind: "error", title: "The sun study could not be built", body: e instanceof Error ? e.message : undefined }); })
      .finally(() => { if (sunReq.current === sunKey) { sunReq.current = null; setSunLoading(false); } });
  }, [tab, sunKey, sunModel, settings, toast, drapeOpts, drapeKey, wantsModel]);
  // a new plan on the terrain when the shown layers change
  const drapeReq = useRef<string | null>(null);
  useEffect(() => {
    const eng = engine.current;
    const want = sunKey ? `${sunKey}|${drapeKey}` : null;
    if (tab !== "sun" || !want || !eng || !sunModel || sunModel.key !== sunKey || sunDrape?.key === want || drapeReq.current === want) return;
    drapeReq.current = want;
    eng.call({ type: "sunDrape", settings, drape: drapeOpts })
      .then((r) => { if (drapeReq.current === want) setSunDrape({ key: want, bitmap: r.drape }); })
      .catch(() => { /* keep the previous plan */ })
      .finally(() => { if (drapeReq.current === want) drapeReq.current = null; });
  }, [tab, sunKey, drapeKey, sunModel, sunDrape, settings, drapeOpts]);
  const seasons = useMemo(() => {
    if (!tz) return null;
    const year = localParts(openedAt, tz).y;
    return seasonDates(year, tz);
  }, [tz, openedAt]);
  // the sheet's default order follows the familiar ArchiCAD layout: June, September / March, December
  const defaultSheetDates: IsoDate[] = seasons ? [seasons.june, seasons.september, seasons.march, seasons.december] : [];
  const sheetDates = settings.sun.dates.length ? settings.sun.dates : defaultSheetDates;
  const todayLocal = tz ? (() => { const p = localParts(openedAt, tz); return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; })() : null;
  const viewDate = sunDate ?? todayLocal;
  const downloadSheet = async (save = false) => {
    if (!sunModel || !tz || !area || sheetBusy) return;
    setSheetBusy(true);
    if (save) setSavingExport("sun");
    try {
      const { renderInsolationSheet } = await import("./sun/sheet");
      const f = await renderInsolationSheet({
        model: sunModel.model, drape: sunDrape?.bitmap ?? sunModel.model.drape, visible: sunVisible, title: name.trim() || "Untitled site", lat: area.center[1], lng: area.center[0], tz,
        dates: sheetDates.map((d) => ({ date: d, label: dateLabel(d) })), time: settings.sun.time, view: settings.sun.view, paper: settings.sun.paper, formats: settings.sun.formats,
      });
      if (save) { await keepFile(f, "sun", settings.sun.formats.map((x) => `insolation-${x}`), `${sheetDates.length} dates · ${settings.sun.paper}`); return; }
      downloadBlob(f.name, f.data as BlobPart, f.mime);
      logExport(settings.sun.formats.map((x) => `insolation-${x}`), f.name, f.data.byteLength);
    } catch (e) {
      toast({ kind: "error", title: "The insolation sheet could not be drawn", body: e instanceof Error ? e.message : undefined });
    } finally { setSheetBusy(false); setSavingExport(null); }
  };

  // --- imported files ----------------------------------------------------------------------------
  // projected once per file, coordinate system and units (and area, for the local systems)
  const projectedImports = useMemo(() => imports.map((f) => {
    const local = f.crs.kind === "local-sw" || f.crs.kind === "local-center";
    const key = JSON.stringify([f.crs, f.units, local ? areaKey : null]);
    const hit = PROJECTED.get(f.parsed);
    if (hit && hit.key === key) return { f, out: hit.out };
    const out = toLngLat(f.parsed, f.crs, f.units, area);
    PROJECTED.set(f.parsed, { key, out });
    return { f, out };
  }), [imports, area, areaKey]);
  const mapImports = useMemo<MapImport[]>(() => projectedImports.flatMap(({ f, out }) => ("fc" in out ? [{ id: f.id, name: f.name, fc: out.fc, visible: f.visible, opacity: f.opacity, hidden: f.hidden, colors: f.colors, lat: out.bbox ? (out.bbox[1] + out.bbox[3]) / 2 : 0 }] : [])), [projectedImports]);
  const importErrors = useMemo(() => Object.fromEntries(projectedImports.map(({ f, out }) => [f.id, "error" in out ? out.error : undefined])), [projectedImports]);
  const bboxOf = (id: string) => { const p = projectedImports.find((x) => x.f.id === id); return p && "fc" in p.out ? p.out.bbox : null; };
  const onImportFiles = async (picked: File[]) => {
    setImportBusy(true);
    try {
      let count = settings.imports.length;
      for (const file of await bundleShapefiles(picked)) {
        if (file.size > MAX_IMPORT_BYTES) { toast({ kind: "error", title: `${file.name} is too large`, body: `Files up to ${MAX_IMPORT_BYTES / 1024 / 1024} MB can be imported.` }); continue; }
        if (count >= MAX_IMPORTS) { toast({ kind: "error", title: `Up to ${MAX_IMPORTS} files per project`, body: "Remove a file in Layers to import another." }); break; }
        try {
          const bytes = await file.read();
          const parsed = parseFile(file.name, bytes);
          const hint = area?.center ?? mapRef.current?.viewArea()?.center ?? null;
          const g = guessCrs(parsed, hint, file.name);
          const meta: ImportMeta = { id: crypto.randomUUID().replace(/-/g, "").slice(0, 12), name: file.name, size: bytes.byteLength, crs: g.crs, reason: g.reason, units: (parsed.units ?? "m") as Units, visible: true, opacity: 1, hidden: parsed.layers.filter((l) => l.off).map((l) => l.name).slice(0, 1000), colors: {}, onDiagrams: true };
          fileBytes.current.set(meta.id, { name: file.name, bytes });
          setFileData((d) => ({ ...d, [meta.id]: parsed }));
          update((s) => ({ ...s, imports: [...s.imports, meta] }));
          count++;
          const out = toLngLat(parsed, g.crs, meta.units, area);
          if ("fc" in out && out.bbox) mapRef.current?.fitBox(out.bbox);
          const n = parsed.features.length;
          toast({ kind: n ? "success" : "info", title: n ? `Imported ${file.name}` : `${file.name} has no geometry`, body: n ? `${n.toLocaleString("en-US")} feature${n === 1 ? "" : "s"} in ${parsed.layers.length} layer${parsed.layers.length === 1 ? "" : "s"}. Check the coordinate system in Layers.` : undefined });
        } catch (e) {
          toast({ kind: "error", title: `${file.name} could not be imported`, body: e instanceof Error ? e.message : undefined });
        }
      }
    } finally { setImportBusy(false); }
  };
  const updateImport = (id: string, patch: Partial<ImportMeta>) => update((s) => ({ ...s, imports: s.imports.map((m) => (m.id === id ? { ...m, ...patch, id: m.id } : m)) }));
  const removeImport = (id: string) => {
    update((s) => ({ ...s, imports: s.imports.filter((m) => m.id !== id) }));
    fileBytes.current.delete(id);
    setFileData((d) => without(d, id));
  };
  // listed in the project but not here (still loading, or it could not be fetched)
  const pendingImports = settings.imports.filter((m) => !fileData[m.id]).map((m) => ({ id: m.id, name: m.name, status: fileStatus[m.id] ?? "The file is not loaded. Remove it and import it again." }));
  const zoomImport = (id: string) => { const b = bboxOf(id); if (b) mapRef.current?.fitBox(b); else toast({ kind: "error", title: "Choose a coordinate system that places the file first" }); };
  const areaFromImport = (id: string) => {
    const b = bboxOf(id);
    if (!b) { toast({ kind: "error", title: "Choose a coordinate system that places the file first" }); return; }
    const f = imports.find((x) => x.id === id);
    if (f && (f.crs.kind === "local-sw" || f.crs.kind === "local-center")) { toast({ kind: "info", title: "This file is placed from the area", body: "With a local coordinate system the file moves with the area. Choose WGS 84, UTM or an EPSG code to place it on the globe." }); return; }
    const a = clampArea(areaAround(b));
    setArea(a);
    mapRef.current?.fitArea(a);
    toast({ kind: "success", title: "Area set around the file", body: "Generate the preview to load terrain and map layers there." });
  };

  // --- parcel ------------------------------------------------------------------------------------
  const P = settings.parcel;
  const parcelProj = useMemo(() => {
    if (area) return new Projector(area);
    if (!P.ring) return null;
    const c: LngLat = [P.ring.reduce((s, q) => s + q[0], 0) / P.ring.length, P.ring.reduce((s, q) => s + q[1], 0) / P.ring.length];
    return new Projector({ center: c, width: 1, height: 1 });
  }, [area, P.ring]);
  const parcelLocal = useMemo(() => (P.ring && parcelProj ? P.ring.map(([x, y]) => parcelProj.toLocal(x, y) as [number, number]) : null), [P.ring, parcelProj]);
  const parcelOpts = useMemo(() => ({ setbacks: P.setbacks, kinds: P.kinds, rules: P.rules, levelHeight: settings.buildings.levelHeight }), [P.setbacks, P.kinds, P.rules, settings.buildings.levelHeight]);
  // geometry right away; streets, buildings and terrain from the engine once the preview is there
  const parcelGeometry = useMemo(() => (parcelLocal ? analyzeParcel(parcelLocal, parcelOpts) : null), [parcelLocal, parcelOpts]);
  const parcelOutside = !!(P.ring && (!area || !parcelLocal || parcelLocal.some(([x, y]) => Math.abs(x) > area.width / 2 || Math.abs(y) > area.height / 2)));
  const parcelKey = ready && parcelLocal && !parcelOutside ? JSON.stringify([dataKey, settings.layers, settings.buildings, parcelLocal, parcelOpts]) : null;
  const [parcelFull, setParcelFull] = useState<{ key: string; a: ParcelAnalysis } | null>(null);
  const parcelReq = useRef<string | null>(null);
  useEffect(() => {
    const eng = engine.current;
    if (!parcelKey || !eng || !parcelLocal || parcelFull?.key === parcelKey || parcelReq.current === parcelKey) return;
    const t = setTimeout(() => {
      parcelReq.current = parcelKey;
      eng.call({ type: "parcel", settings, ring: parcelLocal })
        .then((r) => { if (parcelReq.current === parcelKey) setParcelFull({ key: parcelKey, a: r.analysis }); })
        .catch(() => { /* the geometry-only analysis stays */ })
        .finally(() => { if (parcelReq.current === parcelKey) parcelReq.current = null; });
    }, 250);
    return () => clearTimeout(t);
  }, [parcelKey, parcelFull, parcelLocal, settings]);
  const parcel = parcelFull && parcelFull.key === parcelKey ? parcelFull.a : parcelGeometry;
  const mapParcel = useMemo<MapParcel | null>(() => {
    if (!parcel || !parcelProj || !P.ring) return null;
    const ll = (q: [number, number]) => parcelProj.toLngLat(q[0], q[1]);
    return {
      // the ring as the analysis numbers its sides (anticlockwise), so edits and side kinds line up
      ring: parcel.edges.map((e) => ll(e.a)),
      buildable: parcel.buildable.map((poly) => poly.map((r) => r.map(ll))),
      edges: parcel.edges.map((e) => ({ a: ll(e.a), b: ll(e.b), front: e.kind === "front", label: `${e.kind === "front" ? "Front · " : ""}${fmtLength(e.length, P.units)}` })),
    };
  }, [parcel, parcelProj, P.ring, P.units]);
  const parcelUndo = useRef<Pick<Settings["parcel"], "ring" | "kinds" | "source">[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const setParcelRing = (ring: LngLat[], source: string) => {
    update((s) => ({ ...s, parcel: { ...s.parcel, ring: ring.slice(0, 4000).map(([x, y]) => [x, y] as [number, number]), source, kinds: null } }));
    parcelUndo.current = []; setUndoCount(0);
    setMode("idle");
    setTab("parcel");
  };
  /** A corner moved, added or removed on the map: the side kinds set by hand follow their sides. */
  const editParcel = (ring: LngLat[], change: ParcelChange) => {
    if (ring.length < 3 || ring.length > 4000) return;
    parcelUndo.current = [...parcelUndo.current.slice(-49), { ring: P.ring, kinds: P.kinds, source: P.source }];
    setUndoCount(parcelUndo.current.length);
    update((s) => {
      let kinds = s.parcel.kinds ? [...s.parcel.kinds] : null;
      if (kinds && change.insert !== undefined) kinds.splice(change.insert, 0, kinds[(change.insert - 1 + kinds.length) % kinds.length]);
      if (kinds && change.remove !== undefined) kinds.splice(change.remove, 1);
      if (kinds && kinds.length !== ring.length) kinds = null;
      const was = s.parcel.source ?? "Drawn on the map";
      const source = (was.endsWith(" (edited)") ? was : `${was} (edited)`).slice(-200);
      return { ...s, parcel: { ...s.parcel, ring: ring.map(([x, y]) => [x, y] as [number, number]), kinds, source } };
    });
  };
  const undoParcel = useCallback(() => {
    const last = parcelUndo.current.pop();
    setUndoCount(parcelUndo.current.length);
    if (last) update((s) => ({ ...s, parcel: { ...s.parcel, ...last } }));
  }, [update]);
  // editing ends when the parcel is removed or another tab is opened
  useEffect(() => {
    if (mode === "edit-parcel" && (!P.ring || tab !== "parcel")) setMode("idle");
  }, [mode, P.ring, tab]);
  useEffect(() => {
    if (mode !== "edit-parcel") return;
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && (e.code === "KeyZ" || e.key.toLowerCase() === "z") && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); undoParcel(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [mode, undoParcel]);
  const parcelBox = (): [number, number, number, number] | null => (P.ring ? [Math.min(...P.ring.map((q) => q[0])), Math.min(...P.ring.map((q) => q[1])), Math.max(...P.ring.map((q) => q[0])), Math.max(...P.ring.map((q) => q[1]))] : null);

  // the imported files that are switched on for the diagrams, in local metres
  const overlay = useMemo(() => {
    const prims: DPrim[] = [];
    const legend: LegendItem[] = [];
    if (!area) return { prims, legend, key: "" };
    const p = new Projector(area);
    if (P.onDiagrams && parcel && P.ring) {
      prims.push({ t: "poly", rings: [P.ring.map(([x, y]) => p.toLocal(x, y))], stroke: "#e5532a", width: { mm: 0.6 } });
      for (const poly of parcel.buildable) prims.push({ t: "poly", rings: poly, stroke: "#2f9e44", width: { mm: 0.35 }, dash: [1.2, 0.8] });
      legend.push({ label: "Parcel", color: "#e5532a", kind: "line" });
      if (parcel.buildable.length && parcel.buildableArea < parcel.area - 0.5) legend.push({ label: "Buildable area (setbacks)", color: "#2f9e44", kind: "dash" });
    }
    const L = (pts: number[][]) => pts.map(([x, y]) => p.toLocal(x, y));
    for (const { f, out } of projectedImports) {
      if (!f.onDiagrams || !("fc" in out)) continue;
      const lines = new Map<string, [number, number][][]>();
      let first: string | null = null;
      for (const ft of out.fc.features) {
        const layer = ft.properties.layer;
        if (f.hidden.includes(layer) || ft.properties.text !== undefined) continue;
        const own = f.colors[layer] ?? ft.properties.color ?? "#d0632f";
        const c = own.toLowerCase() === "#ffffff" ? "#1f2328" : own;
        first ??= c;
        const g = ft.geometry;
        if (g.type === "Polygon") prims.push({ t: "poly", rings: g.coordinates.map((r) => L(r.slice(0, -1))), stroke: c, width: { mm: 0.45 } });
        else if (g.type === "LineString") { const arr = lines.get(c) ?? []; arr.push(L(g.coordinates)); lines.set(c, arr); }
        else { const [x, y] = p.toLocal(g.coordinates[0], g.coordinates[1]); prims.push({ t: "mark", x, y, color: c }); }
      }
      for (const [c, pts] of lines) prims.push({ t: "line", pts, stroke: c, width: { mm: 0.35 } });
      if (first) legend.push({ label: f.name.replace(/\.[^.]+$/, ""), color: first, kind: "line" });
    }
    const key = JSON.stringify([areaKey, projectedImports.filter((x) => x.f.onDiagrams).map(({ f }) => [f.id, f.hidden, f.colors, f.crs, f.units]), P.onDiagrams ? [P.ring, parcel?.buildableArea] : null]);
    return { prims, legend, key };
  }, [projectedImports, area, areaKey, P.onDiagrams, P.ring, parcel]);
  const withOverlay = useCallback((d: Diagram): Diagram => (d.kind === "sketch" || !overlay.legend.length ? d : { ...d, legend: [...d.legend, ...overlay.legend] }), [overlay]);

  // --- site analysis -----------------------------------------------------------------------------
  const AN = settings.analysis;
  const maxR = area ? maxRadius(area.width, area.height) : 100;
  const radius = area ? Math.min(maxR, AN.radius ?? defaultRadius(area.width, area.height)) : 100;
  const nextYear = useMemo(() => (tz ? seasonDates(localParts(openedAt, tz).y + 1, tz) : null), [tz, openedAt]);
  const shadowDate: IsoDate | null = AN.shadowDate ?? (seasons && nextYear && todayLocal ? upcoming([seasons.march, seasons.june, seasons.september, seasons.december, nextYear.march], todayLocal) : null);
  // wind records for the site, fetched once per place when a wind rose is wanted
  const windAt = area ? `${area.center[1].toFixed(1)},${area.center[0].toFixed(1)}` : null;
  const [windData, setWindData] = useState<{ at: string; climate: WindClimate | null; error: string | null } | null>(null);
  const windFlight = useRef<{ at: string; p: Promise<WindClimate | null> } | null>(null);
  const climate = windData && windData.at === windAt ? windData.climate : null;
  const loadWind = useCallback((): Promise<WindClimate | null> => {
    if (!area || !windAt) return Promise.resolve(null);
    if (windFlight.current?.at === windAt) return windFlight.current.p;
    const at = windAt;
    const p = api<{ climate: WindClimate }>(`/api/wind?lat=${area.center[1].toFixed(4)}&lng=${area.center[0].toFixed(4)}`)
      .then((r) => { setWindData({ at, climate: r.climate, error: null }); return r.climate; })
      .catch((e) => { setWindData({ at, climate: null, error: e instanceof Error ? e.message : "Wind records are unavailable." }); if (windFlight.current?.at === at) windFlight.current = null; return null; });
    windFlight.current = { at, p };
    return p;
  }, [area, windAt]);
  const wantWind = tab === "analysis" && ready && (AN.kind === "wind" || (AN.scope === "all" && AN.sheetKinds.includes("wind")));
  useEffect(() => { if (wantWind && windAt && windData?.at !== windAt) void loadWind(); }, [wantWind, windAt, windData, loadWind]);
  const windStatus = !windAt || !wantWind ? null : climate ? { status: "ready" as const, text: `Records for ${climate.years[0]}–${climate.years[1]} near ${climate.lat.toFixed(1)}°, ${climate.lng.toFixed(1)}°.` }
    : windData?.at === windAt && windData.error ? { status: "error" as const, text: windData.error } : { status: "loading" as const, text: "Loading wind records…" };
  const diagramOpts = useMemo<DiagramOptions>(() => ({
    radius, shape: AN.shape, walkSpeed: AN.walkSpeed, walkMinutes: AN.walkMinutes ?? autoWalkMinutes(radius, AN.walkSpeed),
    suns: area && tz && shadowDate ? shadowSuns(shadowDate, AN.shadowTime, AN.shadowExtra, area.center[1], area.center[0], tz) : [],
    when: shadowDate ? whenLabel(shadowDate) : undefined,
    sunHours: shadowDate ? {
      dates: periodDates(AN.sunPeriod, shadowDate),
      label: AN.sunPeriod === "day" ? whenLabel(shadowDate) : `${SUN_PERIOD_NAMES[AN.sunPeriod]} ${shadowDate.slice(0, 4)}`,
      min: AN.sunMin, trees: AN.sunTrees,
    } : null,
    wind: climate ? { climate, season: AN.windSeason } : null,
  }), [radius, AN.shape, AN.walkSpeed, AN.walkMinutes, AN.shadowTime, AN.shadowExtra, AN.sunPeriod, AN.sunMin, AN.sunTrees, area, tz, shadowDate, climate, AN.windSeason]);
  const sceneKey = ready ? JSON.stringify([dataKey, settings.layers, settings.contours, settings.buildings]) : null;
  const diagKey = sceneKey ? JSON.stringify([sceneKey, AN.kind, { ...diagramOpts, wind: climate ? [windAt, AN.windSeason] : null }]) : null;
  const sketchModelKey = sceneKey && AN.kind === "sketch" ? JSON.stringify([sceneKey, settings.terrain, radius, AN.shape]) : null;
  const sketchKey = sketchModelKey ? `${sketchModelKey}|${AN.sketchView}` : null;
  const cardKey = diagKey ? JSON.stringify([diagKey, sketchKey, AN.paper, name, placeName, overlay.key]) : null;
  const siteInfo = useMemo(() => ({
    site: [name.trim() && name.trim() !== "Untitled site" ? name.trim() : null, placeName].filter(Boolean).join(" — ") || "Site",
    lat: area?.center[1] ?? 0, lng: area?.center[0] ?? 0,
  }), [name, placeName, area]);
  const circle = useMemo(() => {
    if (tab !== "analysis" || !area) return null;
    const p = new Projector(area);
    if (AN.shape === "square") return ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([x, y]) => p.toLngLat(x * radius, y * radius));
    return Array.from({ length: 129 }, (_, i) => p.toLngLat(radius * Math.cos((i / 128) * 2 * Math.PI), radius * Math.sin((i / 128) * 2 * Math.PI)));
  }, [tab, area, radius, AN.shape]);
  const frameText = AN.shape === "square" ? `square ${(2 * radius).toLocaleString("en-US")} × ${(2 * radius).toLocaleString("en-US")} m` : `radius ${radius.toLocaleString("en-US")} m`;
  const withNote = useCallback((d: Diagram): Diagram => (d.kind === "sketch" ? { ...d, note: `Seen from the ${VIEW_NAME[AN.sketchView]}, 35° above the horizon. ${d.note}` } : d), [AN.sketchView]);

  // the diagram for the preview, a moment after the last change
  const diagReq = useRef<string | null>(null);
  useEffect(() => {
    const eng = engine.current;
    if (tab !== "analysis" || !diagKey || !eng || diagram?.key === diagKey || diagReq.current === diagKey) return;
    const t = setTimeout(() => {
      diagReq.current = diagKey;
      eng.call({ type: "diagram", settings, kind: AN.kind, options: diagramOpts })
        .then((r) => { if (diagReq.current === diagKey) setDiagram({ key: diagKey, d: r.diagram }); })
        .catch((e) => { if (diagReq.current === diagKey) toast({ kind: "error", title: "The diagram could not be drawn", body: e instanceof Error ? e.message : undefined }); })
        .finally(() => { if (diagReq.current === diagKey) diagReq.current = null; });
    }, 200);
    return () => clearTimeout(t);
  }, [tab, diagKey, diagram, settings, AN.kind, diagramOpts, toast]);
  // the 3D sketch: the model inside the circle, then a picture of it
  const sketchReq = useRef<string | null>(null);
  useEffect(() => {
    const eng = engine.current;
    if (tab !== "analysis" || !sketchModelKey || !eng || sketchModel?.key === sketchModelKey || sketchReq.current === sketchModelKey) return;
    const t = setTimeout(() => {
      sketchReq.current = sketchModelKey;
      eng.call({ type: "sketchModel", settings, radius, square: AN.shape === "square" })
        .then((r) => { if (sketchReq.current === sketchModelKey) setSketchModel({ key: sketchModelKey, model: r.model }); })
        .catch((e) => { if (sketchReq.current === sketchModelKey) toast({ kind: "error", title: "The 3D sketch could not be built", body: e instanceof Error ? e.message : undefined }); })
        .finally(() => { if (sketchReq.current === sketchModelKey) sketchReq.current = null; });
    }, 250);
    return () => clearTimeout(t);
  }, [tab, sketchModelKey, sketchModel, settings, radius, AN.shape, toast]);
  useEffect(() => {
    if (tab !== "analysis" || !sketchKey || !sketchModel || sketchModel.key !== sketchModelKey || sketch?.key === sketchKey) return;
    let live = true;
    void (async () => {
      const [{ sketchCanvas }, { canvasPng }] = await Promise.all([import("./analysis/sketch"), import("@/lib/client/paper")]);
      if (!live) return;
      const png = await canvasPng(sketchCanvas(sketchModel.model, AN.sketchView, 1400, AN.shape === "square"));
      if (live) setSketch({ key: sketchKey, png });
    })().catch((e) => { if (live) toast({ kind: "error", title: "The 3D sketch could not be drawn", body: e instanceof Error ? e.message : undefined }); });
    return () => { live = false; };
  }, [tab, sketchKey, sketchModelKey, sketchModel, sketch, AN.sketchView, AN.shape, toast]);
  // the card itself, drawn as the export will be
  useEffect(() => {
    if (tab !== "analysis" || !cardKey || !diagram || diagram.key !== diagKey || cardUrl?.key === cardKey) return;
    if (sketchKey && sketch?.key !== sketchKey) return;
    let live = true;
    void import("./analysis/card").then(({ cardPage, pageSvg }) => {
      if (!live) return;
      const page = cardPage(withOverlay(withNote(diagram.d)), siteInfo, AN.paper, sketchKey ? sketch!.png : null, overlay.prims);
      const url = URL.createObjectURL(new Blob([pageSvg(page)], { type: "image/svg+xml" }));
      setCardUrl((old) => { if (old) URL.revokeObjectURL(old.url); return { key: cardKey, url }; });
    });
    return () => { live = false; };
  }, [tab, cardKey, diagKey, diagram, sketchKey, sketch, cardUrl, siteInfo, AN.paper, withNote, withOverlay, overlay]);

  const downloadAnalysis = async (save = false) => {
    const eng = engine.current;
    if (!eng || !ready || !area || analysisBusy) return;
    setAnalysisBusy(true);
    if (save) setSavingExport("analysis");
    try {
      const card = await import("./analysis/card");
      const kinds = AN.scope === "all" ? DIAGRAM_KINDS.filter((k) => AN.sheetKinds.includes(k)) : [AN.kind];
      let opts = diagramOpts;
      if (kinds.includes("wind") && !opts.wind) {
        setAnalysisProgress("Loading wind records…");
        const c = await loadWind();
        if (c) opts = { ...opts, wind: { climate: c, season: AN.windSeason } };
      }
      const ds: Diagram[] = [];
      for (const [i, k] of kinds.entries()) {
        setAnalysisProgress(kinds.length > 1 ? `Drawing ${i + 1} of ${kinds.length}…` : "Drawing…");
        ds.push(withNote((await eng.call({ type: "diagram", settings, kind: k, options: opts })).diagram));
      }
      let png: Uint8Array | null = null;
      if (kinds.includes("sketch")) {
        setAnalysisProgress("Drawing the 3D sketch…");
        const key = JSON.stringify([sceneKey, settings.terrain, radius, AN.shape]);
        const model = sketchModel?.key === key ? sketchModel.model : (await eng.call({ type: "sketchModel", settings, radius, square: AN.shape === "square" })).model;
        const [{ sketchCanvas }, { canvasPng }] = await Promise.all([import("./analysis/sketch"), import("@/lib/client/paper")]);
        png = await canvasPng(sketchCanvas(model, AN.sketchView, 2400, AN.shape === "square"));
      }
      setAnalysisProgress("Writing files…");
      const notes = ds.filter((d) => ["heights", "use", "age", "walk", "noise", "shadow", "sunhours", "wind", "slope"].includes(d.kind)).map((d) => `${d.title}: ${d.note}`);
      if (figures?.key === figuresKey) {
        const F = figures.f;
        notes.unshift(`Site figures: ${Math.round(F.frameArea).toLocaleString("en-US")} m² frame, ${F.buildings} buildings, coverage ${(F.coverage * 100).toFixed(1)} %, floor area ratio ${F.far.toFixed(2)} (estimated; ${Math.round(F.mappedShare * 100)} % of heights mapped), green ${(F.greenShare * 100).toFixed(1)} %.`);
      }
      const page = AN.scope === "all" ? card.sheetPage(ds.map(withOverlay), siteInfo, AN.paper, png, notes, overlay.prims) : card.cardPage(withOverlay(ds[0]), siteInfo, AN.paper, png, overlay.prims);
      const title = name.trim() || "Untitled site";
      const { slug } = await import("@/lib/client/paper");
      const f = await card.writePage(page, `${slug(title)}_${AN.scope === "all" ? "site-analysis" : AN.kind}`, `${title} - site analysis`, AN.formats);
      if (save) { await keepFile(f, "analysis", AN.formats.map((x) => `analysis-${x}`), AN.scope === "all" ? `${kinds.length} diagrams · ${AN.paper}` : `${AN.kind} · ${AN.paper}`); return; }
      downloadBlob(f.name, f.data as BlobPart, f.mime);
      logExport(AN.formats.map((x) => `analysis-${x}`), f.name, f.data.byteLength);
    } catch (e) {
      toast({ kind: "error", title: "The analysis sheet could not be drawn", body: e instanceof Error ? e.message : undefined });
    } finally { setAnalysisBusy(false); setAnalysisProgress(null); setSavingExport(null); }
  };
  const cardFresh = !!cardUrl && cardUrl.key === cardKey;
  // site figures inside the frame
  const figuresKey = sceneKey ? JSON.stringify([sceneKey, radius, AN.shape]) : null;
  const [figures, setFigures] = useState<{ key: string; f: SiteFigures } | null>(null);
  const figReq = useRef<string | null>(null);
  useEffect(() => {
    const eng = engine.current;
    if (tab !== "analysis" || !figuresKey || !eng || figures?.key === figuresKey || figReq.current === figuresKey) return;
    const t = setTimeout(() => {
      figReq.current = figuresKey;
      eng.call({ type: "figures", settings, radius, square: AN.shape === "square" })
        .then((r) => { if (figReq.current === figuresKey) setFigures({ key: figuresKey, f: r.figures }); })
        .catch(() => { /* the panel keeps saying it is working them out */ })
        .finally(() => { if (figReq.current === figuresKey) figReq.current = null; });
    }, 300);
    return () => clearTimeout(t);
  }, [tab, figuresKey, figures, settings, radius, AN.shape]);

  // --- site plan ---------------------------------------------------------------------------------
  const PL = settings.plan;
  const [planTool, setPlanTool] = useState<PlanTool>("select");
  const [planSel, setPlanSel] = useState<string[]>([]);
  // the plan's 0,0: kept once something is drawn; until then the area centre (or the parcel)
  const parcelCenter: LngLat | null = P.ring ? [P.ring.reduce((t, q) => t + q[0], 0) / P.ring.length, P.ring.reduce((t, q) => t + q[1], 0) / P.ring.length] : null;
  const planOrigin: LngLat | null = PL.origin ?? area?.center ?? parcelCenter;
  const originKey = planOrigin ? `${planOrigin[0]},${planOrigin[1]}` : null;
  const planProj = useMemo(() => (originKey ? new Projector({ center: originKey.split(",").map(Number) as LngLat, width: 100, height: 100 }) : null), [originKey]);
  const planNow = useRef(PL);
  const originNow = useRef(planOrigin);
  useEffect(() => { planNow.current = PL; originNow.current = planOrigin; });
  const planHist = useRef<{ past: Plan[]; future: Plan[]; key: string | null; at: number }>({ past: [], future: [], key: null, at: 0 });
  const [planHistSize, setPlanHistSize] = useState({ past: 0, future: 0 });
  const syncHist = () => setPlanHistSize({ past: planHist.current.past.length, future: planHist.current.future.length });
  /** A drawing step: kept for undo; quick repeats with the same key (a slider) are one step. */
  const commitPlan = useCallback((next: Plan, key?: string) => {
    const h = planHist.current, now = Date.now(), cur = planNow.current;
    if (!(key && key === h.key && now - h.at < 1500)) h.past = [...h.past.slice(-99), cur];
    h.future = []; h.key = key ?? null; h.at = now;
    // pictures no element uses any more leave the plan (their bytes stay in memory for undo)
    const used = new Set(next.elements.flatMap((e) => (e.asset ? [e.asset] : [])));
    const plan: Plan = { ...next, origin: next.origin ?? originNow.current, assets: next.assets.filter((a) => used.has(a.id)) };
    planNow.current = plan;
    update((s) => ({ ...s, plan }));
    setPlanHistSize({ past: h.past.length, future: 0 });
  }, [update]);
  const prefsPlan = useCallback((patch: Partial<Plan>) => {
    const plan = { ...planNow.current, ...patch };
    planNow.current = plan;
    update((s) => ({ ...s, plan }));
  }, [update]);
  const stepPlan = useCallback((back: boolean) => {
    const h = planHist.current;
    const to = back ? h.past.pop() : h.future.pop();
    if (!to) return;
    (back ? h.future : h.past).push(planNow.current);
    h.key = null;
    planNow.current = to;
    update((s) => ({ ...s, plan: to }));
    setPlanSel((sel) => sel.filter((id) => to.elements.some((e) => e.id === id)));
    syncHist();
  }, [update]);
  const planClip = useRef<PlanElement[]>([]);
  const planActions = useMemo(() => {
    const usable = (pl: Plan) => new Set(pl.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
    const chosen = () => { const pl = planNow.current, ok = usable(pl), ids = new Set(planSel); return pl.elements.filter((e) => ids.has(e.id) && ok.has(e.layer) && !e.locked); };
    // copies land a little down and to the right, by about a twentieth of their size
    const offsetFor = (els: PlanElement[]) => { const b = unionBox(els.map(elementBox)); const d = b ? Math.max(0.5, Math.hypot(b[2] - b[0], b[3] - b[1]) / 20) : 1; const k = [0.5, 1, 2, 5, 10, 20, 50].find((v) => v >= d) ?? 50; return k; };
    const clones = (els: PlanElement[], d: number, pl: Plan) => {
      const ok = usable(pl);
      // copies of a group make a new group of their own
      const groups = new Map<string, string>();
      return els.map((e) => ({ ...moveElement(e, d, -d), id: newId(), layer: ok.has(e.layer) ? e.layer : pl.active, group: e.group ? groups.get(e.group) ?? (groups.set(e.group, newId("g")), groups.get(e.group)) : undefined }));
    };
    return {
      remove: () => { const pl = planNow.current, gone = new Set(chosen().map((e) => e.id)); if (!gone.size) return; commitPlan({ ...pl, elements: pl.elements.filter((e) => !gone.has(e.id)) }); setPlanSel([]); },
      duplicate: () => { const pl = planNow.current, els = chosen(); if (!els.length || pl.elements.length + els.length > MAX_PLAN_ELEMENTS) return; const c = clones(els, offsetFor(els), pl); commitPlan({ ...pl, elements: [...pl.elements, ...c] }); setPlanSel(c.map((e) => e.id)); },
      copy: () => { planClip.current = chosen(); },
      paste: () => { const pl = planNow.current, els = planClip.current; if (!els.length || pl.elements.length + els.length > MAX_PLAN_ELEMENTS) return; const c = clones(els, offsetFor(els), pl); commitPlan({ ...pl, elements: [...pl.elements, ...c] }); setPlanSel(c.map((e) => e.id)); },
      selectAll: () => { const pl = planNow.current, ok = usable(pl); setPlanSel(pl.elements.filter((e) => ok.has(e.layer) && !e.locked).map((e) => e.id)); },
      nudge: (dx: number, dy: number) => { const pl = planNow.current, ids = new Set(chosen().map((e) => e.id)); if (!ids.size) return; commitPlan({ ...pl, elements: pl.elements.map((e) => (ids.has(e.id) ? moveElement(e, dx, dy) : e)) }, `nudge:${[...ids].join(",")}`); },
    };
  }, [planSel, commitPlan]);

  // the plan's cleared areas, as a value that only changes when they do (the surroundings are rebuilt then)
  const clearSpec = useMemo(() => {
    const vis = new Set(PL.layers.filter((l) => l.visible).map((l) => l.id));
    return JSON.stringify(PL.elements.filter((e) => e.kind === "clear" && vis.has(e.layer)).map((e) => ({ pts: e.pts, clears: e.clears ?? "trees" })));
  }, [PL.elements, PL.layers]);
  // the site under the plan, in plan metres
  const planUnderlay = useMemo<Underlay>(() => {
    const none: Underlay = { groups: [], texts: [], points: null, edges: [], fit: null, scene: null, extras: { parcel: null, buildable: [], files: [] } };
    if ((tab !== "plan" && tab !== "massing") || !planProj) return none;
    const L = (c: number[]): XY => planProj.toLocal(c[0], c[1]);
    const zones = (JSON.parse(clearSpec) as { pts: [number, number][]; clears: "trees" | "buildings" | "all" }[])
      .map((z, i) => ({ id: `z${i}`, layer: "z", kind: "clear" as const, pts: z.pts, clears: z.clears, stroke: null, width: 0, dash: "solid" as const, fill: null, fillOpacity: 1, opacity: 1 }));
    const clr = clearing(zones, new Set(["z"]));
    const groups: UnderlayGroup[] = [];
    const snaps: { p: XY; kind: SnapKind }[] = [];
    const edges: [XY, XY][] = [];
    const ringOf = (r: number[][]) => { const out = r.map(L); const a = out[0], b = out[out.length - 1]; if (out.length > 1 && a[0] === b[0] && a[1] === b[1]) out.pop(); return out; };
    const addEdges = (r: XY[], close: boolean) => { for (let i = 0; i + 1 < r.length; i++) edges.push([r[i], r[i + 1]]); if (close && r.length > 2) edges.push([r[r.length - 1], r[0]]); };
    const pv = ready || stale ? preview : null;
    let scene: PresentScene | null = null;
    if (pv && PL.show.context) {
      scene = { areas: [], roads: [], paths: [], rails: [], rivers: [], buildings: [], trees: [] };
      for (const a of pv.areas) if (a.geometry.type === "Polygon") scene.areas.push({ rings: a.geometry.coordinates.map(ringOf), kind: a.properties.kind === "water" ? "water" : ["forest", "wood", "scrub"].includes(String(a.properties.cls)) ? "wood" : "green" });
      for (const b of pv.buildings) {
        if (b.geometry.type !== "Polygon") continue;
        const rings = b.geometry.coordinates.map(ringOf);
        if (clr.count && rings[0]?.length && clr.building(ringCenter(rings[0]))) continue;
        scene.buildings.push({ rings, h: Math.max(2, Number(b.properties.height) || 7) });
      }
      for (const t of pv.trees.slice(0, 20_000)) {
        if (t.geometry.type !== "Point") continue;
        const p = L(t.geometry.coordinates);
        if (clr.count && clr.tree(p)) continue;
        const h = Math.max(3, Number(t.properties.height) || 8);
        scene.trees.push({ p, r: Math.min(8, Math.max(1.5, h * 0.32)), h });
      }
    }
    if (pv && PL.show.context) {
      const water: XY[][] = [], green: XY[][] = [];
      for (const a of pv.areas) if (a.geometry.type === "Polygon") (a.properties.kind === "water" ? water : green).push(...a.geometry.coordinates.map(ringOf));
      groups.push({ key: "green", rings: green, closed: true, fill: "#e8f0e0" }, { key: "water", rings: water, closed: true, fill: "#dce9f4" });
      const roads = new Map<number, XY[][]>(), paths: XY[][] = [], rails: XY[][] = [], rivers: XY[][] = [];
      for (const l of pv.lines) {
        if (l.geometry.type !== "LineString" || l.properties.tunnel) continue;
        const pts = l.geometry.coordinates.map(L), cls = String(l.properties.cls);
        if (l.properties.kind === "railway") rails.push(pts);
        else if (l.properties.kind === "waterway") rivers.push(pts);
        else if (["footway", "path", "cycleway", "steps", "pedestrian", "track", "bridleway", "corridor"].includes(cls)) paths.push(pts);
        else { const w = BRIDGE_WIDTH[cls] ?? 6; roads.set(w, [...(roads.get(w) ?? []), pts]); }
      }
      for (const [w, rings] of roads) groups.push({ key: `road-${w}`, rings, closed: false, stroke: "#e6e7e9", m: w });
      if (scene) {
        for (const [w, rings] of roads) for (const pts of rings) scene.roads.push({ pts, w });
        scene.paths = paths; scene.rails = rails;
        scene.rivers = rivers.map((pts) => ({ pts, w: 4 }));
      }
      groups.push({ key: "paths", rings: paths, closed: false, stroke: "#c3c7cc", px: 0.9, dash: [3, 3] }, { key: "rail", rings: rails, closed: false, stroke: "#9aa0a8", px: 1.2, dash: [8, 4] }, { key: "rivers", rings: rivers, closed: false, stroke: "#b5d1ea", px: 2 });
      const blds: XY[][] = [];
      for (const b of pv.buildings) {
        if (b.geometry.type !== "Polygon") continue;
        const rings = b.geometry.coordinates.map(ringOf);
        if (clr.count && rings[0]?.length && clr.building(ringCenter(rings[0]))) continue;
        blds.push(...rings);
        for (const r of rings) { for (const p of r) snaps.push({ p, kind: "point" }); addEdges(r, true); }
      }
      groups.push({ key: "buildings", rings: blds, closed: true, fill: "#dcdee1", stroke: "#a9adb3", px: 0.8 });
    }
    if (pv && PL.show.contours) {
      const minor: XY[][] = [], major: XY[][] = [];
      for (const c of pv.contours) if (c.geometry.type === "LineString") (c.properties.index ? major : minor).push(c.geometry.coordinates.map(L));
      groups.push({ key: "contours", rings: minor, closed: false, stroke: "#dcc6ae", px: 0.7 }, { key: "contours-index", rings: major, closed: false, stroke: "#c9a882", px: 1.1 });
    }
    if (PL.show.parcel && mapParcel) {
      const ring = mapParcel.ring.map(L);
      groups.push({ key: "buildable", rings: mapParcel.buildable.flatMap((poly) => poly.map((r) => r.map(L))), closed: true, stroke: "#2f9e44", px: 1.2, dash: [6, 4] });
      groups.push({ key: "parcel", rings: [ring], closed: true, stroke: "#e5532a", px: 2 });
      for (const p of ring) snaps.push({ p, kind: "point" });
      addEdges(ring, true);
    }
    const texts: Underlay["texts"] = [];
    if (PL.show.files) {
      for (const { f, out } of projectedImports) {
        if (!("fc" in out) || !f.visible || PL.hiddenFiles.includes(f.id)) continue;
        const byColor = new Map<string, { lines: XY[][]; polys: XY[][]; dots: XY[][] }>();
        for (const ft of out.fc.features) {
          const layer = ft.properties.layer;
          if (f.hidden.includes(layer)) continue;
          const own = f.colors[layer] ?? ft.properties.color ?? "#d0632f";
          const c = own.toLowerCase() === "#ffffff" ? "#1f2328" : own;
          const g = ft.geometry;
          if (ft.properties.text !== undefined && g.type === "Point") { texts.push({ at: L(g.coordinates), text: String(ft.properties.text), size: Number(ft.properties.h ?? 1), angle: Number(ft.properties.rot ?? 0), color: c }); continue; }
          const bucket = byColor.get(c) ?? { lines: [], polys: [], dots: [] };
          byColor.set(c, bucket);
          if (g.type === "Polygon") { const rings = g.coordinates.map(ringOf); bucket.polys.push(...rings); for (const r of rings) { if (snaps.length < 200_000) for (const p of r) snaps.push({ p, kind: "point" }); if (edges.length < 150_000) addEdges(r, true); } }
          else if (g.type === "LineString") { const r = g.coordinates.map(L); bucket.lines.push(r); if (snaps.length < 200_000) for (const p of r) snaps.push({ p, kind: "point" }); if (edges.length < 150_000) addEdges(r, false); }
          else { const [x, y] = L(g.coordinates); bucket.dots.push([[x - 0.25, y], [x + 0.25, y]], [[x, y - 0.25], [x, y + 0.25]]); snaps.push({ p: [x, y], kind: "point" }); }
        }
        for (const [c, b] of byColor) {
          groups.push({ key: `f-${f.id}-${c}-p`, rings: b.polys, closed: true, stroke: c, px: 1, alpha: f.opacity });
          groups.push({ key: `f-${f.id}-${c}-l`, rings: [...b.lines, ...b.dots], closed: false, stroke: c, px: 1, alpha: f.opacity });
        }
      }
    }
    let fit: PlanBox | null = null;
    if (mapParcel) { const r = mapParcel.ring.map(L); fit = [Math.min(...r.map((q) => q[0])), Math.min(...r.map((q) => q[1])), Math.max(...r.map((q) => q[0])), Math.max(...r.map((q) => q[1]))]; }
    else if (area) { const r = new Projector(area).cornersLngLat().map(L); fit = [Math.min(...r.map((q) => q[0])), Math.min(...r.map((q) => q[1])), Math.max(...r.map((q) => q[0])), Math.max(...r.map((q) => q[1]))]; }
    const fileGroups = groups.filter((x) => x.key.startsWith("f-"));
    const extras = {
      parcel: PL.show.parcel && mapParcel ? mapParcel.ring.map(L) : null,
      buildable: PL.show.parcel && mapParcel ? mapParcel.buildable.flatMap((poly) => poly.map((r) => r.map(L))) : [],
      files: fileGroups,
    };
    return { groups, texts, points: snaps.length ? new PointIndex(snaps) : null, edges, fit, scene, extras };
  }, [tab, planProj, ready, stale, preview, PL.show, PL.hiddenFiles, mapParcel, projectedImports, area, clearSpec]);

  const [planExporting, setPlanExporting] = useState(false);
  const [planImport, setPlanImport] = useState<null | { files: File[]; at: { center: XY; width: number } }>(null);
  const [planFocus, setPlanFocus] = useState<null | { box: PlanBox; n: number }>(null);
  const onPlanImported = (r: PlanImportResult) => {
    setPlanImport(null);
    for (const a of r.assets) {
      assetBytes.current.set(a.asset.id, { name: a.asset.name, bytes: a.bytes, mime: a.asset.mime });
      planImages.set(a.asset.id, a.bitmap);
    }
    if (r.assets.length) setImagesVersion((v) => v + 1);
    if (!r.elements.length) { if (r.messages.length) toast({ kind: "info", title: "Nothing was imported", body: r.messages.join(" ") }); return; }
    const pl = planNow.current;
    commitPlan({ ...pl, layers: [...pl.layers, ...r.layers], elements: [...pl.elements, ...r.elements], assets: [...pl.assets, ...r.assets.map((a) => a.asset)] });
    setPlanSel(r.elements.length <= 500 ? r.elements.map((e) => e.id) : []);
    if (r.focus) setPlanFocus((f) => ({ box: r.focus!, n: (f?.n ?? 0) + 1 }));
    if (r.parcel) {
      const ring = r.parcel.ring.slice(0, 4000).map(([x, y]) => [x, y] as [number, number]), source = r.parcel.source.slice(0, 200);
      update((st) => ({ ...st, parcel: { ...st.parcel, ring, source, kinds: null } }));
      parcelUndo.current = []; setUndoCount(0);
    }
    if (r.moveArea) {
      // the drawing is somewhere else: the site area follows it, with room around it
      const m = r.moveArea, side = Math.max(250, Math.ceil(Math.max(m.width, m.height) * 1.6 / 50) * 50);
      const a = clampArea({ center: m.center, width: Math.max(side, area?.width ?? 0), height: Math.max(side, area?.height ?? 0) });
      setArea(a); mapRef.current?.fitArea(a);
      toast({ kind: "info", title: "Site area moved to the drawing", body: "Regenerate the preview to load the streets, buildings and terrain around it." });
    }
    toast({ kind: "success", title: r.assets.length && r.elements.length === r.assets.length ? "Placed in the plan" : "Imported into the plan", body: r.messages.join(" ") });
  };
  const exportPlan = async (save = false) => {
    if (planExporting) return;
    setPlanExporting(true);
    if (save) setSavingExport("plan");
    try {
      const { renderPlanSheet } = await import("./plan/export");
      const f = await renderPlanSheet({
        plan: planNow.current, groups: planUnderlay.groups, texts: planUnderlay.texts, scene: planUnderlay.scene, extras: planUnderlay.extras, fit: planUnderlay.fit,
        assets: (id) => { const b = assetBytes.current.get(id); return b ? { data: b.bytes, mime: b.mime, bitmap: planImages.get(id) } : null; },
        origin: originNow.current,
        title: name.trim() && name.trim() !== "Untitled site" ? name.trim() : "Site plan", site: siteInfo.site, crs: planCrsNote(originNow.current), osm: !!planUnderlay.scene || planUnderlay.groups.some((g) => !g.key.startsWith("f-") && g.key !== "parcel" && g.key !== "buildable"),
      });
      if (save) { await keepFile(f, "plan", [`plan-${planNow.current.sheet.format}`], `1:${f.scale.toLocaleString("en-US")} · ${planNow.current.sheet.paper}`); return; }
      downloadBlob(f.name, f.data as BlobPart, f.mime);
      logExport([`plan-${planNow.current.sheet.format}`], f.name, f.data.byteLength);
      const sh = planNow.current.sheet;
      if (sh.format === "dxf") { toast({ kind: "success", title: "Plan downloaded as DXF", body: `${f.crs ?? ""}. One CAD layer per plan layer; fills are outlines and pictures are left out.` }); return; }
      const res = f.dpi == null ? "vector" : `${f.dpi} dpi${f.dpiCapped ? ` (the most this browser can draw at ${sh.paper}; ${sh.dpi} was asked)` : ""}`;
      toast({ kind: f.fits && !f.dpiCapped ? "success" : "info", title: "Plan downloaded", body: `Scale 1:${f.scale.toLocaleString("en-US")} at ${sh.paper}, ${res}.${f.fits ? "" : " The drawing is larger than the frame at this scale, so its edges are cut off."}` });
    } catch (e) {
      toast({ kind: "error", title: "The plan could not be drawn", body: e instanceof Error ? e.message : undefined });
    } finally { setPlanExporting(false); setSavingExport(null); }
  };

  /** An imported file copied into the plan: one editable layer per file layer, in the file's colours. */
  const copyFileToPlan = (id: string) => {
    const hit = projectedImports.find((x) => x.f.id === id);
    if (!hit || !("fc" in hit.out) || !planProj) return;
    const { f } = hit, pl = planNow.current;
    const L = (c: number[]): XY => roundPt(planProj.toLocal(c[0], c[1]));
    const base = f.name.replace(/\.[^.]+$/, "");
    const layers = new Map<string, PlanLayer>();
    const elements: PlanElement[] = [];
    let points = planPoints(pl), cut = false;
    const room = (n: number) => { if (pl.elements.length + elements.length >= MAX_PLAN_ELEMENTS || points + n > MAX_PLAN_POINTS) { cut = true; return false; } points += n; return true; };
    const style = (c: string) => ({ stroke: c, width: 0.25, dash: "solid" as const, fill: null, fillOpacity: 0.35, opacity: 1 });
    for (const ft of hit.out.fc.features) {
      const name = ft.properties.layer;
      if (f.hidden.includes(name)) continue;
      const own = f.colors[name] ?? ft.properties.color ?? "#d0632f";
      const c = own.toLowerCase() === "#ffffff" ? "#1f2328" : own;
      let layer = layers.get(name);
      if (!layer) { layer = { id: newId("l"), name: `${base} · ${name}`.slice(0, 80), visible: true, locked: false, opacity: 1, color: c }; layers.set(name, layer); }
      const g = ft.geometry;
      if (g.type === "Point") {
        if (!room(1)) break;
        if (ft.properties.text !== undefined) elements.push({ id: newId(), layer: layer.id, kind: "text", pts: [L(g.coordinates)], text: String(ft.properties.text).slice(0, 500) || "·", size: Math.max(0.01, Math.min(1000, Number(ft.properties.h ?? 1))), angle: Math.max(-360, Math.min(360, Number(ft.properties.rot ?? 0))), ...style(c), stroke: null, width: 0, fill: c, fillOpacity: 1 });
        else elements.push({ id: newId(), layer: layer.id, kind: "circle", pts: [L(g.coordinates)], r: 0.15, ...style(c) });
      } else if (g.type === "LineString") {
        const pts = g.coordinates.map(L);
        for (let i = 0; i < pts.length - 1; i += MAX_ELEMENT_POINTS - 1) {
          const part = pts.slice(i, i + MAX_ELEMENT_POINTS);
          if (part.length < 2 || !room(part.length)) break;
          elements.push({ id: newId(), layer: layer.id, kind: "polyline", pts: part, ...style(c) });
        }
      } else {
        for (const r of g.coordinates) {
          const pts = r.slice(0, -1).map(L).slice(0, MAX_ELEMENT_POINTS);
          if (pts.length < 3 || !room(pts.length)) break;
          elements.push({ id: newId(), layer: layer.id, kind: "polygon", pts, ...style(c) });
        }
      }
      if (cut) break;
    }
    const used = new Set(elements.map((e) => e.layer));
    const newLayers = [...layers.values()].filter((l) => used.has(l.id)).slice(0, Math.max(0, 200 - pl.layers.length));
    const keep = new Set(newLayers.map((l) => l.id));
    const kept = elements.filter((e) => keep.has(e.layer));
    if (!kept.length) { toast({ kind: "info", title: "Nothing to copy", body: "The file has no shown layers with geometry." }); return; }
    commitPlan({ ...pl, layers: [...pl.layers, ...newLayers], elements: [...pl.elements, ...kept], hiddenFiles: pl.hiddenFiles.includes(id) ? pl.hiddenFiles : [...pl.hiddenFiles, id], active: newLayers[0].id });
    toast({ kind: cut ? "info" : "success", title: `${f.name} is in the plan`, body: `${kept.length.toLocaleString("en-US")} element${kept.length === 1 ? "" : "s"} on ${newLayers.length} layer${newLayers.length === 1 ? "" : "s"}, ready to edit. The original file is unchanged.${cut ? " The plan's size limit was reached, so part of the file was left out." : ""}` });
  };

  const planSaveState: SaveState = !projectId || !user ? "local" : saving ? "saving" : saveFailed ? "failed" : dirty ? "unsaved" : "saved";

  const activeProfile = activeSection ? profiles[activeSection] : null;
  const activeSec = sections.find((s) => s.id === activeSection) ?? null;

  const statusLine = useMemo(() => {
    if (demStatus === "loading") return "Loading terrain…";
    if (osmStatus === "loading") return "Loading map layers…";
    if (buildStatus === "loading") return "Building preview…";
    if (buildStatus === "error" || demStatus === "error") return buildError || "Something went wrong.";
    if (stale) return "The area changed — generate again to update.";
    if (ready && stats) return `${stats.contours.toLocaleString("en-US")} contours · ${stats.buildings.toLocaleString("en-US")} buildings · ${stats.minZ.toFixed(0)}–${stats.maxZ.toFixed(0)} m`;
    return area ? "Ready to generate." : "Choose an area to begin.";
  }, [demStatus, osmStatus, buildStatus, buildError, stale, ready, stats, area]);

  // --- massing ------------------------------------------------------------------------------------
  // the parcel and its buildable area on the plan's own metres, for the feasibility and rules
  const site = useMemo<SiteContext & { buildableArea: number | null }>(() => {
    const toPlan = (q: LngLat): XY => planProj!.toLocal(q[0], q[1]);
    const parcelIn = mapParcel && planProj && parcel ? { ring: mapParcel.ring.map(toPlan), area: parcel.area, buildable: mapParcel.buildable.map((poly) => poly.map((r) => r.map(toPlan))) } : null;
    return {
      parcel: parcelIn, source: P.source, preset: P.preset, parcelRules: P.rules,
      buildableArea: parcelIn?.buildable ? multiArea(parcelIn.buildable) : null,
    };
  }, [mapParcel, planProj, parcel, P.source, P.preset, P.rules]);
  const massingOn = tab === "massing";
  const summaries = useMemo(() => (massingOn ? summarize(settings, site) : []), [massingOn, settings.plan, settings.massing.scenarios, settings.massing.active, settings.massing.rules, site]); // eslint-disable-line react-hooks/exhaustive-deps
  const currentSummary = summaries.find((x) => x.active) ?? summaries[0];
  const MS = settings.massing;
  const mapMassing = useMemo(() => {
    if (!massingOn || !planProj || !currentSummary) return null;
    const toLL = (p: XY): LngLat => planProj.toLngLat(p[0], p[1]);
    const R = P.rules;
    // the height envelope: the buildable area (or the parcel) raised to the height limit
    const env = MS.view.envelope && mapParcel && (R.maxHeight !== null || R.maxFloors !== null)
      ? { type: "FeatureCollection" as const, features: (mapParcel.buildable.length ? mapParcel.buildable : [[mapParcel.ring]]).map((poly) => ({ type: "Feature" as const, properties: { top: R.maxHeight ?? (R.maxFloors ?? 0) * activeScenario(MS).assumptions.ftf.residential }, geometry: { type: "Polygon" as const, coordinates: poly.map((r) => [...r, r[0]]) } })) }
      : null;
    return {
      volumes: volumesToGeoJson(currentSummary.metrics.volumes, toLL, { colorBy: MS.view.colorBy, flags: currentSummary.compliance.flags, selected: planSel }),
      zones: zonesToGeoJson(settings.plan.elements, toLL) as GeoJSON.FeatureCollection,
      envelope: env,
    };
  }, [massingOn, planProj, currentSummary, MS, planSel, settings.plan.elements, mapParcel, P.rules]);
  /** A volume pushed or pulled in 3D to a new number of floors. */
  const massingFloors = useCallback((id: string, floors: number) => {
    const pl = planNow.current;
    const A = activeScenario(settings.massing).assumptions;
    commitPlan({ ...pl, elements: pl.elements.map((e) => { if (e.id !== id) return e; const ftf = ftfOf(e, A); return { ...e, floors, ftf, height: Math.round(floors * ftf * 100) / 100 }; }) });
  }, [commitPlan, settings.massing]);
  // the 3D view shows the massing; the plan view edits it
  useEffect(() => {
    if (tab !== "massing" || massView !== "3d") return;
    if (!view3d) setView3d(true);
    // frame the massing and the parcel
    const pts = [...(mapMassing?.volumes.features.flatMap((f) => f.geometry.coordinates[0]) ?? []), ...(mapParcel?.ring ?? [])];
    if (!pts.length) return;
    const t = setTimeout(() => mapRef.current?.fitBox3d([Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]), 750);
    return () => clearTimeout(t);
  }, [tab, massView]); // eslint-disable-line react-hooks/exhaustive-deps
  // where new typologies land: the middle of the buildable area (or the parcel, or the plan's origin), along the longest front
  const placeAt = useMemo(() => {
    const B = site.parcel?.buildable?.[0]?.[0] ?? site.parcel?.ring ?? null;
    if (!B || !B.length) return { at: [0, 0] as XY, angle: 0 };
    const c: XY = [B.reduce((t, q) => t + q[0], 0) / B.length, B.reduce((t, q) => t + q[1], 0) / B.length];
    const front = parcel?.edges.filter((e) => e.kind === "front").sort((a, b) => b.length - a.length)[0] ?? parcel?.edges.slice().sort((a, b) => b.length - a.length)[0];
    let angle = front ? (Math.atan2(front.b[1] - front.a[1], front.b[0] - front.a[0]) * 180) / Math.PI : 0;
    if (angle > 90) angle -= 180;
    if (angle < -90) angle += 180;
    return { at: c, angle: Math.round(angle * 10) / 10 };
  }, [site.parcel, parcel]);
  const scene3d = useMemo<Scene3D | null>(() => {
    if (!wantsModel || !sunModel || !area || !planProj || !tz || !currentSummary) return null;
    const ap = new Projector(area);
    const parts = massingParts(currentSummary.metrics.volumes, planProj, ap, sunModel.model, false, currentSummary.assumptions.roofPitch);
    const extra: XY[] = (mapParcel?.ring ?? []).map(([x, y]) => ap.toLocal(x, y));
    const today = new Date().toISOString().slice(0, 10);
    return { model: sunModel.model, drape: sunDrape?.bitmap ?? sunModel.model.drape, parts, extra, lat: area.center[1], lng: area.center[0], tz, date: seasons?.june ?? today };
  }, [wantsModel, sunModel, area, planProj, tz, currentSummary, mapParcel, sunDrape, seasons]);
  const [rendering, setRendering] = useState(false);
  const overlayFor = useCallback(() => {
    const M = currentSummary?.metrics;
    const pick = ["gfa", "far", "coverage", "units", "maxh"];
    return {
      title: name.trim() || "Massing study",
      subtitle: `${currentSummary?.name ?? ""}${placeName ? ` · ${placeName}` : ""}`,
      metrics: M ? COMPARE_ROWS.filter((r) => pick.includes(r.id)).map((r) => [r.label, fmtValue(r.get(M), r.format)] as [string, string]) : [],
      credit: "TOPOLUMA · terrain © Mapterhorn, map data © OpenStreetMap contributors · massing figures are estimates",
    };
  }, [currentSummary, name, placeName]);
  const renderImage = useCallback(async (o: { maxWidth?: number } = {}) => {
    if (!scene3d) return null;
    return renderPresentation(scene3d, settings.massing.presentation, overlayFor(), o.maxWidth);
  }, [scene3d, settings.massing.presentation, overlayFor]);
  const downloadPresentation = async () => {
    if (!scene3d || rendering) return;
    setRendering(true);
    try {
      const png = await renderPresentation(scene3d, settings.massing.presentation, overlayFor());
      const fileName = `${(name.trim() || "massing").replace(/[^\w-]+/g, "-").toLowerCase()}-view.png`;
      downloadBlob(fileName, png as BlobPart, "image/png");
      logExport(["massing-png"], fileName, png.byteLength);
      toast({ kind: "success", title: "Image ready", body: fileName });
    } catch (e) {
      toast({ kind: "error", title: "The image could not be made", body: e instanceof Error ? e.message : undefined });
    } finally { setRendering(false); }
  };
  const massingCtx: MassingCtx | null = currentSummary ? {
    settings, update, commitPlan,
    resetHistory: () => { planHist.current = { past: [], future: [], key: null, at: 0 }; syncHist(); },
    selection: planSel, setSelection: setPlanSel,
    summaries, current: currentSummary, site, place: placeAt,
    toLL: planProj ? (p: XY): LngLat => planProj.toLngLat(p[0], p[1]) : null, origin: planOrigin,
    name, placeName, projectId, signedIn: !!user, dirty,
    setView: (v) => { setMassView(v); if (massSection === "presentation") setMassSection("massing"); },
    setSection: setMassSection,
    onTool: (t) => { setMassView("plan"); if (massSection === "presentation") setMassSection("massing"); setPlanTool(t); },
    onOpenTab: (t) => setTab(t),
    actions: planActions,
    renderImage, presentationReady: !!scene3d,
    logExport, toast,
  } : null;

  const TABS: { id: Tab; label: string; icon: typeof MapIcon }[] = [
    { id: "area", label: "Area", icon: Square },
    { id: "parcel", label: "Parcel", icon: LandPlot },
    { id: "layers", label: "Layers", icon: Layers3 },
    { id: "sections", label: "Sections", icon: ScanLine },
    { id: "sun", label: "Sun", icon: Sun },
    { id: "analysis", label: "Analysis", icon: Target },
    { id: "plan", label: "Plan", icon: PenTool },
    { id: "massing", label: "Massing", icon: Building2 },
    { id: "export", label: "Export", icon: Download },
  ];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-2 sm:gap-3 sm:px-3">
        <span className="hidden sm:block"><Logo href={user ? "/dashboard" : "/"} className="pl-1" /></span>
        <Link href={user ? "/dashboard" : "/"} className="pl-1 sm:hidden" aria-label="TOPOLUMA home"><LogoMark className="size-6" /></Link>
        <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        {user && <Link href="/dashboard" className="hidden text-[13px] text-muted transition-colors hover:text-fg md:inline">Projects</Link>}
        {user && <span className="hidden text-subtle md:inline" aria-hidden="true">/</span>}
        <label className="min-w-0 flex-1 sm:max-w-xs">
          <span className="sr-only">Project name</span>
          <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className="h-8 w-full truncate rounded-md border border-transparent bg-transparent px-2 text-[13px] font-medium transition-colors hover:border-border focus:border-accent focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/20" />
        </label>
        <span className={cn("hidden h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px] lg:flex", user && dirty ? "border-warning/30 bg-warning-soft text-warning" : "border-border text-muted")} aria-live="polite">
          {user ? (dirty ? <><CloudOff className="size-3.5" /> Unsaved changes</> : projectId ? <><span className="size-1.5 rounded-full bg-accent" /> Saved</> : <>New project</>) : <>Not signed in — exports still work</>}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant={dirty || !projectId ? "primary" : "outline"} icon={<Save className="size-4" />} onClick={() => void save()} loading={saving} title="Save (Ctrl/Cmd+S)">
            <span className="hidden sm:inline">{projectId ? "Save" : "Save project"}</span>
          </Button>
          <ThemeToggle />
          {user ? <UserMenu user={user} /> : <span className="hidden sm:flex"><ButtonLink href="/login?next=/studio" variant="ghost" size="sm">Sign in</ButtonLink></span>}
        </div>
      </header>

      <div role="main" id="main" className="relative flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <aside className={cn("flex min-h-0 w-full shrink-0 flex-col border-t border-border bg-surface md:w-[404px] md:flex-row md:border-r md:border-t-0", mobilePanel ? "h-[52%] md:h-auto" : "h-auto md:h-auto")} aria-label="Studio controls">
          <div className="flex shrink-0 items-center border-b border-border md:w-16 md:flex-col md:items-stretch md:border-b-0 md:border-r md:bg-bg/60 md:py-2">
            <div role="tablist" aria-label="Studio steps" className="grid flex-1 grid-cols-9 md:flex md:flex-none md:flex-col md:gap-0.5 md:px-1.5">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button key={id} role="tab" type="button" aria-selected={tab === id} aria-controls={`panel-${id}`} id={`tab-${id}`} onClick={() => { setTab(id); setMobilePanel(true); }} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium tracking-tight transition-colors md:rounded-md md:py-2", tab === id ? "text-fg md:bg-surface md:shadow-[0_0_0_1px_var(--border),0_1px_2px_rgba(0,0,0,0.05)]" : "text-muted hover:text-fg md:hover:bg-surface-2")}>
                  <Icon className="size-[17px]" strokeWidth={tab === id ? 2 : 1.75} />
                  {label}
                  {id === "sections" && sections.length > 0 && <span className="absolute right-2 top-1 min-w-4 rounded-full bg-accent px-1 text-center font-mono text-[9px] leading-4 text-accent-fg md:right-1">{sections.length}</span>}
                  {tab === id && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent md:inset-x-auto md:inset-y-2 md:-left-1.5 md:h-auto md:w-[3px]" />}
                </button>
              ))}
            </div>
            <button type="button" className="px-3 text-muted md:hidden" onClick={() => setMobilePanel((v) => !v)} aria-label={mobilePanel ? "Collapse panel" : "Expand panel"}>
              <ChevronDown className={cn("size-5 transition-transform", !mobilePanel && "rotate-180")} />
            </button>
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {recovery && (
            <div role="status" className="flex flex-wrap items-center gap-2 border-b border-border bg-accent/5 px-3 py-2 text-xs" data-testid="recovery-banner">
              <span className="min-w-0 flex-1">Unsaved work from {new Date(recovery.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} is kept in this browser.</span>
              <button type="button" className="font-medium text-accent hover:underline" onClick={restoreRecovery}>Restore</button>
              <button type="button" className="text-muted hover:text-fg" onClick={() => { setRecovery(null); void clearRecovery(); }}>Discard</button>
            </div>
          )}
          <div className="hidden h-11 shrink-0 items-center justify-between border-b border-border px-4 md:flex">
            <p className="text-[13px] font-semibold tracking-tight">{TABS.find((t) => t.id === tab)?.label}</p>
            <p className="eyebrow">{String(TABS.findIndex((t) => t.id === tab) + 1).padStart(2, "0")} / {String(TABS.length).padStart(2, "0")}</p>
          </div>
          <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className={cn("scrollbar-thin min-h-0 flex-1 overflow-y-auto", !mobilePanel && "hidden md:block")}>
            {tab === "area" && <AreaPanel area={area} setArea={setArea} mode={mode} setMode={setMode} onPlace={onPlace} onUseView={onUseView} onLocate={onLocate} />}
            {tab === "parcel" && (
              <ParcelPanel settings={settings} update={update} analysis={parcel} ready={ready && !parcelOutside} hasImports={imports.length > 0} mode={mode} outsideArea={parcelOutside}
                onDraw={() => setMode((m) => (m === "draw-parcel" ? "idle" : "draw-parcel"))} onPick={() => setMode((m) => (m === "pick-parcel" ? "idle" : "pick-parcel"))}
                onEdit={() => setMode((m) => (m === "edit-parcel" ? "idle" : "edit-parcel"))} onUndo={undoParcel} canUndo={undoCount > 0}
                onZoom={() => { const b = parcelBox(); if (b) mapRef.current?.fitBox(b); }}
                onUseAsArea={() => { const b = parcelBox(); if (!b) return; const a = clampArea(areaAround(b, 0.6)); setArea(a); mapRef.current?.fitArea(a); toast({ kind: "success", title: "Area set around the parcel", body: "Generate the preview to add the streets, buildings and terrain." }); }} />
            )}
            {tab === "layers" && (
              <>
                <ImportPanel files={imports} pending={pendingImports} busy={importBusy} onFiles={(fs) => void onImportFiles(fs)} onChange={updateImport} onRemove={removeImport} onZoom={zoomImport} onUseAsArea={areaFromImport} errors={importErrors} />
                <LayersPanel settings={settings} update={update} stats={ready ? stats : null} suggested={suggested} onIntervalTouched={() => { intervalTouched.current = true; }} />
              </>
            )}
            {tab === "sections" && (
              <SectionsPanel sections={sections} profiles={profiles} active={activeSection} setActive={setActiveSection} mode={mode} setMode={setMode} ready={ready} updateSection={updateSection} removeSection={removeSection} exportSection={doExportSection} busy={sectionBusy} canSave={canSave} />
            )}
            {tab === "sun" && (
              <SunPanel settings={settings} update={update} ready={ready} stale={stale} tz={tz} center={area ? area.center : null}
                seasons={defaultSheetDates} sheetDates={sheetDates} busy={sheetBusy} loading={sunLoading || (ready && !sunModel)} onDownload={() => void downloadSheet()} onSave={canSave ? () => void downloadSheet(true) : undefined} saving={savingExport === "sun"} />
            )}
            {tab === "analysis" && (
              <AnalysisPanel settings={settings} update={update} ready={ready} stale={stale} radius={radius} maxR={maxR}
                seasons={seasons ? [["Mar", seasons.march], ["Jun", seasons.june], ["Sep", seasons.september], ["Dec", seasons.december]].map(([label, date]) => ({ label: `${label} ${Number(date.slice(8))}`, date })) : null}
                shadowDate={shadowDate} sunLabels={diagramOpts.suns.map((x) => x.label)} walkMinutes={diagramOpts.walkMinutes} wind={windStatus} figures={figures?.key === figuresKey ? figures.f : null}
                files={imports.map((f) => ({ id: f.id, name: f.name, on: f.onDiagrams, error: importErrors[f.id] }))} onFileToggle={(id, on) => updateImport(id, { onDiagrams: on })} onOpenLayers={() => setTab("layers")} busy={analysisBusy} progress={analysisProgress} onDownload={() => void downloadAnalysis()} onSave={canSave ? () => void downloadAnalysis(true) : undefined} saving={savingExport === "analysis"} />
            )}
            {tab === "plan" && (
              <PlanPanel plan={PL} onCommit={commitPlan} onPrefs={prefsPlan} selection={planSel} setSelection={setPlanSel} hasPreview={!!(ready || stale) && !!preview} hasParcel={!!mapParcel}
                files={projectedImports.map(({ f, out }) => ({ id: f.id, name: f.name, features: f.parsed.features.length, shown: !PL.hiddenFiles.includes(f.id), placed: "fc" in out }))}
                onCopyFile={copyFileToPlan} actions={planActions} onExport={() => void exportPlan()} onSave={canSave ? () => void exportPlan(true) : undefined} saving={savingExport === "plan"} exporting={planExporting} fit={planUnderlay.fit} onTool={(t) => setPlanTool(t)} />
            )}
            {tab === "massing" && massingCtx && <MassingPanel c={massingCtx} section={massSection} view={massView} onRender={() => void downloadPresentation()} rendering={rendering} />}
            {tab === "export" && <ExportPanel area={area} settings={settings} update={update} ready={ready} stale={stale} exporting={exporting} onExport={() => void doExport()} onSave={canSave ? () => void doExport(true) : undefined} saving={savingExport === "site"} />}
          </div>
          <div className={cn("shrink-0 border-t border-border bg-surface px-4 py-3", tab === "export" && "hidden")}>
            <Button className="w-full" icon={busy ? undefined : ready ? <RefreshCw className="size-4" /> : <Play className="size-4" />} loading={busy} disabled={!area || busy} onClick={() => void generate()} variant={ready ? "outline" : "primary"}>
              {busy ? <>Working… <span className="tabular-nums" data-testid="progress-pct">{pct ?? 0}%</span></> : ready ? "Regenerate" : stale ? "Generate again" : "Generate preview"}
            </Button>
            <p className={cn("mt-2 line-clamp-2 text-xs", buildStatus === "error" || demStatus === "error" ? "text-danger" : "text-muted")} aria-live="polite" data-map-source={mapSource || undefined}>{statusLine}</p>
            {osmStatus === "error" && ready && <button type="button" onClick={() => void retryOsm()} className="mt-1 text-xs font-medium text-accent hover:underline">Retry map layers</button>}
            {osmNote && osmStatus === "ready" && <p className="mt-1 line-clamp-2 text-[11px] text-warning" title={osmNote}>{osmNote}</p>}
          </div>
          </div>
        </aside>

        <div className="relative min-h-0 flex-1">
          <MapView
            ref={mapRef}
            area={area}
            onAreaChange={(a) => { setArea(a); }}
            mode={mode}
            onModeDone={() => setMode("idle")}
            sections={sections}
            activeSection={activeSection}
            onSectionCreate={createSection}
            onSectionClick={(id) => { setActiveSection(id); setTab("sections"); }}
            preview={ready || stale ? preview : null}
            layers={settings.layers}
            view3d={view3d}
            exaggeration={settings.terrain.exaggeration}
            basemap={basemap}
            dark={dark}
            onCursor={onCursor}
            circle={circle}
            imports={mapImports}
            onMeasure={setMeasurement}
            parcel={mapParcel}
            onParcelEdit={editParcel}
            onPolygonDone={(ring) => { setParcelRing(ring, "Drawn on the map"); toast({ kind: "success", title: "Parcel drawn", body: "Its size, sides and buildable area are in the Parcel tab." }); }}
            buildingMode={buildingMode}
            buildingHidden={buildingHidden}
            selectedBuilding={selInfo ? selBuilding : null}
            onBuildingClick={(id) => setSelBuilding(tab === "plan" || tab === "sun" || tab === "massing" ? null : id)}
            massing={mapMassing}
            onMassingClick={tab === "massing" ? (id, add) => setPlanSel((sel) => (id ? (add ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : [id]) : add ? sel : [])) : undefined}
            onMassingFloors={tab === "massing" ? massingFloors : undefined}
            satellite={satellite}
            compare={im.open ? { mode: im.mode, a: im.a, b: im.b, split: im.split } : null}
            onImageryStatus={im.setStatus}
            onViewChange={im.setView}
            onPickPolygon={(pick) => { if (!pick) { toast({ kind: "info", title: "No imported shape there", body: "Click inside a closed shape of a file shown on the map." }); return; } setParcelRing(pick.ring, pick.label); toast({ kind: "success", title: "Parcel picked", body: pick.label }); }}
          />

          {tab === "sun" && ready && sunModel && tz && area && viewDate && seasons && (
            <div className="absolute inset-0 z-20">
              <SunView model={sunModel.model} drape={sunDrape?.bitmap ?? sunModel.model.drape} visible={sunVisible} lat={area.center[1]} lng={area.center[0]} tz={tz} date={viewDate} setDate={(d) => { setSunDate(d); }}
                minutes={sunMinutes} setMinutes={setSunMinutes} dark={dark}
                seasons={[seasons.march, seasons.june, seasons.september, seasons.december].map((d) => ({ date: d, label: dateLabel(d).replace(/^(\w{3})\w*/, "$1") }))} />
            </div>
          )}
          {tab === "sun" && ready && (!sunModel || !tz) && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-surface"><BrandLoader label="Building the 3D sun study…" /></div>
          )}

          {tab === "massing" && massSection === "presentation" && (
            <div className="absolute inset-0 z-20">
              {scene3d ? (
                <PresentationView s={scene3d} p={settings.massing.presentation} onSaveView={(azimuth, elevation) => update((x) => ({ ...x, massing: { ...x.massing, presentation: { ...x.massing.presentation, azimuth, elevation } } }))} />
              ) : (
                <div className="bg-survey-grid grid size-full place-items-center bg-surface p-6 text-center">{ready ? <BrandLoader label="Building the 3D model…" /> : <EmptyState icon={<Box />} title="No 3D site model yet" body="Generate the preview: the presentation is rendered from the terrain and surroundings." />}</div>
              )}
            </div>
          )}
          {(tab === "plan" || (tab === "massing" && massView === "plan" && massSection !== "presentation")) && (
            <div className="absolute inset-0 z-20">
              {planProj ? (
                <PlanEditor plan={PL} underlay={planUnderlay} tool={planTool} setTool={setPlanTool} selection={planSel} setSelection={setPlanSel}
                  onCommit={commitPlan} onPrefs={prefsPlan} onUndo={() => stepPlan(true)} onRedo={() => stepPlan(false)} canUndo={planHistSize.past > 0} canRedo={planHistSize.future > 0} actions={planActions}
                  onImport={(files, at) => setPlanImport({ files, at })} onSave={() => void save()} saveState={planSaveState} imagesVersion={imagesVersion} focus={planFocus} />
              ) : (
                <div className="bg-survey-grid grid size-full place-items-center bg-surface p-6 text-center"><EmptyState icon={<PenTool />} title="No site to draw on yet" body="Choose an area or draw a parcel first: the plan is drawn in metres around it." /></div>
              )}
              {planImport && <PlanImportDialog files={planImport.files} at={planImport.at} plan={PL} geo={planProj ? { toPlan: (ll) => planProj.toLocal(ll[0], ll[1]), hint: area?.center ?? planOrigin, area, hasParcel: !!P.ring } : null} onCancel={() => setPlanImport(null)} onDone={onPlanImported} />}
            </div>
          )}
          {tab === "analysis" && ready && !analysisMap && (
            <div className="absolute inset-0 z-20 flex flex-col bg-surface-2">
              <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2">
                <p className="truncate text-xs text-muted">Preview of the {settings.analysis.paper} sheet · {frameText}</p>
                <Button size="xs" variant="outline" icon={<MapIcon className="size-3.5" />} onClick={() => setAnalysisMap(true)}>Show on map</Button>
              </div>
              <div className="relative min-h-0 flex-1 p-3 pt-0">
                {cardUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a generated SVG preview (blob URL)
                  <img src={cardUrl.url} alt={`${settings.analysis.kind} diagram preview`} data-testid="analysis-card" className={cn("size-full rounded-lg object-contain transition-opacity", !cardFresh && "opacity-60")} />
                ) : null}
                {!cardFresh && (
                  <div className="absolute inset-0 grid place-items-center"><span className="flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm text-muted shadow-soft"><Loader2 className="size-4 animate-spin text-accent" /> Drawing the diagram…</span></div>
                )}
              </div>
            </div>
          )}
          {tab === "analysis" && ready && analysisMap && (
            <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2">
              <Button size="sm" onClick={() => setAnalysisMap(false)} icon={<Target className="size-4" />} className="shadow-float">Show the diagram</Button>
            </div>
          )}

          {im.open && tab !== "plan" && tab !== "sun" && tab !== "massing" && !(tab === "analysis" && !analysisMap) && (
            <>
              {im.mode === "swipe" && <SwipeDivider split={im.split} onChange={im.setSplit} labelA={im.a.name} labelB={im.b.name} />}
              <div className="pointer-events-none absolute inset-x-0 bottom-8 z-30 flex justify-center px-3 md:bottom-auto md:top-3">
                <CompareBar im={im} onClose={() => im.setOpen(false)} onFindBest={() => setBestOpen(true)} />
              </div>
              <ProviderChip side="Left" provider={im.a} meta={im.metaFor(im.a)} status={im.status?.a} coverage={im.coverageOf(im.a)} className="absolute left-3 top-[52px] z-20" />
              <ProviderChip side="Right" provider={im.b} meta={im.metaFor(im.b)} status={im.mode === "swipe" ? im.status?.b : undefined} coverage={im.coverageOf(im.b)}
                className={cn("absolute z-20", im.mode === "swipe" ? "right-14 top-[52px]" : "left-3 top-[calc(50%+12px)] md:left-[calc(50%+12px)] md:top-[52px]")} />
              <BestImageryDialog im={im} open={bestOpen} onClose={() => setBestOpen(false)} />
            </>
          )}

          {mode !== "idle" && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
              <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-fg px-4 py-2 text-sm text-bg shadow-float">
                {mode === "draw-area" ? "Click and drag on the map to draw the area" : mode === "pick-parcel" ? "Click inside a closed shape of an imported file" : mode === "edit-parcel" ? (
                  <span data-testid="parcel-edit-readout">Drag a corner to move it · drag a middle dot to add a corner · double-click a corner to remove it</span>
                ) : mode === "draw-parcel" ? (
                  <span data-testid="parcel-readout" className="tabular-nums">{measurement && measurement.points >= 2 ? <>Area {formatArea(measurement.area)} · click the first corner or double-click to finish</> : "Click the corners of the parcel; click the first corner to finish"}</span>
                ) : mode === "measure" ? (
                  measurement ? (
                    <span data-testid="measure-readout" className="tabular-nums">
                      {measurement.closed ? <>Area {formatArea(measurement.area)} · perimeter {formatLength(measurement.perimeter)}</> : <>Length {formatLength(measurement.length)}{measurement.area > 0 ? <span className="opacity-70"> · area if closed {formatArea(measurement.area)}</span> : null}</>}
                    </span>
                  ) : "Click points to measure. Click the first point to close an area; double-click to finish."
                ) : "Click the start point, then the end point of the section"}
                <button type="button" onClick={() => setMode("idle")} className="rounded-full bg-white/15 px-2 py-0.5 text-xs hover:bg-white/25">Esc</button>
              </div>
            </div>
          )}

          <div className={cn("absolute left-3 top-3 z-10 flex flex-col items-start gap-1.5", im.open && "hidden")}>
            <div className={cn("flex rounded-lg border border-border bg-surface/95 p-0.5 shadow-soft backdrop-blur", im.open && "hidden")} role="radiogroup" aria-label="Basemap">
              {([["map", "Map", MapIcon], ["satellite", "Satellite", Cloud], ["plain", "Plain", Square]] as const).map(([v, label, Icon]) => (
                <button key={v} type="button" role="radio" aria-checked={basemap === v} onClick={() => setBasemap(v)} className={cn("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors", basemap === v ? "bg-fg text-bg" : "text-muted hover:bg-surface-2 hover:text-fg")}>
                  <Icon className="size-3.5" />{label}
                </button>
              ))}
            </div>
            <div className="flex rounded-lg border border-border bg-surface/95 p-0.5 shadow-soft backdrop-blur">
              <button type="button" onClick={() => setView3d((v) => !v)} aria-pressed={view3d} disabled={im.open} title={im.open ? "Imagery is compared in the 2D view" : undefined} className={cn("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors disabled:opacity-40", view3d ? "bg-accent text-accent-fg" : "text-fg hover:bg-surface-2")}>
                {view3d ? <Mountain className="size-3.5" /> : <Box className="size-3.5" />}{view3d ? "3D view on" : "3D view"}
              </button>
              <span className="mx-0.5 my-1 w-px bg-border" aria-hidden="true" />
              <button type="button" onClick={() => setMode((m) => (m === "measure" ? "idle" : "measure"))} aria-pressed={mode === "measure"} className={cn("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors", mode === "measure" ? "bg-accent text-accent-fg" : "text-fg hover:bg-surface-2")}>
                <Ruler className="size-3.5" />Measure
              </button>
              <span className="mx-0.5 my-1 w-px bg-border" aria-hidden="true" />
              <button type="button" onClick={() => {
                if (im.open) { im.setOpen(false); return; }
                if (view3d) { setView3d(false); toast({ kind: "info", title: "Comparing in 2D", body: "Swipe compares imagery in the 2D view; 3D is off while comparing." }); }
                im.setOpen(true);
              }} aria-pressed={im.open} className={cn("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors", im.open ? "bg-accent text-accent-fg" : "text-fg hover:bg-surface-2")}>
                <Columns2 className="size-3.5" />Compare
              </button>
            </div>
          </div>

          {!area && mode === "idle" && (
            <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6 max-sm:items-end max-sm:p-3">
              <div className="pointer-events-auto w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-surface/95 text-center shadow-float backdrop-blur">
                <div className="bg-survey-grid relative flex h-20 items-center justify-center border-b border-border">
                  <span className="grid size-10 place-items-center rounded-xl border border-border bg-surface shadow-soft"><Crosshair className="size-5 text-accent" /></span>
                </div>
                <div className="p-6 pt-5">
                <p className="text-base font-semibold tracking-tight">Where is your site?</p>
                <p className="mt-1 text-[13px] text-muted">Search for a place in the Area panel, or zoom in and draw a rectangle.</p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button size="sm" onClick={() => { setTab("area"); setMobilePanel(true); }}>Search a place</Button>
                  <Button size="sm" variant="outline" onClick={() => setMode("draw-area")}>Draw on map</Button>
                </div>
                </div>
              </div>
            </div>
          )}

          {stale && !busy && (
            <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2">
              <Button size="sm" onClick={() => void generate()} icon={<TriangleAlert className="size-4" />} className="shadow-float">Area changed — update preview</Button>
            </div>
          )}

          {busy && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-10 w-[min(340px,calc(100%-1.5rem))] -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface/95 shadow-float backdrop-blur">
              <div className="flex items-center gap-2 px-3 py-2 text-[13px]">
                <Loader2 className="size-4 shrink-0 animate-spin text-accent" /><span className="min-w-0 flex-1 truncate">{statusLine}</span>{pct !== null && <span className="font-mono text-xs tabular-nums text-muted">{pct}%</span>}
              </div>
              <div className="h-0.5 bg-surface-3"><div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${pct ?? 8}%` }} /></div>
            </div>
          )}

          {!im.open && !stale && !!preview?.buildings.length && settings.layers.buildings && tab !== "plan" && tab !== "sun" && tab !== "massing" && !(tab === "analysis" && !analysisMap) && !activeSec && mode === "idle" && (
            <div className="pointer-events-none absolute inset-x-3 bottom-8 z-10 flex justify-center">
              <BuildingBar mode={buildingMode} setMode={setBuildingMode} hidden={buildingHidden} setHidden={setBuildingHidden} counts={buildingCounts} />
            </div>
          )}
          {selInfo && tab !== "plan" && tab !== "sun" && tab !== "massing" && !(tab === "analysis" && !analysisMap) && (
            <div className="pointer-events-none absolute bottom-24 right-14 top-3 z-20 flex items-start max-sm:inset-x-3 max-sm:right-3">
              <BuildingCard key={selInfo.id} info={selInfo} edit={settings.buildings.edits[selInfo.id]}
                onEdit={(e) => editBuilding(selInfo.id, e)} onReset={() => editBuilding(selInfo.id, null)} onClose={() => setSelBuilding(null)} />
            </div>
          )}

          {cursor && (
            <div className="pointer-events-none absolute bottom-8 right-3 z-10 hidden rounded-md border border-border bg-surface/90 px-2 py-1 font-mono text-[11px] tabular-nums text-muted shadow-soft backdrop-blur sm:block">
              {cursor.p[1].toFixed(5)}, {cursor.p[0].toFixed(5)}{cursor.z !== null ? ` · ${cursor.z.toFixed(1)} m` : ""}
            </div>
          )}

          {activeSec && (
            <div className="absolute inset-x-2 bottom-2 z-20 animate-rise rounded-xl border border-border bg-surface/97 p-3 shadow-float backdrop-blur sm:inset-x-4 sm:bottom-4 sm:p-4">
              <div className="mb-1 flex items-center justify-between gap-3">
                <p className="text-sm font-semibold">Section {activeSec.name}–{activeSec.name}′ {activeProfile && <span className="ml-2 font-mono text-xs font-normal text-muted">{activeProfile.length.toFixed(1)} m · {activeProfile.minZ.toFixed(1)}–{activeProfile.maxZ.toFixed(1)} m</span>}</p>
                <div className="flex items-center gap-1">
                  {(["dxf", "pdf", "svg", "csv"] as const).map((f) => <Button key={f} size="xs" variant="subtle" disabled={!ready || !!sectionBusy} loading={sectionBusy === `${activeSec.id}:${f}`} onClick={() => void doExportSection(activeSec.id, f)}>{f.toUpperCase()}</Button>)}
                  <button type="button" onClick={() => setActiveSection(null)} className="ml-1 rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close profile"><X className="size-4" /></button>
                </div>
              </div>
              {activeProfile ? <ProfileChart profile={activeProfile} /> : (
                <div className="flex h-[180px] items-center justify-center text-sm text-muted">{ready ? <><Spinner className="mr-2" /> Computing profile…</> : "Generate the preview to see this profile."}</div>
              )}
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={authPrompt}
        onClose={() => setAuthPrompt(false)}
        title="Sign in to save projects"
        description="Exports work without an account. Create a free account to keep projects and an export history — your current work comes with you."
        footer={<><Button variant="outline" onClick={() => void goAuth("login")}>Sign in</Button><Button onClick={() => void goAuth("signup")}>Create free account</Button></>}
      />
    </div>
  );
}
