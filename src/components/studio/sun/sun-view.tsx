"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { SunModel } from "@/lib/geo/sun-model";
import { clock, localParts, localToUtc, sunDay, sunPath, sunPosition, type IsoDate, type PathPoint } from "@/lib/geo/sun";
import { makeRenderer, SUN_COLORS, SunScene, THREE } from "./sun-scene";

export interface SunViewProps {
  model: SunModel;
  /** plan image for the terrain (replaces the model's when the shown layers change) */
  drape: ImageBitmap | null;
  visible: { buildings: boolean; trees: boolean; bridges: boolean };
  lat: number;
  lng: number;
  tz: string;
  date: IsoDate;
  setDate: (d: IsoDate) => void;
  /** minutes after local midnight; null = solar noon */
  minutes: number | null;
  setMinutes: (m: number | null) => void;
  seasons: { label: string; date: IsoDate }[];
  dark: boolean;
}

const COMPASS: [string, number][] = [["N", 0], ["E", 90], ["S", 180], ["W", 270]];
const CARDINAL = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
/** how close (px) the pointer must be to grab the sun or its path */
const GRAB = 14;

/** Interactive sun study: the site model lit by the sun with shadows, the day's sun path, a time slider. */
export function SunView({ model, drape, visible, lat, lng, tz, date, setDate, minutes, setMinutes, seasons, dark }: SunViewProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<Record<string, HTMLSpanElement | null>>({});
  const ctx = useRef<{ scene: SunScene; render: () => void } | null>(null);
  const [failed, setFailed] = useState("");
  const [dragging, setDragging] = useState(false);

  const day = useMemo(() => sunDay(date, lat, lng, tz), [date, lat, lng, tz]);
  const path = useMemo(() => sunPath(day, lat, lng, 240), [day, lat, lng]);
  const [y, m, d] = date.split("-").map(Number);
  const instant = minutes === null ? day.noon.getTime() : localToUtc(y, m, d, Math.floor(minutes / 60), minutes % 60, tz);
  const pos = useMemo(() => sunPosition(instant, lat, lng), [instant, lat, lng]);
  const localMin = (t: Date | null) => { if (!t) return null; const p = localParts(t.getTime(), tz); return p.hh * 60 + p.mm; };
  const riseMin = day.polar === "day" ? 0 : localMin(day.sunrise) ?? 0;
  const setMin = day.polar === "day" ? 1439 : localMin(day.sunset) ?? 1439;
  const nowMin = minutes ?? localMin(day.noon) ?? 720;

  // what the pointer handlers need, without rebuilding the scene
  const live = useRef({ path: [] as PathPoint[], tz, setMinutes, riseMin, setMin, nowMin });
  useEffect(() => { live.current = { path, tz, setMinutes, riseMin, setMin, nowMin }; });

  // three.js scene for this model
  useEffect(() => {
    const el = canvas.current, box = wrap.current;
    if (!el || !box) return;
    let renderer: ReturnType<typeof makeRenderer>;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- WebGL can only be tried once the canvas exists
    try { renderer = makeRenderer(el); } catch (e) { setFailed(e instanceof Error ? e.message : "WebGL is not available."); return; }
    // the sun does not move while the view turns: draw its shadows only when something changes
    renderer.shadowMap.autoUpdate = false;
    const scene = new SunScene(model);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10);
    const controls = new OrbitControls(camera, el);
    controls.enableDamping = true;
    controls.dampingFactor = 0.15;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.zoomToCursor = true;

    const screen = (p: THREE.Vector3) => { const q = p.clone().project(camera); return [((q.x + 1) / 2) * el.clientWidth, ((1 - q.y) / 2) * el.clientHeight] as const; };
    const place = () => {
      for (const [k, deg] of COMPASS) {
        const a = (deg * Math.PI) / 180, r = scene.ringRadius * 1.12;
        const [x, yy] = screen(scene.at(Math.sin(a) * r, Math.cos(a) * r, 0));
        const n = labels.current[k];
        if (n) n.style.transform = `translate(${x}px, ${yy}px) translate(-50%, -50%)`;
      }
      const sunEl = labels.current.sun;
      if (sunEl) { const [x, yy] = screen(scene.dome(scene.sunAt)); sunEl.style.transform = `translate(${x}px, ${yy}px) translate(-50%, calc(-100% - 14px))`; }
      for (const k of ["rise", "set"] as const) {
        const n = labels.current[k], p = k === "rise" ? scene.pathStart : scene.pathEnd;
        if (n && p) { const [x, yy] = screen(p); n.style.transform = `translate(${x}px, ${yy}px) translate(-50%, 8px)`; }
      }
    };
    let frame = 0;
    const render = () => {
      if (scene.shadowsDirty) { renderer.shadowMap.needsUpdate = true; scene.shadowsDirty = false; }
      renderer.render(scene.scene, camera);
      place();
    };
    // one animation loop at a time, running only while the view is still moving (damping)
    const tick = () => { frame = 0; controls.update(); render(); };
    const request = () => { if (!frame) frame = requestAnimationFrame(tick); };
    controls.addEventListener("change", request);

    // grab the sun (or its path) and drag it through the day
    const nearestOnPath = (px: number, py: number) => {
      const P = live.current.path;
      let best = Infinity, bi = -1;
      for (let i = 0; i < P.length; i++) { const [x, yy] = screen(scene.dome(P[i])); const dd = Math.hypot(x - px, yy - py); if (dd < best) { best = dd; bi = i; } }
      return { dist: best, point: bi >= 0 ? P[bi] : null };
    };
    const local = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
    const sunHit = (px: number, py: number) => {
      if (!scene.sunVisible) return false;
      const [x, yy] = screen(scene.dome(scene.sunAt));
      return Math.hypot(x - px, yy - py) < GRAB + 6;
    };
    const moveTo = (px: number, py: number) => {
      const { point } = nearestOnPath(px, py);
      if (!point) return;
      const p = localParts(point.t.getTime(), live.current.tz);
      const { riseMin: lo, setMin: hi } = live.current;
      live.current.setMinutes(Math.min(hi, Math.max(lo, p.hh * 60 + p.mm)));
    };
    let drag = false;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const [px, py] = local(e);
      if (!sunHit(px, py) && nearestOnPath(px, py).dist > GRAB) return;
      // ours, not an orbit: OrbitControls listens on the canvas, this runs first on the parent
      drag = true;
      controls.enabled = false;
      setDragging(true);
      el.setPointerCapture?.(e.pointerId);
      moveTo(px, py);
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      const [px, py] = local(e);
      if (drag) { moveTo(px, py); return; }
      el.style.cursor = sunHit(px, py) || nearestOnPath(px, py).dist <= GRAB ? "grab" : "";
    };
    const up = () => {
      if (!drag) return;
      drag = false;
      controls.enabled = true;
      setDragging(false);
    };
    box.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    // arrow keys step the sun: 5 minutes, 30 with Shift
    const key = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const { riseMin: lo, setMin: hi, nowMin: now } = live.current;
      const step = (e.shiftKey ? 30 : 5) * (e.key === "ArrowLeft" ? -1 : 1);
      live.current.setMinutes(Math.min(hi, Math.max(lo, now + step)));
      e.preventDefault();
    };
    el.addEventListener("keydown", key);

    const resize = () => {
      const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight);
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      const keep = camera.zoom;
      const target = controls.target.clone();
      const offset = camera.position.clone().sub(target);
      scene.frame(camera, w / h, 315, 32, 0.04);
      if (ctx.current) { camera.position.copy(target).add(offset); camera.lookAt(target); camera.zoom = keep; } else controls.target.copy(scene.center);
      camera.updateProjectionMatrix();
      controls.update();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();
    ctx.current = { scene, render: request };
    return () => {
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
      box.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("keydown", key);
      controls.dispose();
      scene.dispose();
      renderer.dispose();
      ctx.current = null;
    };
  }, [model]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.scene.setPath(path);
    c.render();
  }, [path, model]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.scene.setSun(day.polar === "night" ? null : pos);
    c.render();
  }, [pos, day.polar, model]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.scene.setDrape(drape);
    c.render();
  }, [drape, model]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.scene.setVisible(visible);
    c.render();
  }, [visible, model]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.scene.scene.background = new THREE.Color(dark ? 0x14171c : 0xeef0f2);
    c.render();
  }, [dark, model]);

  const label = "pointer-events-none absolute left-0 top-0 select-none text-[11px] font-semibold tabular-nums";
  return (
    <div className="absolute inset-0 flex flex-col bg-surface">
      <div ref={wrap} className="relative min-h-0 flex-1 overflow-hidden" aria-label="3D sun study">
        <canvas ref={canvas} tabIndex={0} className={`block h-full w-full touch-none outline-none ${dragging ? "cursor-grabbing" : ""}`} aria-label="Site model lit by the sun. Drag to orbit, drag the sun to change the time, or use the left and right arrow keys." />
        {COMPASS.map(([k]) => <span key={k} ref={(n) => { labels.current[k] = n; }} className={`${label} text-fg`}>{k}</span>)}
        {day.polar !== "night" && <>
          {day.sunrise && <span ref={(n) => { labels.current.rise = n; }} className={label} style={{ color: SUN_COLORS.sunrise }}>{clock(day.sunrise, tz)}</span>}
          {day.sunset && <span ref={(n) => { labels.current.set = n; }} className={label} style={{ color: SUN_COLORS.sunset }}>{clock(day.sunset, tz)}</span>}
          {pos.altitude > 0 && <span ref={(n) => { labels.current.sun = n; }} className={label} style={{ color: SUN_COLORS.noon }}>{clock(instant, tz)}</span>}
        </>}
        {failed && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">The 3D sun study needs WebGL, which this browser could not start. ({failed})</div>}
        <p className="pointer-events-none absolute left-3 top-3 rounded-md bg-surface/85 px-2 py-1 text-xs text-muted shadow-sm">Drag the sun along its path · drag to orbit · scroll to zoom · right-drag to pan</p>
      </div>
      <div className="shrink-0 space-y-2 border-t border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {seasons.map((s) => (
            <button key={s.date} type="button" onClick={() => setDate(s.date)} aria-pressed={s.date === date}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${s.date === date ? "border-accent bg-accent text-white" : "border-border text-muted hover:text-fg"}`}>{s.label}</button>
          ))}
          <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">Date
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-7 rounded-md border border-border bg-surface px-1.5 text-xs text-fg" />
          </label>
        </div>
        {day.polar === "night" ? (
          <p className="text-sm text-muted">The sun does not rise here on this date.</p>
        ) : (
          <div className="flex items-center gap-3">
            <span className="w-11 text-xs tabular-nums" style={{ color: SUN_COLORS.sunrise }}>{day.sunrise ? clock(day.sunrise, tz) : "00:00"}</span>
            <input type="range" aria-label="Time of day" min={riseMin} max={setMin} step={1} value={Math.min(setMin, Math.max(riseMin, nowMin))} onChange={(e) => setMinutes(Number(e.target.value))} className="min-w-0 flex-1 accent-[var(--accent)]" />
            <span className="w-11 text-right text-xs tabular-nums" style={{ color: SUN_COLORS.sunset }}>{day.sunset ? clock(day.sunset, tz) : "24:00"}</span>
            <button type="button" onClick={() => setMinutes(null)} className={`rounded-md border px-2 py-1 text-xs ${minutes === null ? "border-accent text-accent" : "border-border text-muted hover:text-fg"}`}>Solar noon</button>
          </div>
        )}
        <p className="text-xs text-muted" aria-live="polite">
          <span className="font-semibold text-fg tabular-nums">{clock(instant, tz)}</span>
          {pos.altitude > 0 ? <> · sun {pos.altitude.toFixed(1)}° high, from the {CARDINAL[Math.round(pos.azimuth / 45) % 8]} ({Math.round(pos.azimuth)}°)</> : <> · the sun is below the horizon</>}
        </p>
      </div>
    </div>
  );
}
