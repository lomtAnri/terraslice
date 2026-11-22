"use client";

import { Switch } from "@/components/ui/field";
import type { SceneStats } from "@/lib/engine-protocol";
import type { Settings } from "@/lib/settings";
import { PanelSection, Row, smallInput, smallSelect, Stat } from "./ui";

const INTERVALS = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100];
const SMOOTH = ["Off", "Light", "Medium", "Strong", "Very strong"];

type Upd = (fn: (s: Settings) => Settings) => void;

export function LayersPanel({ settings, update, stats, suggested, onIntervalTouched }: { settings: Settings; update: Upd; stats: SceneStats | null; suggested: number | null; onIntervalTouched: () => void }) {
  const L = settings.layers;
  const setLayer = (k: keyof Settings["layers"]) => (v: boolean) => update((s) => ({ ...s, layers: { ...s.layers, [k]: v } }));
  const num = (v: string, min: number, max: number, fallback: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
  const count = (n: number | undefined) => (stats && n !== undefined ? <span className="ml-1.5 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">{n.toLocaleString("en-US")}</span> : null);

  return (
    <div>
      <PanelSection title="Terrain" description="Elevation from global and national terrain models.">
        <Switch checked={L.contours} onChange={setLayer("contours")} label={<>Contour lines{count(stats?.contours)}</>} />
        {L.contours && (
          <div className="mb-2 ml-0.5 border-l-2 border-border pl-3">
            <Row label="Interval" hint={suggested ? <button type="button" className="text-accent hover:underline" onClick={() => { onIntervalTouched(); update((s) => ({ ...s, contours: { ...s.contours, interval: suggested } })); }}>Suggested for this site: {suggested} m</button> : undefined}>
              <select aria-label="Contour interval" className={smallSelect} value={settings.contours.interval} onChange={(e) => { onIntervalTouched(); update((s) => ({ ...s, contours: { ...s.contours, interval: Number(e.target.value) } })); }}>
                {INTERVALS.map((i) => <option key={i} value={i}>{i} m</option>)}
              </select>
            </Row>
            <Row label="Index line every">
              <select aria-label="Index contour every" className={smallSelect} value={settings.contours.indexEvery} onChange={(e) => update((s) => ({ ...s, contours: { ...s.contours, indexEvery: Number(e.target.value) } }))}>
                {[2, 4, 5, 10].map((i) => <option key={i} value={i}>{i}th line ({+(i * settings.contours.interval).toFixed(2)} m)</option>)}
              </select>
            </Row>
            <Row label="Smoothing" hint={SMOOTH[settings.contours.smoothing]}>
              <input type="range" className="ts-range w-28" min={0} max={4} step={1} aria-label="Contour smoothing" value={settings.contours.smoothing} onChange={(e) => update((s) => ({ ...s, contours: { ...s.contours, smoothing: Number(e.target.value) } }))} />
            </Row>
            <Switch checked={settings.contours.labels} onChange={(v) => update((s) => ({ ...s, contours: { ...s.contours, labels: v } }))} label="Elevation labels on index lines" />
          </div>
        )}
        <Switch checked={L.terrain} onChange={setLayer("terrain")} label="3D terrain surface" description="Used by the 3D formats: DXF 3D, STL, OBJ, IFC, Rhino, DAE and GLB." />
        {L.terrain && (
          <div className="ml-0.5 border-l-2 border-border pl-3">
            <Row label="Mesh resolution">
              <select aria-label="Terrain mesh resolution" className={smallSelect} value={settings.terrain.resolution} onChange={(e) => update((s) => ({ ...s, terrain: { ...s.terrain, resolution: Number(e.target.value) } }))}>
                {[2, 5, 10, 20, 30, 50].map((r) => <option key={r} value={r}>{r} m</option>)}
              </select>
            </Row>
            <Row label="Vertical exaggeration" hint={`${settings.terrain.exaggeration}×`}>
              <input type="range" className="ts-range w-28" min={1} max={5} step={0.5} aria-label="Vertical exaggeration" value={settings.terrain.exaggeration} onChange={(e) => update((s) => ({ ...s, terrain: { ...s.terrain, exaggeration: Number(e.target.value) } }))} />
            </Row>
            <Row label="Solid base (STL)" hint="Thickness below the lowest point">
              <input aria-label="Base thickness in metres" className={smallInput} inputMode="decimal" defaultValue={settings.terrain.baseThickness} key={settings.terrain.baseThickness} onBlur={(e) => update((s) => ({ ...s, terrain: { ...s.terrain, baseThickness: num(e.target.value, 0, 2000, s.terrain.baseThickness) } }))} />
              <span className="ml-1.5 text-xs text-muted">m</span>
            </Row>
          </div>
        )}
      </PanelSection>

      <PanelSection title="Map layers" description="From OpenStreetMap. Missing something? Anyone can add it at openstreetmap.org.">
        <Switch checked={L.buildings} onChange={setLayer("buildings")} label={<>Buildings{count(stats?.buildings)}</>} description={stats && stats.buildings ? `${stats.buildingsTagged.toLocaleString("en-US")} with height or levels tagged` : undefined} />
        {L.buildings && (
          <div className="ml-0.5 border-l-2 border-border pl-3">
            <Row label="Height per level">
              <input aria-label="Height per level in metres" className={smallInput} inputMode="decimal" defaultValue={settings.buildings.levelHeight} key={`lh${settings.buildings.levelHeight}`} onBlur={(e) => update((s) => ({ ...s, buildings: { ...s.buildings, levelHeight: num(e.target.value, 2, 10, s.buildings.levelHeight) } }))} />
              <span className="ml-1.5 text-xs text-muted">m</span>
            </Row>
            <Row label="Untagged height">
              <input aria-label="Height of buildings without tags in metres" className={smallInput} inputMode="decimal" defaultValue={settings.buildings.defaultHeight} key={`dh${settings.buildings.defaultHeight}`} onBlur={(e) => update((s) => ({ ...s, buildings: { ...s.buildings, defaultHeight: num(e.target.value, 1, 300, s.buildings.defaultHeight) } }))} />
              <span className="ml-1.5 text-xs text-muted">m</span>
            </Row>
          </div>
        )}
        <Switch checked={L.roads} onChange={setLayer("roads")} label={<>Roads and paths{count(stats?.roads)}</>} description={stats?.bridges ? `${stats.bridges.toLocaleString("en-US")} ${stats.bridges === 1 ? "bridge" : "bridges"}, drawn as decks in 3D` : undefined} />
        <Switch checked={L.railways} onChange={setLayer("railways")} label={<>Railways{count(stats?.railways)}</>} />
        <Switch checked={L.waterways} onChange={setLayer("waterways")} label={<>Rivers and streams{count(stats?.waterways)}</>} />
        <Switch checked={L.water} onChange={setLayer("water")} label={<>Lakes and ponds{count(stats?.water)}</>} />
        <Switch checked={L.vegetation} onChange={setLayer("vegetation")} label={<>Woods, parks and grass{count(stats?.vegetation)}</>} />
        <Switch checked={L.trees} onChange={setLayer("trees")} label={<>Individual trees{count(stats?.trees)}</>} description="Where mapped in OpenStreetMap" />
        <Switch checked={L.woodTrees} onChange={setLayer("woodTrees")} label={<>Generated trees{count(stats?.standTrees)}</>} description="Fill tree cover anywhere in the world (ESA WorldCover, 10 m) and OpenStreetMap woods and parks. 3D views, sections and models." />
        <Switch checked={L.boundary} onChange={setLayer("boundary")} label="Area boundary" description="A frame around the exported area" />
      </PanelSection>

      {stats && (
        <PanelSection title="Site summary">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Lowest" value={`${stats.minZ.toFixed(1)} m`} />
            <Stat label="Highest" value={`${stats.maxZ.toFixed(1)} m`} />
            <Stat label="Relief" value={`${(stats.maxZ - stats.minZ).toFixed(1)} m`} />
            <Stat label="Contours" value={stats.contours.toLocaleString("en-US")} />
          </div>
        </PanelSection>
      )}
    </div>
  );
}
