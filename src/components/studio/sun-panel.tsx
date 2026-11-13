"use client";

import { Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SaveButton } from "./save-button";
import { Segmented, Switch } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { clock, dateLabel, sunDay, type IsoDate } from "@/lib/geo/sun";
import { SHEET_PAPERS, SUN_FORMATS, type Settings } from "@/lib/settings";
import { PanelSection, Row, smallInput, smallSelect } from "./ui";

const VIEWS = [{ value: "nw", label: "NW" }, { value: "ne", label: "NE" }, { value: "se", label: "SE" }, { value: "sw", label: "SW" }] as const;

export function SunPanel({ settings, update, ready, stale, tz, center, seasons, sheetDates, busy, onDownload, onSave, saving, loading }: {
  settings: Settings;
  update: (fn: (s: Settings) => Settings) => void;
  ready: boolean;
  stale: boolean;
  tz: string | null;
  center: [number, number] | null;
  /** this year's solstices and equinoxes, in the sheet's default order */
  seasons: IsoDate[];
  /** the dates the sheet will use */
  sheetDates: IsoDate[];
  busy: boolean;
  loading: boolean;
  onDownload: () => void;
  onSave?: () => void;
  saving?: boolean;
}) {
  const S = settings.sun;
  const setSun = (patch: Partial<Settings["sun"]>) => update((s) => ({ ...s, sun: { ...s.sun, ...patch } }));
  const custom = S.dates.length > 0;
  const setDate = (i: number, v: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    const next = [...sheetDates];
    next[i] = v;
    setSun({ dates: next });
  };
  const toggle = (f: (typeof SUN_FORMATS)[number]) => {
    const next = S.formats.includes(f) ? S.formats.filter((x) => x !== f) : SUN_FORMATS.filter((x) => x === f || S.formats.includes(x));
    if (next.length) setSun({ formats: next });
  };

  if (!ready) {
    return (
      <PanelSection title="Sun study" description="Sun paths and shadows on your site, and an insolation sheet to download.">
        <p className="text-sm text-muted">{stale ? "The area changed. Generate the preview again to update the sun study." : "Generate the preview first: the sun study uses its terrain, buildings and trees."}</p>
      </PanelSection>
    );
  }

  return (
    <div>
      <PanelSection title="Sun study" description="Drag the time slider under the model to move the sun. Shadows fall on the terrain, buildings and trees.">
        {tz && center && (
          <p className="text-xs text-muted">Times are in the site&apos;s time zone, <span className="font-medium text-fg">{tz}</span>.</p>
        )}
        {loading && <p className="mt-2 text-xs text-muted">Building the 3D model…</p>}
      </PanelSection>

      <PanelSection title="Show" description="What the sun study and the insolation sheet show. Hidden buildings and trees cast no shadow.">
        <div className="space-y-3">
          {([
            ["contours", "Contour lines"], ["roads", "Roads and railways"], ["water", "Water"], ["vegetation", "Woods, parks and grass"],
            ["buildings", "Buildings"], ["trees", "Trees"], ["bridges", "Bridges"],
          ] as const).map(([k, label]) => (
            <Switch key={k} checked={S.layers[k]} onChange={(v) => setSun({ layers: { ...S.layers, [k]: v } })} label={label} />
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Insolation sheet" description="One panel per date, like a printed sun study: the model with its shadows, the horizon ring and the day's sun path with sunrise, the sun's position and sunset.">
        <div className="space-y-2">
          {sheetDates.map((d, i) => {
            const day = tz && center ? sunDay(d, center[1], center[0], tz) : null;
            return (
              <div key={i} className="flex items-center justify-between gap-2">
                <input type="date" aria-label={`Sheet date ${i + 1}`} value={d} onChange={(e) => setDate(i, e.target.value)} className={cn(smallInput, "w-36 text-left font-sans")} />
                <span className="text-right text-xs tabular-nums text-muted">
                  {day ? (day.polar === "night" ? "no sunrise" : day.polar === "day" ? "midnight sun" : `${clock(day.sunrise!, tz!)} – ${clock(day.sunset!, tz!)}`) : dateLabel(d)}
                </span>
              </div>
            );
          })}
          {custom && (
            <button type="button" onClick={() => setSun({ dates: [] })} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
              <RotateCcw className="size-3" /> Back to the solstices and equinoxes ({seasons.map(dateLabel).join(", ")})
            </button>
          )}
        </div>
        <div className="mt-4 space-y-3">
          <Row label="Sun and shadows at">
            <div className="flex items-center gap-2">
              <select aria-label="Sun and shadows at" className={smallSelect} value={S.time === "noon" ? "noon" : "time"} onChange={(e) => setSun({ time: e.target.value === "noon" ? "noon" : "15:00" })}>
                <option value="noon">Solar noon</option>
                <option value="time">A clock time</option>
              </select>
              {S.time !== "noon" && (
                <input type="time" aria-label="Clock time for the sun and shadows" value={S.time} onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && setSun({ time: e.target.value })} className={cn(smallInput, "w-24")} />
              )}
            </div>
          </Row>
          <Row label="Seen from">
            <Segmented value={S.view} onChange={(v) => setSun({ view: v })} options={VIEWS.map((v) => ({ value: v.value as Settings["sun"]["view"], label: v.label }))} label="Direction the models are seen from" size="sm" />
          </Row>
          <Row label="Paper">
            <select aria-label="Paper size for the insolation sheet" className={smallSelect} value={S.paper} onChange={(e) => setSun({ paper: e.target.value as Settings["sun"]["paper"] })}>
              {SHEET_PAPERS.map((p) => <option key={p} value={p}>{p} landscape</option>)}
            </select>
          </Row>
          <Row label="Formats">
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {SUN_FORMATS.map((f) => (
                <label key={f} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={S.formats.includes(f)} onChange={() => toggle(f)} className="size-4 accent-[var(--accent)]" />
                  {f === "jpg" ? "JPEG" : f.toUpperCase()}
                </label>
              ))}
            </div>
          </Row>
        </div>
        <Button className="mt-4 w-full" icon={<Download className="size-4" />} onClick={onDownload} disabled={busy || loading}>
          {busy ? "Drawing the sheet…" : "Download insolation sheet"}
        </Button>
        {onSave && <SaveButton className="mt-2" onSave={onSave} saving={saving} disabled={busy || loading} />}
      </PanelSection>
    </div>
  );
}
