"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { terrainHeightAt, type TerrainGrid } from "@/lib/geo/mesh";
import type { Projector } from "@/lib/geo/projection";
import { localToUtc, sunPosition } from "@/lib/geo/sun";
import type { SunModel } from "@/lib/geo/sun-model";
import type { LngLat, XY } from "@/lib/geo/types";
import type { Volume } from "@/lib/massing/feasibility";
import { volumeMesh } from "@/lib/massing/geo";
import { PRESENTATION_SIZES, USE_COLOR, type Massing } from "@/lib/massing/model";
import { makeRenderer, SunScene, THREE } from "../sun/sun-scene";

/**
 * The presentation image: the site model (terrain, surroundings, trees) with the proposed massing,
 * lit by the sun at a chosen date and time with real shadows, seen from a chosen direction in
 * perspective or parallel projection, with a title, north arrow, scale bar and key figures drawn on.
 * Everything is rendered in the browser from the project's own data; nothing is generated.
 */

export type Presentation = Massing["presentation"];
export interface MassingPart { positions: Float32Array; indices: Uint32Array; color: string }

/** Volumes as meshes in the 3D model's frame, standing on the lowest ground under each footprint. */
export function massingParts(vols: Volume[], plan: Projector, area: Projector, model: SunModel, white: boolean, pitch: number): MassingPart[] {
  const t = model.terrain;
  const grid: TerrainGrid = { nx: t.nx, ny: t.ny, minX: t.minX, minY: t.minY, dx: t.dx, dy: t.dy, z: t.z };
  const ex = model.exaggeration;
  const out = new Map<string, { positions: number[]; indices: number[] }>();
  for (const v of vols) {
    const ring: XY[] = v.ring.map(([x, y]) => { const ll = plan.toLngLat(x, y); return area.toLocal(ll[0], ll[1]); });
    const c: XY = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
    const g = Math.min(...[...ring, c].map(([x, y]) => terrainHeightAt(grid, x, y)).filter(Number.isFinite));
    const ground = (Number.isFinite(g) ? g : 0) * ex;
    // volumes on the ground are sunk a metre so they meet sloping terrain, like the surroundings
    const z0 = ground + v.base - (v.base > 0 ? 0 : 1);
    const color = white ? "#f6f4ef" : USE_COLOR[v.use];
    const m = out.get(color) ?? { positions: [], indices: [] };
    volumeMesh(ring, z0, v.height + (v.base > 0 ? 0 : 1), v.roof, pitch, m);
    out.set(color, m);
  }
  return [...out].map(([color, m]) => ({ color, positions: new Float32Array(m.positions), indices: new Uint32Array(m.indices) }));
}

/** Where the camera looks: the massing (or the parcel), and how far it reaches. */
export function focusOf(parts: MassingPart[], extra: XY[], model: SunModel): { target: THREE.Vector3; radius: number } {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const p of parts) for (let i = 0; i < p.positions.length; i += 3) {
    const x = p.positions[i], y = p.positions[i + 1], z = p.positions[i + 2];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  // the parcel joins the frame unless it is far larger than the massing (the view is about the buildings)
  if (extra.length) {
    const ex0 = Math.min(...extra.map((p) => p[0])), ex1 = Math.max(...extra.map((p) => p[0])), ey0 = Math.min(...extra.map((p) => p[1])), ey1 = Math.max(...extra.map((p) => p[1]));
    const massing = Number.isFinite(x0) ? Math.hypot(x1 - x0, y1 - y0) : 0;
    if (!massing || Math.hypot(ex1 - ex0, ey1 - ey0) <= massing * 3) { x0 = Math.min(x0, ex0); x1 = Math.max(x1, ex1); y0 = Math.min(y0, ey0); y1 = Math.max(y1, ey1); }
  }
  if (!Number.isFinite(x0)) {
    const b = model.bounds;
    return { target: new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, model.minZ * model.exaggeration), radius: Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2 };
  }
  if (!Number.isFinite(z0)) { z0 = model.minZ * model.exaggeration; z1 = z0; }
  const target = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, z0 + (z1 - z0) * 0.35);
  // some surroundings around the massing
  return { target, radius: Math.max(40, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 * 1.35) };
}

export function placeCamera(p: Presentation, focus: { target: THREE.Vector3; radius: number }, aspect: number): THREE.PerspectiveCamera | THREE.OrthographicCamera {
  const az = (p.azimuth * Math.PI) / 180, el = (p.elevation * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
  const R = focus.radius * 1.12;
  let cam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  if (p.projection === "perspective") {
    const fov = 32;
    const fit = R / Math.sin(((fov / 2) * Math.PI) / 180) / Math.min(1, aspect);
    cam = new THREE.PerspectiveCamera(fov, aspect, Math.max(0.5, fit / 200), fit * 20);
    cam.position.copy(focus.target).addScaledVector(dir, fit);
  } else {
    const h = R * (aspect < 1 ? 1 / aspect : 1);
    cam = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 0.5, R * 40);
    cam.position.copy(focus.target).addScaledVector(dir, R * 8);
  }
  cam.up.set(0, 0, 1);
  // straight down: keep north up
  if (p.elevation > 89.5) cam.up.set(0, 1, 0);
  cam.lookAt(focus.target);
  cam.updateProjectionMatrix();
  return cam;
}

export function sunAt(p: Presentation, lat: number, lng: number, tz: string, fallbackDate: string) {
  const [y, m, d] = (p.date ?? fallbackDate).split("-").map(Number);
  const [hh, mm] = p.time.split(":").map(Number);
  return sunPosition(localToUtc(y, m, d, hh, mm, tz), lat, lng);
}

export interface Scene3D { model: SunModel; drape: ImageBitmap | null; parts: MassingPart[]; extra: XY[]; lat: number; lng: number; tz: string; date: string }

function prepare(scene: SunScene, s: Scene3D, p: Presentation) {
  scene.setMassing(p.style === "white" ? s.parts.map((x) => ({ ...x, color: "#f6f4ef" })) : s.parts);
  scene.setVisible({ buildings: p.context, trees: p.trees, bridges: p.context });
  scene.setTerrainPlain(!p.terrain);
  scene.setShadows(p.shadows);
  scene.setSun(sunAt(p, s.lat, s.lng, s.tz, s.date));
  scene.overlay.visible = false;
}

export interface Overlay { title: string; subtitle: string; metrics: [string, string][]; credit: string }

/** Title, north arrow, scale bar and figures over a rendered view. */
function drawOverlay(g: CanvasRenderingContext2D, W: number, H: number, p: Presentation, o: Overlay, cam: THREE.Camera, target: THREE.Vector3) {
  const k = Math.max(W, H) / 1920;
  const pad = 40 * k;
  g.textBaseline = "alphabetic";
  if (p.title.trim() || o.title) {
    const title = p.title.trim() || o.title;
    g.font = `600 ${44 * k}px "Geist", system-ui, sans-serif`;
    const tw = Math.max(g.measureText(title).width, (g.font = `400 ${22 * k}px "Geist", system-ui, sans-serif`, g.measureText(o.subtitle).width));
    g.fillStyle = "rgba(255,255,255,0.86)";
    g.fillRect(pad - 18 * k, pad - 14 * k, tw + 36 * k, 104 * k);
    g.fillStyle = "#1d1f23";
    g.font = `600 ${44 * k}px "Geist", system-ui, sans-serif`;
    g.fillText(title, pad, pad + 40 * k);
    g.font = `400 ${22 * k}px "Geist", system-ui, sans-serif`;
    g.fillStyle = "#4b4f56";
    g.fillText(o.subtitle, pad, pad + 76 * k);
  }
  if (p.north) {
    const a = target.clone().project(cam), b = target.clone().add(new THREE.Vector3(0, 10, 0)).project(cam);
    const ang = Math.atan2(-(b.y - a.y) * H, (b.x - a.x) * W);
    const cx = W - pad - 34 * k, cy = pad + 44 * k, r = 30 * k;
    g.save();
    g.translate(cx, cy);
    g.rotate(ang + Math.PI / 2);
    g.fillStyle = "rgba(255,255,255,0.86)"; g.beginPath(); g.arc(0, 0, r + 12 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1d1f23"; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.45, r * 0.6); g.lineTo(0, r * 0.25); g.lineTo(-r * 0.45, r * 0.6); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = "#1d1f23"; g.font = `700 ${20 * k}px "Geist", system-ui, sans-serif`; g.textAlign = "center";
    g.fillText("N", cx + Math.cos(ang) * (r + 26 * k), cy + Math.sin(ang) * (r + 26 * k) + 7 * k);
    g.textAlign = "left";
  }
  if (p.scaleBar && cam instanceof THREE.OrthographicCamera) {
    const ppm = W / (cam.right - cam.left);
    const len = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((m) => m * ppm >= W * 0.1) ?? 1000;
    const x = pad, y = H - pad - 18 * k;
    g.fillStyle = "rgba(255,255,255,0.86)"; g.fillRect(x - 12 * k, y - 34 * k, len * ppm + 24 * k, 60 * k);
    g.fillStyle = "#1d1f23"; g.fillRect(x, y, len * ppm, 8 * k);
    g.fillStyle = "#ffffff"; g.fillRect(x + (len * ppm) / 2, y + 2 * k, (len * ppm) / 2 - 2 * k, 4 * k);
    g.fillStyle = "#1d1f23"; g.font = `500 ${18 * k}px "Geist", system-ui, sans-serif`;
    g.fillText(`${len} m (parallel view, along the screen)`, x, y - 10 * k);
  }
  if (p.metrics && o.metrics.length) {
    g.font = `400 ${20 * k}px "Geist", system-ui, sans-serif`;
    const lh = 30 * k, bw = 360 * k, bh = o.metrics.length * lh + 30 * k;
    const x = W - pad - bw, y = H - pad - bh;
    g.fillStyle = "rgba(255,255,255,0.88)"; g.fillRect(x, y, bw, bh);
    o.metrics.forEach(([l, v], i) => {
      g.fillStyle = "#4b4f56"; g.textAlign = "left"; g.fillText(l, x + 18 * k, y + 34 * k + i * lh);
      g.fillStyle = "#1d1f23"; g.textAlign = "right"; g.fillText(v, x + bw - 18 * k, y + 34 * k + i * lh);
    });
    g.textAlign = "left";
  }
  g.font = `400 ${14 * k}px "Geist", system-ui, sans-serif`;
  g.fillStyle = "rgba(29,31,35,0.75)";
  g.fillText(o.credit, pad, H - 12 * k);
}

/** Render the presentation image at full size (PNG bytes). */
export async function renderPresentation(s: Scene3D, p: Presentation, o: Overlay, maxWidth?: number): Promise<Uint8Array> {
  let [W, H] = PRESENTATION_SIZES[p.size] as readonly [number, number];
  if (maxWidth && W > maxWidth) { H = Math.round((H * maxWidth) / W); W = maxWidth; }
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const renderer = makeRenderer(canvas, { preserve: true });
  const max = renderer.capabilities.maxTextureSize;
  if (W > max || H > max) { renderer.dispose(); throw new Error(`This device can draw images up to ${max} pixels wide. Choose a smaller size.`); }
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0xf4f3ef, 1);
  const scene = new SunScene(s.model);
  try {
    if (s.drape) scene.setDrape(s.drape);
    prepare(scene, s, p);
    const focus = focusOf(s.parts, s.extra, s.model);
    const cam = placeCamera(p, focus, W / H);
    renderer.shadowMap.autoUpdate = true;
    renderer.render(scene.scene, cam);
    const out = document.createElement("canvas");
    out.width = W; out.height = H;
    const g = out.getContext("2d")!;
    g.drawImage(canvas, 0, 0);
    drawOverlay(g, W, H, p, o, cam, focus.target);
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
    if (!blob) throw new Error("The image could not be made.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    scene.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/** The live preview: the same view, at the panel's size, turned with the mouse. */
export function PresentationView({ s, p, onSaveView }: { s: Scene3D; p: Presentation; onSaveView: (azimuth: number, elevation: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ctx = useRef<{ scene: SunScene; render: () => void; renderer: THREE.WebGLRenderer; camera: THREE.Camera; controls: OrbitControls; focus: ReturnType<typeof focusOf> } | null>(null);
  const [failed, setFailed] = useState("");
  const [moved, setMoved] = useState(false);
  const live = useRef({ s, p });
  useEffect(() => { live.current = { s, p }; });

  /** Put the camera where the settings say, with orbit controls around the massing. */
  const aim = useCallback(() => {
    const c = ctx.current, box = wrap.current, el = canvas.current;
    if (!c || !box || !el) return;
    const { s: S, p: P } = live.current;
    prepare(c.scene, S, P);
    c.focus = focusOf(S.parts, S.extra, S.model);
    c.camera = placeCamera(P, c.focus, Math.max(0.2, box.clientWidth / Math.max(1, box.clientHeight)));
    c.controls?.dispose();
    const controls = new OrbitControls(c.camera, el);
    controls.target.copy(c.focus.target);
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.addEventListener("change", () => { setMoved(true); c.render(); });
    controls.update();
    c.controls = controls;
    setMoved(false);
    c.render();
  }, []);

  // one renderer and scene per model; the camera follows the settings
  useEffect(() => {
    const el = canvas.current, box = wrap.current;
    if (!el || !box) return;
    let renderer: THREE.WebGLRenderer;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- WebGL can only be tried once the canvas exists
    try { renderer = makeRenderer(el); } catch (e) { setFailed(e instanceof Error ? e.message : "WebGL is not available."); return; }
    renderer.setClearColor(0xf4f3ef, 1);
    const scene = new SunScene(s.model);
    if (s.drape) scene.setDrape(s.drape);
    const state = { scene, renderer, render: () => {}, camera: new THREE.PerspectiveCamera() as THREE.Camera, controls: null as unknown as OrbitControls, focus: focusOf([], [], s.model) };
    let frame = 0;
    state.render = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const w = box.clientWidth, h = box.clientHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(w, h, false);
        renderer.shadowMap.autoUpdate = scene.shadowsDirty;
        scene.shadowsDirty = false;
        renderer.render(scene.scene, state.camera);
      });
    };
    ctx.current = state as typeof ctx.current;
    const ro = new ResizeObserver(() => { aim(); });
    ro.observe(box);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); state.controls?.dispose(); scene.dispose(); renderer.dispose(); ctx.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is rebuilt only for a new model; the rest follows through aim()
  }, [s.model]);

  useEffect(() => { aim(); }, [s, p, aim]);

  const save = () => {
    const c = ctx.current;
    if (!c) return;
    const d = c.camera.position.clone().sub(c.focus.target);
    const az = ((Math.atan2(d.x, d.y) * 180) / Math.PI + 360) % 360;
    const el = (Math.atan2(d.z, Math.hypot(d.x, d.y)) * 180) / Math.PI;
    onSaveView(Math.round(az), Math.round(Math.max(5, Math.min(90, el))));
  };

  return (
    <div ref={wrap} className="relative size-full bg-[#f4f3ef]" data-testid="presentation-view">
      {failed ? <div className="grid size-full place-items-center p-6 text-sm text-muted">{failed}</div> : <canvas ref={canvas} className="block size-full" aria-label="Presentation preview: drag to turn, scroll to zoom" />}
      {moved && <button type="button" onClick={save} className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg shadow-float">Use this view</button>}
      <p className="pointer-events-none absolute left-3 top-3 rounded-md bg-surface/90 px-2 py-1 text-[11px] text-muted shadow-soft">Preview · the image adds the title, north arrow and figures</p>
    </div>
  );
}

export type { LngLat };
