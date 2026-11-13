"use client";

import { Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SaveButton } from "./save-button";
import { Segmented, Switch } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { DIAGRAM_INFO, type SiteFigures } from "@/lib/geo/analysis";
import { formatArea, formatLength } from "@/lib/geo/measure";
import { dateLabel, type IsoDate } from "@/lib/geo/sun";
import { SUN_PERIOD_NAMES } from "@/lib/geo/sunlight";
import { SEASON_NAMES, WIND_SEASONS, type WindSeason } from "@/lib/geo/wind";
import { ANALYSIS_FORMATS, autoWalkMinutes, DIAGRAM_KINDS, MIN_RADIUS, SHEET_PAPERS, SUN_PERIODS, type DiagramKind, type Settings, type SunPeriod } from "@/lib/settings";
import { PanelSection, Row, smallInput, smallSelect } from "./ui";

const VIEWS = [{ value: "nw", label: "NW" }, { value: "ne", label: "NE" }, { value: "se", label: "SE" }, { value: "sw", label: "SW" }] as const;
const BANDS = [[5, 10, 15], [5, 10, 15, 20], [3, 6, 9], [10, 20, 30]] as const;

export function AnalysisPanel({ settings, update, ready, stale, radius, maxR, seasons, shadowDate, sunLabels, walkMinutes, wind, figures, files, onFileToggle, onOpenLayers, busy, progress, onDownload, onSave, saving }: {
  settings: Settings;
  update: (fn: (s: Settings) => Settings) => void;
  ready: boolean;
  stale: boolean;
  /** the radius in use and the largest allowed (metres) */
  radius: number;
  maxR: number;
  /** this year's solstices and equinoxes, or null while the time zone loads */
  seasons: { label: string; date: IsoDate }[] | null;
  /** the date the shadows use */
  shadowDate: IsoDate | null;
  /** clock times of the shadows, main first */
  sunLabels: string[];
  /** the walking bands in use (chosen or automatic) */
  walkMinutes: number[];
  /** wind records: loading, loaded (with the years) or an error */
  wind: { status: "loading" | "ready" | "error"; text: string } | null;
  /** areas and ratios inside the frame, null while they are computed */
  figures: SiteFigures | null;
  /** imported files and whether each is drawn on the diagrams */
  files: { id: string; name: string; on: boolean; error?: string }[];
  onFileToggle: (id: string, on: boolean) => void;
  onOpenLayers: () => void;
  busy: boolean;
  progress: string | null;
  onDownload: () => void;
  onSave?: () => void;
  saving?: boolean;
}) {
  const A = settings.analysis;
  const set = (patch: Partial<Settings["analysis"]>) => update((s) => ({ ...s, analysis: { ...s.analysis, ...patch } }));
  const toggle = (f: (typeof ANALYSIS_FORMATS)[number]) => {
    const next = A.formats.includes(f) ? A.formats.filter((x) => x !== f) : ANALYSIS_FORMATS.filter((x) => x === f || A.formats.includes(x));
    if (next.length) set({ formats: next });
  };
  const autoBands = autoWalkMinutes(radius, A.walkSpeed);
  // a square is set by its side, a circle by its radius
  const square = A.shape === "square";
  const k = square ? 2 : 1;
  const setRadius = (v: number) => { if (Number.isFinite(v)) set({ radius: Math.round(Math.max(MIN_RADIUS, Math.min(maxR, v))) }); };
  const bandKey = A.walkMinutes ? A.walkMinutes.join(",") : "auto";

  if (!ready) {
    return (
      <PanelSection title="Site analysis" description="Diagrams of the site in a circle around its centre, with legends, to download for boards and reports.">
        <p className="text-sm text-muted">{stale ? "The area changed. Generate the preview again to update the diagrams." : "Generate the preview first: the diagrams use its buildings, streets, water and green space."}</p>
      </PanelSection>
    );
  }

  return (
    <div>
      <PanelSection title="Diagram">
        <div role="radiogroup" aria-label="Diagram" className="grid grid-cols-2 gap-1.5">
          {DIAGRAM_KINDS.map((k: DiagramKind) => (
            <button key={k} type="button" role="radio" aria-checked={A.kind === k} onClick={() => set({ kind: k })}
              className={cn("rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors", A.kind === k ? "border-accent bg-accent/10 text-fg" : "border-border text-muted hover:border-fg/30 hover:text-fg")}>
              {DIAGRAM_INFO[k].title}
            </button>
          ))}
        </div>
        <p className="mt-2.5 min-h-[2.5rem] text-xs text-muted">{DIAGRAM_INFO[A.kind].blurb}</p>
      </PanelSection>

      <PanelSection title="Your files" description="Draw an imported parcel, survey or plan over the diagrams, in its layer colours. The 3D sketch leaves them out.">
        {files.length ? (
          <div className="space-y-2.5">
            {files.map((f) => (
              <div key={f.id}>
                <Switch checked={f.on} onChange={(v) => onFileToggle(f.id, v)} label={<span className="break-all">{f.name}</span>} />
                {f.error && <p className="ml-0.5 mt-0.5 text-[11px] text-danger">Not placed: {f.error}</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">No files yet. <button type="button" onClick={onOpenLayers} className="font-medium text-accent hover:underline">Import a DXF, GeoJSON or KML in Layers</button> to show your parcel on the diagrams.</p>
        )}
      </PanelSection>

      <PanelSection title="Frame" description="Centred on the site. The band around it shows the surroundings, faded.">
        <Row label="Shape">
          <Segmented value={A.shape} onChange={(v) => set({ shape: v })} options={[{ value: "circle" as const, label: "Circle" }, { value: "square" as const, label: "Square" }]} label="Frame shape" size="sm" />
        </Row>
        <div className="mt-3">
          <Row label={square ? "Side" : "Radius"} hint={A.radius === null ? "Chosen from the area size" : undefined}>
            <div className="flex items-center gap-1.5">
              <input type="number" aria-label={square ? "Side in metres" : "Radius in metres"} min={k * MIN_RADIUS} max={k * maxR} step={10} value={k * radius}
                onChange={(e) => setRadius(Number(e.target.value) / k)} className={cn(smallInput, "w-20")} />
              <span className="text-xs text-muted">m</span>
            </div>
          </Row>
        </div>
        <input type="range" aria-label={square ? "Side" : "Radius"} min={k * MIN_RADIUS} max={k * maxR} step={maxR > 2000 ? 50 : 10} value={k * radius} onChange={(e) => setRadius(Number(e.target.value) / k)} className="mt-2 w-full accent-[var(--accent)]" />
        <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{k * MIN_RADIUS} m</span><span>{(k * maxR).toLocaleString("en-US")} m (largest inside the area)</span></div>
        {A.radius !== null && (
          <button type="button" onClick={() => set({ radius: null })} className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline"><RotateCcw className="size-3" /> Automatic size</button>
        )}
      </PanelSection>

      {A.kind === "walk" && (
        <PanelSection title="Walking" description="Distances along streets and footpaths from the centre.">
          <div className="space-y-3">
            <Row label="Bands">
              <select aria-label="Walking time bands" className={smallSelect} value={bandKey} onChange={(e) => set({ walkMinutes: e.target.value === "auto" ? null : e.target.value.split(",").map(Number) })}>
                <option value="auto">Automatic ({(A.walkMinutes ? autoBands : walkMinutes).join(" · ")} min)</option>
                {BANDS.map((b) => <option key={b.join(",")} value={b.join(",")}>{b.join(" · ")} min</option>)}
                {A.walkMinutes && !BANDS.some((b) => b.join(",") === bandKey) && <option value={bandKey}>{A.walkMinutes.join(" · ")} min</option>}
              </select>
            </Row>
            <Row label="Speed">
              <div className="flex items-center gap-1.5">
                <input type="number" aria-label="Walking speed in km/h" min={2} max={8} step={0.1} value={A.walkSpeed}
                  onChange={(e) => { const v = Number(e.target.value); if (v >= 2 && v <= 8) set({ walkSpeed: Math.round(v * 10) / 10 }); }} className={cn(smallInput, "w-16")} />
                <span className="text-xs text-muted">km/h</span>
              </div>
            </Row>
          </div>
        </PanelSection>
      )}

      {A.kind === "wind" && (
        <PanelSection title="Wind" description="Hourly wind 10 m above ground over the past five years (ERA5 reanalysis, about 25 km cells), from Open-Meteo.">
          <Row label="Months">
            <select aria-label="Months for the wind rose" className={smallSelect} value={A.windSeason} onChange={(e) => set({ windSeason: e.target.value as WindSeason })}>
              {WIND_SEASONS.map((s) => <option key={s} value={s}>{SEASON_NAMES[s]}</option>)}
            </select>
          </Row>
          {wind && <p className={cn("mt-2 text-[11px]", wind.status === "error" ? "text-danger" : "text-muted")} data-testid="wind-status">{wind.text}</p>}
        </PanelSection>
      )}

      {A.kind === "shadow" && (
        <PanelSection title="Shadows" description={shadowDate ? `${dateLabel(shadowDate)}${sunLabels.length ? ` · ${sunLabels.join(", ")}` : ""} (site time)` : "Loading the site's time zone…"}>
          <div className="space-y-3">
            {seasons && (
              <div className="flex flex-wrap gap-1.5">
                {seasons.map((s) => (
                  <button key={s.date} type="button" onClick={() => set({ shadowDate: s.date })} aria-pressed={shadowDate === s.date}
                    className={cn("rounded-full border px-2.5 py-1 text-xs", shadowDate === s.date ? "border-accent bg-accent/10 text-fg" : "border-border text-muted hover:text-fg")}>{s.label}</button>
                ))}
              </div>
            )}
            <Row label="Date">
              <input type="date" aria-label="Shadow date" value={shadowDate ?? ""} onChange={(e) => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && set({ shadowDate: e.target.value })} className={cn(smallInput, "w-36 text-left font-sans")} />
            </Row>
            <Row label="Time">
              <div className="flex items-center gap-2">
                <select aria-label="Shadow time" className={smallSelect} value={A.shadowTime === "noon" ? "noon" : "time"} onChange={(e) => set({ shadowTime: e.target.value === "noon" ? "noon" : "10:00" })}>
                  <option value="noon">Solar noon</option>
                  <option value="time">A clock time</option>
                </select>
                {A.shadowTime !== "noon" && (
                  <input type="time" aria-label="Clock time for the shadows" value={A.shadowTime} onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && set({ shadowTime: e.target.value })} className={cn(smallInput, "w-24")} />
                )}
              </div>
            </Row>
            <Switch checked={A.shadowExtra} onChange={(v) => set({ shadowExtra: v })} label="Also 3 hours before and after, lighter" />
          </div>
        </PanelSection>
      )}

      {A.kind === "sunhours" && (
        <PanelSection title="Sun hours" description="Hours of direct sun on the ground under a clear sky. Shadows come from the terrain of the loaded area, buildings and, if on, tree crowns.">
          <div className="space-y-3">
            <Row label="Period">
              <select aria-label="Sun hours period" className={smallSelect} value={A.sunPeriod} onChange={(e) => set({ sunPeriod: e.target.value as SunPeriod })}>
                {SUN_PERIODS.map((p) => <option key={p} value={p}>{SUN_PERIOD_NAMES[p]}</option>)}
              </select>
            </Row>
            {A.sunPeriod === "day" && seasons && (
              <div className="flex flex-wrap gap-1.5">
                {seasons.map((s) => (
                  <button key={s.date} type="button" onClick={() => set({ shadowDate: s.date })} aria-pressed={shadowDate === s.date}
                    className={cn("rounded-full border px-2.5 py-1 text-xs", shadowDate === s.date ? "border-accent bg-accent/10 text-fg" : "border-border text-muted hover:text-fg")}>{s.label}</button>
                ))}
              </div>
            )}
            <Row label={A.sunPeriod === "day" ? "Date" : "Year of"}>
              <input type="date" aria-label="Sun hours date" value={shadowDate ?? ""} onChange={(e) => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && set({ shadowDate: e.target.value })} className={cn(smallInput, "w-36 text-left font-sans")} />
            </Row>
            <Row label="Enough sun from">
              <div className="flex items-center gap-1.5">
                <input type="number" aria-label="Hours of sun that count as enough" min={0.5} max={12} step={0.5} value={A.sunMin}
                  onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0.5 && v <= 12) set({ sunMin: v }); }} className={cn(smallInput, "w-16")} />
                <span className="text-xs text-muted">h</span>
              </div>
            </Row>
            <Switch checked={A.sunTrees} onChange={(v) => set({ sunTrees: v })} label="Tree crowns cast shade (leaf-on)" />
            <p className="text-[11px] text-muted">The note on the diagram gives the average and the share of open ground with at least this much sun. Cloud is not counted, and hills beyond the loaded area cast no shadow here.</p>
          </div>
        </PanelSection>
      )}

      {A.kind === "sketch" && (
        <PanelSection title="3D sketch">
          <Row label="Seen from">
            <Segmented value={A.sketchView} onChange={(v) => set({ sketchView: v })} options={VIEWS.map((v) => ({ value: v.value as Settings["analysis"]["sketchView"], label: v.label }))} label="Direction the sketch is seen from" size="sm" />
          </Row>
        </PanelSection>
      )}

      <PanelSection title="Site figures" description="Inside the frame. Floors come from mapped floor counts, else from heights ÷ the level height in Layers.">
        {figures ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs" data-testid="site-figures">
            {([
              ["Frame area", formatArea(figures.frameArea)],
              ["Buildings", figures.buildings.toLocaleString("en-US")],
              ["Built footprint", formatArea(figures.footprint)],
              ["Site coverage", `${(figures.coverage * 100).toFixed(1)} %`],
              ["Floor area (est.)", formatArea(figures.floorArea)],
              ["Floor area ratio", figures.far.toFixed(2)],
              ["Average floors", figures.avgFloors.toFixed(1)],
              ["Heights mapped", `${Math.round(figures.mappedShare * 100)} %`],
              ["Green space", `${formatArea(figures.green)} · ${(figures.greenShare * 100).toFixed(1)} %`],
              ["Streets / paths", `${formatLength(figures.roads)} / ${formatLength(figures.paths)}`],
            ] as const).map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-[11px] text-muted">{k}</dt><dd className="truncate font-mono tabular-nums" title={v}>{v}</dd></div>
            ))}
          </dl>
        ) : <p className="text-xs text-muted">Working them out…</p>}
      </PanelSection>

      <PanelSection title="Download">
        <div className="space-y-3">
          <Row label="Sheet">
            <select aria-label="What to download" className={smallSelect} value={A.scope} onChange={(e) => set({ scope: e.target.value as Settings["analysis"]["scope"] })}>
              <option value="one">This diagram</option>
              <option value="all">Several on one sheet</option>
            </select>
          </Row>
          {A.scope === "all" && (
            <fieldset className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-surface-2 p-2">
              <legend className="sr-only">Diagrams on the sheet</legend>
              {DIAGRAM_KINDS.map((k) => {
                const on = A.sheetKinds.includes(k);
                return (
                  <label key={k} className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={on} className="size-3.5 accent-[var(--accent)]"
                      onChange={() => { const next = on ? A.sheetKinds.filter((x) => x !== k) : DIAGRAM_KINDS.filter((x) => x === k || A.sheetKinds.includes(x)); if (next.length) set({ sheetKinds: next }); }} />
                    {DIAGRAM_INFO[k].title}
                  </label>
                );
              })}
            </fieldset>
          )}
          <Row label="Paper">
            <select aria-label="Paper size for the analysis sheet" className={smallSelect} value={A.paper} onChange={(e) => set({ paper: e.target.value as Settings["analysis"]["paper"] })}>
              {SHEET_PAPERS.map((p) => <option key={p} value={p}>{p} landscape</option>)}
            </select>
          </Row>
          <Row label="Formats">
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {ANALYSIS_FORMATS.map((f) => (
                <label key={f} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={A.formats.includes(f)} onChange={() => toggle(f)} className="size-4 accent-[var(--accent)]" />
                  {f === "jpg" ? "JPEG" : f.toUpperCase()}
                </label>
              ))}
            </div>
          </Row>
        </div>
        <Button className="mt-4 w-full" icon={<Download className="size-4" />} onClick={onDownload} disabled={busy}>
          {busy ? progress ?? "Drawing…" : A.scope === "all" ? "Download analysis sheet" : `Download ${DIAGRAM_INFO[A.kind].title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`}
        </Button>
        {onSave && <SaveButton className="mt-2" onSave={onSave} saving={saving} disabled={busy} />}
        <p className="mt-2 text-[11px] text-muted">Uses the layers switched on in Layers. Map data © OpenStreetMap contributors.</p>
      </PanelSection>
    </div>
  );
}
