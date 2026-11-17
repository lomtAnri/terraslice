"use client";

import { Armchair, Building2, Circle, Eraser, Grid3x3, RotateCw, Hand, Magnet, Maximize2, Minimize2, Minus, MousePointer2, Move3d, MoveHorizontal, Pentagon, Redo2, Route, Ruler, Save, Scan, ScanSearch, Spline, Square, SquareParking, TreeDeciduous, Trees, Type, Undo2, Upload, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { XY } from "@/lib/geo/types";
import {
  alongPath, atDistance, bbox, calibration, constrain, dimGeometry, fitSimilarity, groupElements, hits, inBox, makeElement, parkingRow, PointIndex, r3, ringArea, rotate, roundPt, segments, simScale, snapPoint, snapSpecial, snapTargets, textBox, transformElement, translate, ungroupElements, unionBox, withGroups,
  PARK_ANGLES, TREE_KINDS, type Box, type ParkAngle, type Plan, type PlanElement, type Similarity, type Snap, type TreeKind,
} from "@/lib/plan/model";
import { SYMBOL_NAME, SYMBOLS, type SymbolKind } from "@/lib/plan/symbols";
import { drawDim, drawElements, drawPresentation, drawUnderlay, pathOf, type PresentExtras, type PresentScene, type UnderlayGroup, type UnderText } from "./render";

/**
 * The site plan canvas: a vector drawing in metres over a pale copy of the site (map layers,
 * parcel, imported files). Canvas 2D with paths cached per element; the view, the shape being
 * drawn and drags live in refs so the rest of the studio does not re-render while the mouse moves.
 */

export type PlanTool = "select" | "hand" | "line" | "polyline" | "polygon" | "rect" | "circle" | "text" | "building" | "tree" | "treerow" | "parking" | "erase" | "rotate" | "measure" | "calibrate" | "align" | "dim" | "road" | "symbol";
export const TOOL_KEYS: Record<string, PlanTool> = { v: "select", h: "hand", l: "line", p: "polyline", g: "polygon", r: "rect", c: "circle", t: "text", b: "building", e: "tree", w: "treerow", k: "parking", x: "erase", o: "rotate", m: "measure", d: "dim", a: "road", y: "symbol" };
/** tools that act on the selection with control points */
const REF_TOOLS: PlanTool[] = ["calibrate", "align"];

export type SaveState = "saved" | "unsaved" | "saving" | "failed" | "local";
const DRAW_TOOLS: PlanTool[] = ["line", "polyline", "polygon", "rect", "circle", "text", "building", "tree", "treerow", "parking", "dim", "road", "symbol"];
/** tools that collect corners until Enter, a double-click or the first corner again */
const PATH_TOOLS: PlanTool[] = ["polyline", "polygon", "building", "treerow", "road"];
const TREE_NAMES: Record<TreeKind, string> = { broadleaf: "Broadleaf", round: "Round", conifer: "Conifer", blossom: "Blossom" };

export type { UnderlayGroup };
export interface Underlay {
  groups: UnderlayGroup[];
  texts: UnderText[];
  /** the surroundings styled for the presentation view, and the parcel and files over them */
  scene: PresentScene | null;
  extras: PresentExtras;
  /** vertices to snap to (parcel, buildings, files) */
  points: PointIndex | null;
  edges: [XY, XY][];
  /** what to frame at first */
  fit: Box | null;
}

export interface PlanEditorProps {
  plan: Plan;
  underlay: Underlay;
  tool: PlanTool;
  setTool: (t: PlanTool) => void;
  selection: string[];
  setSelection: (ids: string[]) => void;
  /** a change to undo later; `key` merges quick repeats (a slider) into one step */
  onCommit: (plan: Plan, key?: string) => void;
  /** a change that is not a drawing step (snap settings) */
  onPrefs: (patch: Partial<Plan>) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** delete, duplicate, copy and paste the selection (shared with the panel) */
  actions: { remove: () => void; duplicate: () => void; copy: () => void; paste: () => void; selectAll: () => void; nudge: (dx: number, dy: number) => void };
  /** files dropped on the canvas or chosen with Import, with the view's centre and width to place them */
  onImport?: (files: File[], at: { center: XY; width: number }) => void;
  onSave?: () => void;
  saveState?: SaveState;
  /** bumps when placed pictures finish loading, so the canvas draws them */
  imagesVersion?: number;
  /** frame this box when `n` changes (after an import) */
  focus?: { box: Box; n: number } | null;
}

interface View { cx: number; cy: number; s: number }
type Drag =
  | { kind: "pan"; x: number; y: number; cx: number; cy: number }
  | { kind: "move"; start: XY; orig: PlanElement[]; moved: boolean }
  | { kind: "vertex"; id: string; i: number; orig: PlanElement; moved: boolean }
  | { kind: "box"; a: [number, number]; b: [number, number]; add: boolean }
  /** the eraser: a dragged box clears an area, a click takes one tree */
  | { kind: "erase"; a: [number, number]; b: [number, number] };

const ACCENT = "#1f6feb";
const NICE = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
/** What the measure tool shows: the last segment, the total and, for three points or more, the area. */
function measureText(pts: XY[], done: boolean): string {
  if (!pts.length) return "Click points to measure · Enter closes the area · Esc clears";
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const last = pts.length > 1 ? Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]) : 0;
  const parts = [pts.length > 2 ? `total ${fmt(total)} m` : `${fmt(last)} m`];
  if (pts.length > 2) parts.unshift(`${fmt(last)} m`);
  if (pts.length > 2) parts.push(`${done ? "area" : "area if closed"} ${fmt(ringArea(pts))} m²`, `perimeter ${fmt(total + Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]))} m`);
  return parts.join(" · ");
}

/** The corners a single selected element can be dragged by. */
function handlesOf(e: PlanElement): XY[] {
  if (e.kind === "circle" || e.kind === "tree") return [e.pts[0], [e.pts[0][0] + (e.r ?? 0), e.pts[0][1]]];
  if (e.kind === "text" || e.kind === "symbol") return [];
  if (e.kind === "dim") { const d = dimGeometry(e); return [e.pts[0], e.pts[1], [(d.a2[0] + d.b2[0]) / 2, (d.a2[1] + d.b2[1]) / 2]]; }
  return e.pts;
}

/** Signed distance of p from the line through a and b (+ on the left of a→b). */
const sideDist = (a: XY, b: XY, p: XY) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L; };

/** The dimension being drawn: its two points, and the cursor setting how far it stands off. */
function dimDraft(d: XY[], cur: XY, size = 0.5): PlanElement | null {
  const a = d[0], b = d[1] ?? cur;
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return null;

  return { id: "draft", layer: "notes", kind: "dim", pts: [a, b], offset: d[1] ? sideDist(a, b, cur) : 0, size, stroke: "#1f6feb", width: 0.18, dash: "solid", fill: null, fillOpacity: 1, opacity: 1 };
}

/** A dimension's text height: a round size about 11 px tall at the zoom it is drawn at. */
const dimSize = (s: number) => Math.max(0.1, NICE.find((n) => n * s >= 11) ?? 1);

const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 1 }) : v.toFixed(Math.abs(v) < 10 ? 2 : 1));

export function PlanEditor(props: PlanEditorProps) {
  const cv = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  useEffect(() => { live.current = props; });
  const view = useRef<View | null>(null);
  const st = useRef({
    draft: [] as XY[], cursor: null as XY | null, raw: null as XY | null, snap: null as Snap | null, drag: null as Drag | null,
    typed: "", space: false, shift: false, overrides: new Map<string, PlanElement>(), screen: null as [number, number] | null,
    /** rotating, AutoCAD style: the base point, the shapes as they were, and the angle shown */
    rot: null as null | { base: XY; orig: PlanElement[]; angle: number },
    /** calibrating: two points on the selection; aligning: pairs of (point on the selection, where it belongs) */
    cal: [] as XY[],
    ali: [] as XY[],
    /** measuring: the points clicked, and whether the measure is finished */
    meas: [] as XY[],
    measDone: false,
  });
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [zoomLabel, setZoomLabel] = useState("");
  const [hud, setHud] = useState({ cursor: null as XY | null, typed: "", readout: "" });
  const [textEdit, setTextEdit] = useState<{ at: XY; left: number; top: number; id: string | null; value: string; size: number } | null>(null);
  const raf = useRef(0);
  const redrawRef = useRef<() => void>(() => {});
  /** the presentation drawn once per view; panning shows it moved until it is drawn again */
  const pres = useRef<{ canvas: HTMLCanvasElement; v: View; W: number; H: number; dpr: number; version: number } | null>(null);
  const presVersion = useRef(0);
  const presTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // underlay paths in plan metres, built once per underlay
  const under = useMemo(() => props.underlay.groups.map((g) => {
    const p = new Path2D();
    for (const r of g.rings) { r.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (g.closed) p.closePath(); }
    return { g, p };
  }), [props.underlay]);
  const underRef = useRef(under);
  useEffect(() => { underRef.current = under; });

  // --- view --------------------------------------------------------------------------------------
  const size = () => { const c = cv.current; return c ? { W: c.clientWidth, H: c.clientHeight } : { W: 1, H: 1 }; };
  const toWorld = (sx: number, sy: number): XY => { const v = view.current!, { W, H } = size(); return [v.cx + (sx - W / 2) / v.s, v.cy - (sy - H / 2) / v.s]; };
  const toScreen = (p: XY): [number, number] => { const v = view.current!, { W, H } = size(); return [W / 2 + (p[0] - v.cx) * v.s, H / 2 - (p[1] - v.cy) * v.s]; };

  const fitTo = useCallback((b: Box | null) => {
    const c = cv.current;
    if (!c) return;
    const W = c.clientWidth || 800, H = c.clientHeight || 600;
    const box = b && b[2] > b[0] ? b : [-50, -50, 50, 50] as Box;
    const w = Math.max(5, box[2] - box[0]), h = Math.max(5, box[3] - box[1]);
    view.current = { cx: (box[0] + box[2]) / 2, cy: (box[1] + box[3]) / 2, s: Math.min((W - 120) / w, (H - 120) / h) };
  }, []);

  const contentBox = useCallback((): Box | null => {
    const P = live.current;
    const visible = new Set(P.plan.layers.filter((l) => l.visible).map((l) => l.id));
    return unionBox([...P.plan.elements.filter((e) => visible.has(e.layer)).map(bbox), ...(P.underlay.fit ? [P.underlay.fit] : [])]);
  }, []);

  // --- render ------------------------------------------------------------------------------------
  const render = useCallback(() => {
    const c = cv.current, v = view.current;
    if (!c || !v) return;
    const P = live.current, S = st.current;
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
    const sx = (x: number) => W / 2 + (x - v.cx) * v.s, sy = (y: number) => H / 2 - (y - v.cy) * v.s;
    const world = () => g.setTransform(v.s * dpr, 0, 0, -v.s * dpr, (W / 2 - v.cx * v.s) * dpr, (H / 2 + v.cy * v.s) * dpr);
    const screen = () => g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const presenting = P.plan.style.view === "presentation";
    // grid: a step about 14 px wide, every fifth line darker
    if (P.plan.show.grid && !presenting) {
      const step = NICE.find((n) => n * v.s >= 14) ?? 10000;
      const [x0, y1] = toWorld(0, 0), [x1, y0] = toWorld(W, H);
      for (const major of [false, true]) {
        const k = major ? step * 5 : step;
        g.beginPath();
        for (let x = Math.ceil(x0 / k) * k; x <= x1; x += k) { const X = Math.round(sx(x)) + 0.5; g.moveTo(X, 0); g.lineTo(X, H); }
        for (let y = Math.ceil(y0 / k) * k; y <= y1; y += k) { const Y = Math.round(sy(y)) + 0.5; g.moveTo(0, Y); g.lineTo(W, Y); }
        g.strokeStyle = major ? "#e6e8eb" : "#f3f4f6"; g.lineWidth = 1; g.stroke();
      }
    }

    if (presenting) {
      // the full presentation for this view, or the last one moved into place while the view changes
      const cache = pres.current;
      const usable = cache && cache.version === presVersion.current && cache.dpr === dpr;
      const same = usable && cache.W === W && cache.H === H && cache.v.cx === v.cx && cache.v.cy === v.cy && cache.v.s === v.s;
      if (same) g.drawImage(cache.canvas, 0, 0, W, H);
      else if (usable) {
        const k = v.s / cache.v.s;
        const ox = W / 2 + (cache.v.cx - v.cx) * v.s - (cache.W / 2) * k, oy = H / 2 - (cache.v.cy - v.cy) * v.s - (cache.H / 2) * k;
        g.drawImage(cache.canvas, ox, oy, cache.W * k, cache.H * k);
        if (presTimer.current) clearTimeout(presTimer.current);
        presTimer.current = setTimeout(() => { pres.current = null; redrawRef.current(); }, 140);
      } else {
        const off = document.createElement("canvas");
        off.width = Math.round(W * dpr); off.height = Math.round(H * dpr);
        drawPresentation(off.getContext("2d")!, { cx: v.cx, cy: v.cy, s: v.s, W, H }, dpr, P.plan, P.underlay.scene, P.underlay.extras);
        pres.current = { canvas: off, v: { ...v }, W, H, dpr, version: presVersion.current };
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(off, 0, 0);
        screen();
      }
      // shapes being moved: their outlines over the picture until they are dropped
      if (S.overrides.size) {
        world(); g.strokeStyle = "#1f2328"; g.lineWidth = 1.2 / v.s;
        for (const e of S.overrides.values()) g.stroke(pathOf(e));
        screen();
      }
    } else {
      drawUnderlay(g, { cx: v.cx, cy: v.cy, s: v.s, W, H }, dpr, underRef.current, P.underlay.texts);
      drawElements(g, { cx: v.cx, cy: v.cy, s: v.s, W, H }, dpr, P.plan, S.overrides);
    }

    // selection: outlines, and the corners of a single shape to drag
    const sel = new Set(P.selection);
    const selected = P.plan.elements.filter((e) => sel.has(e.id)).map((e) => S.overrides.get(e.id) ?? e);
    world();
    g.strokeStyle = ACCENT; g.lineWidth = 1.6 / v.s;
    for (const e of selected) {
      if (e.kind === "text") { const b = textBox(e); g.beginPath(); b.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); }
      else g.stroke(pathOf(e));
    }
    screen();
    if (selected.length > 1) {
      const b = unionBox(selected.map(bbox))!;
      g.setLineDash([4, 3]); g.strokeStyle = ACCENT; g.lineWidth = 1;
      g.strokeRect(sx(b[0]) - 4, sy(b[3]) - 4, sx(b[2]) - sx(b[0]) + 8, sy(b[1]) - sy(b[3]) + 8);
      g.setLineDash([]);
    }
    if (selected.length === 1 && P.tool === "select") {
      const e = selected[0];
      const handles = handlesOf(e);
      if (e.kind === "polyline" || e.kind === "polygon" || e.kind === "line" || e.kind === "road") {
        for (const [a, b] of segments(e)) {
          const x = sx((a[0] + b[0]) / 2), y = sy((a[1] + b[1]) / 2);
          g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fillStyle = "rgba(31,111,235,0.35)"; g.fill();
        }
      }
      for (const p of handles) {
        const x = sx(p[0]), y = sy(p[1]);
        g.fillStyle = "#ffffff"; g.strokeStyle = ACCENT; g.lineWidth = 1.5;
        g.fillRect(x - 4, y - 4, 8, 8); g.strokeRect(x - 4, y - 4, 8, 8);
      }
    }

    // the shape being drawn
    const cur = S.cursor;
    if (S.draft.length && cur && DRAW_TOOLS.includes(P.tool)) {
      const d = S.draft;
      g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.setLineDash([6, 4]);
      g.beginPath();
      if (P.tool === "parking") {
        const row = parkingRow({ ...makeElement("parking", P.plan.layers[0], [d[0], cur]), depth: P.plan.tools.depth, bay: P.plan.tools.bay, side: S.shift ? -1 : 1, parkAngle: P.plan.tools.parkAngle, accessible: P.plan.tools.accessible });
        row.outline.forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y)))); g.closePath();
        for (const [a, b2] of row.dividers) { g.moveTo(sx(a[0]), sy(a[1])); g.lineTo(sx(b2[0]), sy(b2[1])); }
      } else if (P.tool === "rect") {
        const [a] = d; g.rect(sx(Math.min(a[0], cur[0])), sy(Math.max(a[1], cur[1])), Math.abs(cur[0] - a[0]) * v.s, Math.abs(cur[1] - a[1]) * v.s);
      } else if (P.tool === "dim") {
        g.setLineDash([]);
        const draftDim = dimDraft(d, cur, dimSize(v.s));
        if (draftDim) drawDim(g, { cx: v.cx, cy: v.cy, s: v.s, W, H }, dpr, draftDim, 0.9);
        screen();
        g.setLineDash([6, 4]); g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.beginPath();
      } else if (P.tool === "road") {
        const rw = P.plan.tools.roadWidth;
        g.setLineDash([]);
        g.save(); g.strokeStyle = "rgba(107,111,118,0.28)"; g.lineWidth = rw * v.s; g.lineJoin = "round"; g.lineCap = "butt";
        g.beginPath(); [...d, cur].forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y)))); g.stroke(); g.restore();
        g.setLineDash([6, 4]); g.beginPath();
        [...d, cur].forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y))));
      } else if (P.tool === "circle") {
        g.arc(sx(d[0][0]), sy(d[0][1]), Math.hypot(cur[0] - d[0][0], cur[1] - d[0][1]) * v.s, 0, Math.PI * 2);
        g.moveTo(sx(d[0][0]), sy(d[0][1])); g.lineTo(sx(cur[0]), sy(cur[1]));
      } else {
        [...d, cur].forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y))));
        if ((P.tool === "polygon" || P.tool === "building") && d.length >= 2) g.lineTo(sx(d[0][0]), sy(d[0][1]));
      }
      g.stroke(); g.setLineDash([]);
      if (P.tool === "treerow") {
        // where the trees will stand
        g.strokeStyle = "#3f8f4a"; g.lineWidth = 1;
        for (const p of alongPath([...d, cur], P.plan.tools.spacing)) { g.beginPath(); g.arc(sx(p[0]), sy(p[1]), P.plan.tools.treeR * v.s, 0, Math.PI * 2); g.stroke(); }
      }
      for (const p of d) { g.fillStyle = ACCENT; g.fillRect(sx(p[0]) - 2.5, sy(p[1]) - 2.5, 5, 5); }
    }

    // rotating: the base point and a line to the cursor, with the angle from east
    if (S.rot && P.tool === "rotate") {
      const [bx0, by0] = toScreen(S.rot.base);
      g.strokeStyle = ACCENT; g.lineWidth = 1.2; g.setLineDash([6, 4]);
      if (cur) { g.beginPath(); g.moveTo(bx0, by0); g.lineTo(sx(cur[0]), sy(cur[1])); g.stroke(); }
      g.beginPath(); g.moveTo(bx0, by0); g.lineTo(bx0 + 60, by0); g.stroke(); g.setLineDash([]);
      const a = (S.rot.angle * Math.PI) / 180;
      g.beginPath(); g.arc(bx0, by0, 26, -Math.max(a, 0), -Math.min(a, 0)); g.stroke();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(bx0, by0, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    // measuring, calibrating and aligning: their points and lines
    const mark = (p: XY, label?: string, color = ACCENT) => {
      const [x, y] = toScreen(p);
      g.fillStyle = "#ffffff"; g.strokeStyle = color; g.lineWidth = 1.6;
      g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      if (label) { g.font = "bold 11px Helvetica, Arial, sans-serif"; g.fillStyle = color; g.fillText(label, x + 7, y - 7); }
    };
    if (P.tool === "measure" && S.meas.length) {
      const pts = S.measDone || !cur ? S.meas : [...S.meas, cur];
      g.strokeStyle = "#e5532a"; g.lineWidth = 1.6; g.setLineDash([6, 4]);
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y))));
      if (S.measDone && pts.length > 2) g.closePath();
      g.stroke(); g.setLineDash([]);
      if (S.measDone && pts.length > 2) { g.fillStyle = "rgba(229,83,42,0.08)"; g.fill(); }
      S.meas.forEach((p) => mark(p, undefined, "#e5532a"));
    }
    if (P.tool === "calibrate" && S.cal.length) {
      const pts = S.cal.length < 2 && cur ? [...S.cal, cur] : S.cal;
      g.strokeStyle = ACCENT; g.lineWidth = 1.6; g.setLineDash([6, 4]);
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y)))); g.stroke(); g.setLineDash([]);
      S.cal.forEach((p, i) => mark(p, i ? "B" : "A"));
    }
    if (P.tool === "align" && S.ali.length) {
      for (let i = 0; i < S.ali.length; i += 2) {
        const a = S.ali[i], b = S.ali[i + 1] ?? (cur && i === S.ali.length - 1 ? cur : null);
        if (b) {
          g.strokeStyle = "#2f9e44"; g.lineWidth = 1.6; g.setLineDash([6, 4]);
          g.beginPath(); g.moveTo(sx(a[0]), sy(a[1])); g.lineTo(sx(b[0]), sy(b[1])); g.stroke(); g.setLineDash([]);
        }
        mark(a, `${i / 2 + 1}`);
        if (S.ali[i + 1]) mark(S.ali[i + 1], `${i / 2 + 1}′`, "#2f9e44");
      }
    }

    // where the cursor snaps
    if (S.snap && S.cursor && P.tool !== "hand") {
      const [x, y] = toScreen(S.snap.p);
      g.strokeStyle = "#e5532a"; g.lineWidth = 1.6; g.beginPath();
      if (S.snap.kind === "point") g.rect(x - 5, y - 5, 10, 10);
      else if (S.snap.kind === "mid") { g.moveTo(x, y - 6); g.lineTo(x + 6, y + 5); g.lineTo(x - 6, y + 5); g.closePath(); }
      else if (S.snap.kind === "center") g.arc(x, y, 5.5, 0, Math.PI * 2);
      else if (S.snap.kind === "edge") { g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); }
      else if (S.snap.kind === "inter") { g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.rect(x - 3, y - 3, 6, 6); }
      else if (S.snap.kind === "perp") { g.moveTo(x - 6, y + 5); g.lineTo(x + 6, y + 5); g.moveTo(x - 6, y + 5); g.lineTo(x - 6, y - 7); g.moveTo(x - 6, y - 1); g.lineTo(x, y - 1); g.lineTo(x, y + 5); }
      else { g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); }
      g.stroke();
    }

    // box selection: left to right takes what is wholly inside, right to left what it touches
    const dr = S.drag;
    if (dr?.kind === "erase") {
      const x = Math.min(dr.a[0], dr.b[0]), y = Math.min(dr.a[1], dr.b[1]), w = Math.abs(dr.b[0] - dr.a[0]), h = Math.abs(dr.b[1] - dr.a[1]);
      g.fillStyle = "rgba(229,83,42,0.12)"; g.strokeStyle = "#e5532a"; g.lineWidth = 1.2; g.setLineDash([6, 4]);
      g.fillRect(x, y, w, h); g.strokeRect(x + 0.5, y + 0.5, w, h); g.setLineDash([]);
    }
    if (dr?.kind === "box") {
      const crossing = dr.b[0] < dr.a[0];
      g.fillStyle = crossing ? "rgba(47,158,68,0.08)" : "rgba(31,111,235,0.08)";
      g.strokeStyle = crossing ? "#2f9e44" : ACCENT; g.lineWidth = 1; g.setLineDash(crossing ? [5, 3] : []);
      const x = Math.min(dr.a[0], dr.b[0]), y = Math.min(dr.a[1], dr.b[1]), w = Math.abs(dr.b[0] - dr.a[0]), h = Math.abs(dr.b[1] - dr.a[1]);
      g.fillRect(x, y, w, h); g.strokeRect(x + 0.5, y + 0.5, w, h); g.setLineDash([]);
    }

    // scale bar and north
    const bar = NICE.find((n) => n * v.s >= 70) ?? 10000;
    const bx = 16, by = H - 44;
    g.fillStyle = "#1f2328"; g.fillRect(bx, by, bar * v.s, 3);
    g.fillRect(bx, by - 5, 1.5, 8); g.fillRect(bx + bar * v.s - 1.5, by - 5, 1.5, 8);
    g.font = "11px Helvetica, Arial, sans-serif"; g.fillText(bar >= 1000 ? `${bar / 1000} km` : `${bar} m`, bx + bar * v.s + 6, by + 4);
    g.beginPath(); g.moveTo(W - 26, 22); g.lineTo(W - 32, 40); g.lineTo(W - 26, 36); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(W - 26, 22); g.lineTo(W - 20, 40); g.lineTo(W - 26, 36); g.closePath(); g.strokeStyle = "#1f2328"; g.lineWidth = 1; g.stroke();
    g.font = "bold 11px Helvetica, Arial, sans-serif"; g.textAlign = "center"; g.fillText("N", W - 26, 16); g.textAlign = "left";
    // the screen scale, as on paper: 1:n with a screen pixel taken as 0.26 mm
    const n = Math.round(1000 / (v.s * 0.2646));
    setZoomLabel(`1:${n >= 10000 ? Math.round(n / 100) * 100 : n >= 1000 ? Math.round(n / 10) * 10 : n}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the view and props through refs
  }, []);

  const redraw = useCallback(() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(render); }, [render]);
  useEffect(() => { redrawRef.current = redraw; });
  // a new drawing or surroundings: the presentation is drawn again
  useEffect(() => { presVersion.current++; }, [props.plan, props.underlay, props.imagesVersion]);

  // first view, size changes and prop changes
  useEffect(() => {
    if (!view.current) fitTo(contentBox());
    redraw();
  }, [props.plan, props.underlay, props.selection, props.tool, props.imagesVersion, under, fitTo, contentBox, redraw]);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const ro = new ResizeObserver(() => redraw());
    ro.observe(c);
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); };
  }, [redraw]);

  // --- helpers -----------------------------------------------------------------------------------
  const tolM = () => 7 / (view.current?.s ?? 1);

  /** Snap a world point, leaving out the elements in `skip` (the ones being moved). */
  const snapAt = useCallback((p: XY, skip: Set<string> = new Set()): Snap | null => {
    const P = live.current, o = P.plan.snap, tol = tolM();
    const vis = new Set(P.plan.layers.filter((l) => l.visible).map((l) => l.id));
    // the plan's own points change with every edit, so they are checked directly
    let best: Snap | null = null, bd = tol;
    if (o.point || o.mid) {
      for (const e of P.plan.elements) {
        if (skip.has(e.id) || !vis.has(e.layer)) continue;
        const [x0, y0, x1, y1] = bbox(e);
        if (p[0] < x0 - tol || p[0] > x1 + tol || p[1] < y0 - tol || p[1] > y1 + tol) continue;
        for (const t of snapTargets(e)) {
          if ((t.kind === "mid" && !o.mid) || (t.kind !== "mid" && !o.point)) continue;
          const d = Math.hypot(t.p[0] - p[0], t.p[1] - p[1]) * (t.kind === "mid" ? 1.15 : 1);
          if (d <= bd) { bd = d; best = t; }
        }
      }
    }
    const fromUnder = snapPoint(p, tol, { ...o, edge: false, grid: false }, P.underlay.points, []);
    if (fromUnder && (!best || Math.hypot(fromUnder.p[0] - p[0], fromUnder.p[1] - p[1]) < bd)) best = fromUnder;
    if (best && best.kind !== "mid") return best;
    const edges: [XY, XY][] = [];
    if (o.edge || o.inter || o.perp) {
      for (const e of P.plan.elements) {
        if (skip.has(e.id) || !vis.has(e.layer) || e.kind === "text" || e.kind === "image") continue;
        const [x0, y0, x1, y1] = bbox(e);
        if (p[0] < x0 - tol || p[0] > x1 + tol || p[1] < y0 - tol || p[1] > y1 + tol) continue;
        edges.push(...segments(e));
      }
      edges.push(...P.underlay.edges);
    }
    // crossings beat midpoints; perpendicular feet need the point being drawn from
    const S = st.current;
    const from = DRAW_TOOLS.includes(P.tool) && S.draft.length ? S.draft[S.draft.length - 1] : null;
    const special = snapSpecial(p, tol, edges, o, from);
    if (special && (special.kind === "inter" || !best)) return special;
    if (best) return best;
    return snapPoint(p, tol, { ...o, point: false, mid: false }, null, o.edge ? edges : []);
  }, []);

  const pick = useCallback((p: XY): PlanElement | null => {
    const P = live.current;
    const usable = new Set(P.plan.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
    const order = new Map(P.plan.layers.map((l, i) => [l.id, i]));
    const tol = tolM();
    let best: PlanElement | null = null, bo = -1, bi = -1;
    P.plan.elements.forEach((e, i) => {
      if (!usable.has(e.layer) || e.locked || !hits(e, p, tol)) return;
      const o = order.get(e.layer) ?? 0;
      if (o > bo || (o === bo && i > bi)) { best = e; bo = o; bi = i; }
    });
    return best;
  }, []);

  const commitElement = useCallback((e: PlanElement) => {
    const P = live.current;
    P.onCommit({ ...P.plan, elements: [...P.plan.elements, e] });
    P.setSelection([e.id]);
  }, []);

  /** The layer a new element goes on: site elements to their usual layer when it is there and open, otherwise the highlighted one. */
  const activeLayer = () => {
    const P = live.current;
    const home = P.tool === "tree" || P.tool === "treerow" || P.tool === "erase" || P.tool === "symbol" ? "landscape" : P.tool === "parking" || P.tool === "road" ? "roads" : P.tool === "building" ? "buildings" : P.tool === "dim" ? "notes" : null;
    const own = home ? P.plan.layers.find((l) => l.id === home && l.visible && !l.locked) : undefined;
    return own ?? P.plan.layers.find((l) => l.id === P.plan.active) ?? P.plan.layers[0];
  };

  /** Turn the shapes being rotated to `deg` (anticlockwise from east) around the base point. */
  const rotateTo = useCallback((deg: number) => {
    const S = st.current, r = S.rot;
    if (!r) return;
    r.angle = deg;
    S.overrides.clear();
    for (const e of r.orig) S.overrides.set(e.id, rotate(e, r.base, deg));
    setHud((h) => ({ ...h, readout: `Rotate ${(((deg % 360) + 540) % 360 - 180).toFixed(1)}°` }));
  }, []);
  const finishRotate = useCallback((commit: boolean) => {
    const P = live.current, S = st.current, r = S.rot;
    S.rot = null; S.typed = "";
    const changed = commit && r && Math.abs(r.angle) > 1e-9 ? new Map(S.overrides) : null;
    S.overrides.clear();
    if (changed?.size) P.onCommit({ ...P.plan, elements: P.plan.elements.map((e) => changed.get(e.id) ?? e) });
    setHud((h) => ({ ...h, typed: "", readout: commit && r ? `Rotated ${(((r.angle % 360) + 540) % 360 - 180).toFixed(1)}°` : "" }));
    // like AutoCAD, the command ends after one turn
    if (commit) P.setTool("select");
  }, []);

  const applySimilarity = (t: Similarity, message: string, scaled: boolean) => {
    const P = live.current;
    const usable = new Set(P.plan.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
    const ids = new Set(P.plan.elements.filter((e) => P.selection.includes(e.id) && usable.has(e.layer) && !e.locked).map((e) => e.id));
    if (!ids.size) return;
    P.onCommit({ ...P.plan, elements: P.plan.elements.map((e) => (ids.has(e.id) ? { ...transformElement(e, t), ...(e.kind === "image" && scaled ? { calibrated: true } : {}) } : e)) });
    setHud((h) => ({ ...h, readout: message }));
  };
  /** Scale the selection so the distance between the two picked points becomes `real` metres. */
  const applyCalibration = (real: number) => {
    const P = live.current, S = st.current;
    const [a, b] = S.cal;
    const t = a && b && real > 0 ? calibration(a, b, real, a) : null;
    if (!t) { setHud((h) => ({ ...h, readout: real > 0 ? "Pick two different points" : "Type the real distance in metres, then Enter" })); return; }
    applySimilarity(t, `Calibrated: ×${simScale(t).toPrecision(5)} (${fmt(Math.hypot(b[0] - a[0], b[1] - a[1]))} m → ${fmt(real)} m)`, true);
    S.cal = []; S.typed = ""; setHud((h) => ({ ...h, typed: "" }));
    P.setTool("select");
  };
  /** Move, turn and (unless the tool option says otherwise) scale the selection onto the target points. */
  const applyAlign = () => {
    const P = live.current, S = st.current;
    const n = Math.floor(S.ali.length / 2);
    const from = Array.from({ length: n }, (_, i) => S.ali[2 * i]), to = Array.from({ length: n }, (_, i) => S.ali[2 * i + 1]);
    const r = fitSimilarity(from, to, !P.plan.tools.alignScale);
    if (!r) { setHud((h) => ({ ...h, readout: "Pick at least two pairs of points: a point on the selection, then where it belongs" })); return; }
    const k = simScale(r.t);
    applySimilarity(r.t, `Aligned with ${n} pair${n > 1 ? "s" : ""}${P.plan.tools.alignScale ? ` · scale ×${k.toPrecision(5)}` : ""}${n > 2 ? ` · error ${fmt(r.rms)} m (largest ${fmt(Math.max(...r.residuals))} m)` : ""}`, P.plan.tools.alignScale);
    S.ali = [];
    P.setTool("select");
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const importFiles = (files: File[]) => {
    const P = live.current, v = view.current;
    if (!P.onImport || !v) return;
    const { W } = size();
    P.onImport(files, { center: [v.cx, v.cy], width: (W * 0.6) / v.s });
  };
  const zoomToSelection = () => {
    const P = live.current;
    const b = unionBox(P.plan.elements.filter((e) => P.selection.includes(e.id)).map(bbox));
    if (b) { fitTo(b); redraw(); }
  };

  /** The draft as an element, when it has enough points. */
  const finish = useCallback((closeIt = false) => {
    const P = live.current, S = st.current, d = S.draft;
    const layer = activeLayer();
    if (P.tool === "polyline" && d.length >= 2) commitElement(makeElement(closeIt && d.length >= 3 ? "polygon" : "polyline", layer, d));
    else if (P.tool === "polygon" && d.length >= 3) commitElement(makeElement("polygon", layer, d));
    else if (P.tool === "building" && d.length >= 3) {
      const t = P.plan.tools;
      commitElement(makeElement("polygon", layer, d, { role: "building", height: t.height, roof: t.roof, stroke: "#4a3b33", width: 0.35, fill: null }));
    } else if (P.tool === "road" && d.length >= 2) {
      const t = P.plan.tools;
      commitElement(makeElement("road", layer, d, { rw: t.roadWidth, material: t.roadSurface, centre: t.roadCentre, stroke: "#6b6f76", width: 0.25, fill: null }));
    } else if (P.tool === "treerow" && d.length >= 1) {
      const t = P.plan.tools;
      const spots = (d.length === 1 ? d : alongPath(d, t.spacing)).slice(0, 2000);
      const trees = spots.map((q) => makeElement("tree", layer, [q], { r: t.treeR, tree: t.tree, stroke: null, fill: null }));
      if (trees.length) { P.onCommit({ ...P.plan, elements: [...P.plan.elements, ...trees] }); P.setSelection(trees.map((x) => x.id)); }
    }
    S.draft = []; S.typed = "";
    setHud((h) => ({ ...h, typed: "", readout: "" }));
    redraw();
   
  }, [commitElement, redraw]);

  /** Add a point to the draft (from a click or a typed length). */
  const place = useCallback((p: XY) => {
    const P = live.current, S = st.current, d = S.draft, layer = activeLayer();
    if (layer.locked || !layer.visible) { S.draft = []; return; }
    if (P.tool === "line") {
      if (!d.length) S.draft = [p];
      else { if (Math.hypot(p[0] - d[0][0], p[1] - d[0][1]) > 1e-4) commitElement(makeElement("line", layer, [d[0], p])); S.draft = []; }
    } else if (P.tool === "tree") {
      const t = P.plan.tools;
      commitElement(makeElement("tree", layer, [p], { r: t.treeR, tree: t.tree, stroke: null, fill: null }));
      S.draft = [];
    } else if (P.tool === "symbol") {
      commitElement(makeElement("symbol", layer, [p], { symbol: P.plan.tools.symbol, size: 1, angle: 0, stroke: null, fill: null, width: 0 }));
      S.draft = [];
    } else if (P.tool === "dim") {
      if (!d.length) S.draft = [p];
      else if (d.length === 1) { if (Math.hypot(p[0] - d[0][0], p[1] - d[0][1]) > 1e-4) S.draft = [d[0], p]; }
      else {
        const draft = dimDraft(d, p, dimSize(view.current!.s));
        if (draft) commitElement(makeElement("dim", layer, [d[0], d[1]], { offset: r3(draft.offset ?? 0), size: r3(draft.size ?? 0.5), stroke: layer.color, width: 0.18, fill: null }));
        S.draft = [];
      }
    } else if (P.tool === "parking") {
      if (!d.length) S.draft = [p];
      else {
        const t = P.plan.tools;
        if (Math.hypot(p[0] - d[0][0], p[1] - d[0][1]) >= t.bay) commitElement(makeElement("parking", layer, [d[0], p], { depth: t.depth, bay: t.bay, side: S.shift ? -1 : 1, parkAngle: t.parkAngle, accessible: t.accessible || undefined, stroke: "#6b6f76", width: 0.25, fill: null }));
        S.draft = [];
      }
    } else if (PATH_TOOLS.includes(P.tool)) {
      const need = P.tool === "polyline" || P.tool === "treerow" || P.tool === "road" ? 2 : 3;
      if (d.length >= need && P.tool !== "treerow" && P.tool !== "road" && Math.hypot(p[0] - d[0][0], p[1] - d[0][1]) <= tolM()) { finish(true); return; }
      const last = d[d.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4) S.draft = [...d, p];
    } else if (P.tool === "rect") {
      if (!d.length) S.draft = [p];
      else {
        const a = d[0];
        if (Math.abs(p[0] - a[0]) > 1e-3 && Math.abs(p[1] - a[1]) > 1e-3) commitElement(makeElement("rect", layer, [a, [p[0], a[1]], p, [a[0], p[1]]]));
        S.draft = [];
      }
    } else if (P.tool === "circle") {
      if (!d.length) S.draft = [p];
      else { const r = Math.hypot(p[0] - d[0][0], p[1] - d[0][1]); if (r > 1e-3) commitElement(makeElement("circle", layer, [d[0]], { r: r3(r) })); S.draft = []; }
    }
    S.typed = "";
    setHud((h) => ({ ...h, typed: "" }));
    redraw();
   
  }, [commitElement, finish, redraw]);

  /** A typed value while drawing: a length (12.5), a length and angle (12.5<30), an offset (3,4), or for a rectangle its width and height. */
  const applyTyped = useCallback(() => {
    const P = live.current, S = st.current, d = S.draft, txt = S.typed.trim();
    S.typed = ""; setHud((h) => ({ ...h, typed: "" }));
    const last = d[d.length - 1];
    if (!txt || !last) return;
    const nums = txt.split(/[,;\s]+/).map(Number);
    const cur = S.cursor ?? [last[0] + 1, last[1]];
    if (P.tool === "dim" && d.length === 2 && nums.length === 1 && Number.isFinite(nums[0])) {
      // a typed stand-off, on the side the cursor is
      const sgn = Math.sign(sideDist(d[0], d[1], cur)) || 1;
      const L = Math.hypot(d[1][0] - d[0][0], d[1][1] - d[0][1]) || 1, n: XY = [-(d[1][1] - d[0][1]) / L, (d[1][0] - d[0][0]) / L];
      place([d[0][0] + n[0] * nums[0] * sgn, d[0][1] + n[1] * nums[0] * sgn]);
    } else if (P.tool === "rect" && nums.length === 2 && nums.every(Number.isFinite)) {
      const sxn = Math.sign(cur[0] - last[0]) || 1, syn = Math.sign(cur[1] - last[1]) || 1;
      place([last[0] + Math.abs(nums[0]) * sxn, last[1] + Math.abs(nums[1]) * syn]);
    } else if (P.tool === "circle" && nums.length === 1 && nums[0] > 0) {
      place([last[0] + nums[0], last[1]]);
    } else if (/</.test(txt)) {
      const [L, A] = txt.split("<").map(Number);
      if (Number.isFinite(L) && Number.isFinite(A)) place([last[0] + L * Math.cos((A * Math.PI) / 180), last[1] + L * Math.sin((A * Math.PI) / 180)]);
    } else if (nums.length === 2 && nums.every(Number.isFinite)) place([last[0] + nums[0], last[1] + nums[1]]);
    else if (nums.length === 1 && Number.isFinite(nums[0]) && nums[0] > 0) place(atDistance(last, cur, nums[0]));
  }, [place]);

  const readout = (p: XY | null): string => {
    const P = live.current, S = st.current, d = S.draft;
    if (P.tool === "measure") return measureText(S.measDone || !p ? S.meas : [...S.meas, p], S.measDone);
    if (P.tool === "calibrate") {
      if (!S.cal.length) return P.selection.length ? "Click the first of two points whose real distance you know" : "Select the drawing to calibrate, or click it";
      const q = S.cal[1] ?? p;
      return q ? `Measured ${fmt(Math.hypot(q[0] - S.cal[0][0], q[1] - S.cal[0][1]))} m${S.cal.length === 2 ? " · type the real distance in metres and press Enter" : ""}` : "";
    }
    if (P.tool === "align") {
      if (!P.selection.length) return "Select what to align, or click it";
      const n = S.ali.length;
      return n % 2 === 0 ? `${n / 2 ? `${n / 2} pair${n > 2 ? "s" : ""} · Enter to apply · ` : ""}click point ${n / 2 + 1} on the selection` : `now click where point ${(n + 1) / 2} belongs`;
    }
    if (!p || !d.length || !DRAW_TOOLS.includes(P.tool)) return "";
    const a = d[d.length - 1];
    if (P.tool === "rect") return `${fmt(Math.abs(p[0] - d[0][0]))} × ${fmt(Math.abs(p[1] - d[0][1]))} m`;
    if (P.tool === "parking") { const L = Math.hypot(p[0] - d[0][0], p[1] - d[0][1]); return `${fmt(L)} m · ${Math.floor(L / P.plan.tools.bay + 1e-6)} bays`; }
    if (P.tool === "treerow") return `${alongPath([...d, p], P.plan.tools.spacing).length} trees`;
    if (P.tool === "dim") return d.length === 1 ? `${fmt(Math.hypot(p[0] - d[0][0], p[1] - d[0][1]))} m · click the second point` : `${fmt(Math.hypot(d[1][0] - d[0][0], d[1][1] - d[0][1]))} m · stands off ${fmt(Math.abs(sideDist(d[0], d[1], p)))} m · click or type the offset`;
    if (P.tool === "road") { let L = 0; const q = [...d, p]; for (let i = 1; i < q.length; i++) L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return `${fmt(L)} m of road · ${fmt(P.plan.tools.roadWidth)} m wide`; }
    if (P.tool === "circle") return `radius ${fmt(Math.hypot(p[0] - d[0][0], p[1] - d[0][1]))} m`;
    const L = Math.hypot(p[0] - a[0], p[1] - a[1]);
    const ang = ((Math.atan2(p[1] - a[1], p[0] - a[0]) * 180) / Math.PI + 360) % 360;
    return `${fmt(L)} m · ${ang.toFixed(1)}°`;
  };

  // --- pointer -----------------------------------------------------------------------------------
  const onPointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const c = cv.current!;
    c.focus();
    const P = live.current, S = st.current;
    const r = c.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    const w = toWorld(x, y);
    if (ev.button === 1 || (ev.button === 0 && (S.space || P.tool === "hand"))) {
      S.drag = { kind: "pan", x, y, cx: view.current!.cx, cy: view.current!.cy };
      c.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (ev.button !== 0) return;
    if (P.tool === "select") {
      const sel = new Set(P.selection);
      // the corners of a single selected shape
      if (P.selection.length === 1) {
        const e = P.plan.elements.find((q) => q.id === P.selection[0]);
        const layer = e && P.plan.layers.find((l) => l.id === e.layer);
        if (e && layer && !layer.locked && !e.locked) {
          const tol = tolM();
          const handles = handlesOf(e);
          const i = handles.findIndex((h) => Math.hypot(h[0] - w[0], h[1] - w[1]) <= tol);
          if (i >= 0) { S.drag = { kind: "vertex", id: e.id, i, orig: e, moved: false }; c.setPointerCapture(ev.pointerId); return; }
          if (e.kind === "polyline" || e.kind === "polygon" || e.kind === "line" || e.kind === "road") {
            const segs = segments(e);
            const k = segs.findIndex(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - w[0], (a[1] + b[1]) / 2 - w[1]) <= tol);
            if (k >= 0) {
              // a new corner in the middle of a side
              const pts = [...e.pts]; pts.splice(k + 1, 0, roundPt(w));
              const grown: PlanElement = { ...e, kind: e.kind === "line" ? "polyline" : e.kind, pts };
              S.overrides.set(e.id, grown);
              S.drag = { kind: "vertex", id: e.id, i: k + 1, orig: grown, moved: true };
              c.setPointerCapture(ev.pointerId); redraw(); return;
            }
          }
        }
      }
      const hit = pick(w);
      if (hit) {
        let ids = P.selection;
        // a group is picked as a whole
        const members = withGroups(P.plan, [hit.id]);
        if (ev.shiftKey) { const drop = new Set(members); ids = sel.has(hit.id) ? P.selection.filter((i) => !drop.has(i)) : [...new Set([...P.selection, ...members])]; P.setSelection(ids); if (sel.has(hit.id)) return; }
        else if (!sel.has(hit.id)) { ids = members; P.setSelection(ids); }
        const moving = new Set(ids);
        const start = snapAt(w, moving)?.p ?? w;
        S.drag = { kind: "move", start, orig: P.plan.elements.filter((e) => moving.has(e.id)), moved: false };
      } else {
        S.drag = { kind: "box", a: [x, y], b: [x, y], add: ev.shiftKey };
      }
      c.setPointerCapture(ev.pointerId);
      return;
    }
    if (P.tool === "rotate") {
      if (S.rot) { finishRotate(true); redraw(); return; }
      const usable = new Set(P.plan.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
      const chosen = P.plan.elements.filter((e) => P.selection.includes(e.id) && usable.has(e.layer) && !e.locked);
      if (!chosen.length) {
        // nothing selected yet: a click picks the shape to turn
        const hit = pick(w);
        if (hit) P.setSelection([hit.id]);
        setHud((h) => ({ ...h, readout: hit ? "Now click the base point" : "Click a shape to rotate" }));
        redraw(); return;
      }
      S.rot = { base: snapAt(w)?.p ?? w, orig: chosen, angle: 0 };
      setHud((h) => ({ ...h, readout: "Turn with the mouse or type an angle · click to finish" }));
      redraw(); return;
    }
    if (P.tool === "erase") {
      S.drag = { kind: "erase", a: [x, y], b: [x, y] };
      c.setPointerCapture(ev.pointerId);
      return;
    }
    if (P.tool === "measure") {
      const at = S.snap?.p ?? w;
      if (S.measDone) { S.meas = []; S.measDone = false; }
      S.meas = [...S.meas, at];
      setHud((h) => ({ ...h, readout: readout(at) }));
      redraw(); return;
    }
    if (REF_TOOLS.includes(P.tool)) {
      const usable = new Set(P.plan.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
      if (!P.plan.elements.some((e) => P.selection.includes(e.id) && usable.has(e.layer) && !e.locked)) {
        const hit = pick(w);
        if (hit) P.setSelection([hit.id]);
        setHud((h) => ({ ...h, readout: hit ? (P.tool === "calibrate" ? "Now click the first of two points whose real distance you know" : "Now click point 1 on the selection") : "Click the drawing first" }));
        redraw(); return;
      }
      const at = S.snap?.p ?? w;
      if (P.tool === "calibrate") { if (S.cal.length < 2) S.cal = [...S.cal, at]; }
      else S.ali = [...S.ali, at];
      setHud((h) => ({ ...h, readout: readout(at) }));
      redraw(); return;
    }
    if (P.tool === "text") {
      // a text about 13 px tall at this zoom, in a round size
      const size = Math.max(0.1, NICE.find((n) => n * view.current!.s >= 13) ?? 1);
      const at = S.snap?.p ?? w;
      const [left, top] = toScreen(at);
      // the click would move the focus back to the canvas and close the box at once
      ev.preventDefault();
      setTimeout(() => setTextEdit({ at, left, top, id: null, value: "", size }), 0);
      return;
    }
    // drawing tools: a click places the next point
    place(S.cursor ?? w);
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const c = cv.current!, r = c.getBoundingClientRect();
    const x = ev.clientX - r.left, y = ev.clientY - r.top;
    const P = live.current, S = st.current;
    S.screen = [x, y]; S.shift = ev.shiftKey;
    const w = toWorld(x, y);
    S.raw = w;
    const d = S.drag;
    if (d?.kind === "pan") {
      const v = view.current!;
      v.cx = d.cx - (x - d.x) / v.s; v.cy = d.cy + (y - d.y) / v.s;
      redraw(); return;
    }
    if (d?.kind === "box" || d?.kind === "erase") { d.b = [x, y]; redraw(); return; }
    if (d?.kind === "move") {
      const skip = new Set(d.orig.map((e) => e.id));
      const sn = snapAt(w, skip);
      let to = sn?.p ?? w;
      if (ev.shiftKey) { const dx = to[0] - d.start[0], dy = to[1] - d.start[1]; to = Math.abs(dx) > Math.abs(dy) ? [to[0], d.start[1]] : [d.start[0], to[1]]; }
      const dx = to[0] - d.start[0], dy = to[1] - d.start[1];
      if (!d.moved && Math.hypot(dx, dy) * view.current!.s < 3) return;
      d.moved = true;
      S.overrides.clear();
      for (const e of d.orig) S.overrides.set(e.id, translate(e, dx, dy));
      S.snap = sn; S.cursor = to;
      setHud((h) => ({ ...h, cursor: to, readout: `moved ${fmt(Math.hypot(dx, dy))} m` }));
      redraw(); return;
    }
    if (d?.kind === "vertex") {
      const sn = snapAt(w, new Set([d.id]));
      let to = sn?.p ?? w;
      const e = d.orig;
      if (ev.shiftKey && e.kind !== "circle" && e.kind !== "tree" && e.pts.length > 1) { const prev = e.pts[(d.i - 1 + e.pts.length) % e.pts.length]; to = constrain(prev, to); }
      let next: PlanElement;
      if (e.kind === "circle" || e.kind === "tree") next = d.i === 0 ? { ...e, pts: [roundPt(to)] } : { ...e, r: r3(Math.hypot(to[0] - e.pts[0][0], to[1] - e.pts[0][1])) };
      else if (e.kind === "dim" && d.i === 2) next = { ...e, offset: r3(sideDist(e.pts[0], e.pts[1], to)) };
      else if (e.kind === "image") {
        // a picture keeps its proportions: the opposite corner holds still and the size follows the diagonal
        const o = e.pts[(d.i + 2) % 4], c0 = e.pts[d.i];
        const dx = c0[0] - o[0], dy = c0[1] - o[1], L2 = dx * dx + dy * dy;
        const k = Math.max(0.01, ((to[0] - o[0]) * dx + (to[1] - o[1]) * dy) / (L2 || 1));
        next = { ...transformElement(e, { a: k, b: 0, tx: o[0] - k * o[0], ty: o[1] - k * o[1] }), calibrated: false };
      }
      else if (e.kind === "rect" && e.pts.length === 4) {
        // a rectangle stays a rectangle: the opposite corner holds still
        const i = d.i, o = e.pts[(i + 2) % 4];
        const sharesY = Math.abs(e.pts[i][1] - e.pts[(i + 1) % 4][1]) < 1e-6;
        const pts = [...e.pts];
        pts[i] = to; pts[(i + 2) % 4] = o;
        pts[(i + 1) % 4] = sharesY ? [o[0], to[1]] : [to[0], o[1]];
        pts[(i + 3) % 4] = sharesY ? [to[0], o[1]] : [o[0], to[1]];
        next = { ...e, pts: pts.map(roundPt) };
      } else next = { ...e, pts: e.pts.map((q, j) => (j === d.i ? roundPt(to) : q)) };
      d.moved = true;
      S.overrides.set(d.id, next); S.snap = sn; S.cursor = to;
      const from = (e.kind === "circle" || e.kind === "tree") && d.i === 1 ? null : e.pts[Math.min(d.i, e.pts.length - 1)];
      const imgW = e.kind === "image" ? Math.hypot(next.pts[1][0] - next.pts[0][0], next.pts[1][1] - next.pts[0][1]) : 0;
      setHud((h) => ({ ...h, cursor: to, readout: e.kind === "image" ? `width ${fmt(imgW)} m (not calibrated)` : e.kind === "dim" ? `${fmt(Math.hypot(next.pts[1][0] - next.pts[0][0], next.pts[1][1] - next.pts[0][1]))} m` : from ? `corner moved ${fmt(Math.hypot(to[0] - from[0], to[1] - from[1]))} m` : `radius ${fmt(next.r ?? 0)} m` }));
      redraw(); return;
    }
    if (P.tool === "rotate" && S.rot) {
      const sn = snapAt(w, new Set(S.rot.orig.map((e) => e.id)));
      const p = sn?.p ?? w;
      let deg = (Math.atan2(p[1] - S.rot.base[1], p[0] - S.rot.base[0]) * 180) / Math.PI;
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      S.snap = sn; S.cursor = p;
      if (!S.typed) rotateTo(deg);
      setHud((h) => ({ ...h, cursor: p }));
      redraw(); return;
    }
    // hover: snapping and the live shape
    if (P.tool === "hand") { S.snap = null; S.cursor = w; setHud((h) => ({ ...h, cursor: w })); return; }
    const sn = P.tool === "select" ? null : snapAt(w);
    let p = sn?.p ?? w;
    if (ev.shiftKey && S.draft.length && P.tool !== "circle" && P.tool !== "parking") {
      const a = S.draft[S.draft.length - 1];
      if (P.tool === "rect") { const k = Math.max(Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1])); p = [a[0] + k * Math.sign(p[0] - a[0] || 1), a[1] + k * Math.sign(p[1] - a[1] || 1)]; }
      else p = constrain(a, p);
    }
    S.snap = sn; S.cursor = p;
    setHud((h) => ({ ...h, cursor: p, readout: P.tool === "rotate" ? h.readout : readout(p) }));
    redraw();
  };

  const onPointerUp = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const P = live.current, S = st.current, d = S.drag;
    S.drag = null;
    try { cv.current?.releasePointerCapture(ev.pointerId); } catch { /* not captured */ }
    if (!d) return;
    if (d.kind === "pan") { redraw(); return; }
    if (d.kind === "erase") {
      const layer = activeLayer();
      const trees = P.underlay.scene?.trees ?? [];
      const what = P.plan.tools.clears;
      if (layer.locked || !layer.visible) { redraw(); return; }
      if (Math.abs(d.b[0] - d.a[0]) < 4 && Math.abs(d.b[1] - d.a[1]) < 4) {
        // one tree: the one under the cursor, cleared by a small round area around it
        const w = toWorld(d.a[0], d.a[1]);
        let best = null as null | { p: XY; r: number }, bd = Infinity;
        for (const t of trees) { const dd = Math.hypot(t.p[0] - w[0], t.p[1] - w[1]); if (dd <= Math.max(t.r, tolM()) && dd < bd) { bd = dd; best = t; } }
        if (!best) { setHud((h) => ({ ...h, readout: "No tree there" })); redraw(); return; }
        const R = best.r * 0.6;
        const ring: XY[] = Array.from({ length: 10 }, (_, i) => [best!.p[0] + R * Math.cos((i / 10) * 2 * Math.PI), best!.p[1] + R * Math.sin((i / 10) * 2 * Math.PI)]);
        P.onCommit({ ...P.plan, elements: [...P.plan.elements, makeElement("clear", layer, ring, { clears: "trees", stroke: null, fill: null, width: 0 })] });
        setHud((h) => ({ ...h, readout: "Removed 1 tree" }));
        redraw(); return;
      }
      const a = toWorld(d.a[0], d.a[1]), b = toWorld(d.b[0], d.b[1]);
      const box: Box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
      const n = what === "buildings" ? 0 : trees.filter((t) => t.p[0] >= box[0] && t.p[0] <= box[2] && t.p[1] >= box[1] && t.p[1] <= box[3]).length;
      const area = makeElement("clear", layer, [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]], { clears: what, stroke: null, fill: null, width: 0 });
      P.onCommit({ ...P.plan, elements: [...P.plan.elements, area] });
      setHud((h) => ({ ...h, readout: what === "buildings" ? "Cleared the buildings there" : `Removed ${n} tree${n === 1 ? "" : "s"}${what === "all" ? " and the buildings" : ""}` }));
      redraw(); return;
    }
    if (d.kind === "box") {
      const crossing = d.b[0] < d.a[0];
      const a = toWorld(d.a[0], d.a[1]), b = toWorld(d.b[0], d.b[1]);
      const box: Box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
      const usable = new Set(P.plan.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
      const tiny = Math.abs(d.b[0] - d.a[0]) < 3 && Math.abs(d.b[1] - d.a[1]) < 3;
      const found = tiny ? [] : withGroups(P.plan, P.plan.elements.filter((e) => usable.has(e.layer) && !e.locked && inBox(e, box, crossing)).map((e) => e.id));
      P.setSelection(d.add ? [...new Set([...P.selection, ...found])] : found);
      redraw(); return;
    }
    if (d.kind === "move" || d.kind === "vertex") {
      const changed = d.moved ? new Map(S.overrides) : null;
      S.overrides.clear();
      if (changed && changed.size) P.onCommit({ ...P.plan, elements: P.plan.elements.map((e) => changed.get(e.id) ?? e) });
      setHud((h) => ({ ...h, readout: "" }));
      redraw();
    }
  };

  const onDoubleClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const P = live.current, S = st.current;
    if (PATH_TOOLS.includes(P.tool)) {
      // the double-click's clicks placed the last point twice at most
      const d = S.draft;
      if (d.length >= 2 && Math.hypot(d[d.length - 1][0] - d[d.length - 2][0], d[d.length - 1][1] - d[d.length - 2][1]) <= tolM()) S.draft = d.slice(0, -1);
      finish();
      return;
    }
    if (P.tool === "select") {
      const r = cv.current!.getBoundingClientRect();
      const hit = pick(toWorld(ev.clientX - r.left, ev.clientY - r.top));
      if (hit?.kind === "text") {
        const [left, top] = toScreen(hit.pts[0]);
        ev.preventDefault();
        setTimeout(() => setTextEdit({ at: hit.pts[0], left, top, id: hit.id, value: hit.text ?? "", size: hit.size ?? 1 }), 0);
      }
    }
  };

  const onWheel = useCallback((ev: WheelEvent) => {
    ev.preventDefault();
    const c = cv.current, v = view.current;
    if (!c || !v) return;
    const r = c.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    const before = toWorld(x, y);
    v.s = Math.max(0.002, Math.min(4000, v.s * Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0018))));
    const after = toWorld(x, y);
    v.cx += before[0] - after[0]; v.cy += before[1] - after[1];
    redraw();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redraw]);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, [onWheel]);

  const zoomBy = (k: number) => { const v = view.current; if (!v) return; v.s = Math.max(0.002, Math.min(4000, v.s * k)); redraw(); };
  const fitAll = () => { fitTo(contentBox()); redraw(); };

  // --- keys --------------------------------------------------------------------------------------
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const P = live.current, S = st.current;
      const mod = e.ctrlKey || e.metaKey;
      const rotating = P.tool === "rotate" && !!S.rot;
      const calibrating = P.tool === "calibrate" && S.cal.length === 2;
      const drawing = (S.draft.length > 0 && DRAW_TOOLS.includes(P.tool)) || rotating || calibrating;
      // letters by the physical key, so the shortcuts work in any keyboard layout (Georgian too)
      const letter = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
      if (e.key === " " && !S.space) { S.space = true; if (cv.current) cv.current.style.cursor = "grab"; e.preventDefault(); return; }
      if (mod && letter === "z") { e.preventDefault(); if (e.shiftKey) P.onRedo(); else P.onUndo(); return; }
      if (mod && letter === "y") { e.preventDefault(); P.onRedo(); return; }
      if (mod && letter === "c") { if (P.selection.length) { e.preventDefault(); P.actions.copy(); } return; }
      if (mod && letter === "v") { e.preventDefault(); P.actions.paste(); return; }
      if (mod && letter === "d") { e.preventDefault(); P.actions.duplicate(); return; }
      if (mod && letter === "x") { if (P.selection.length) { e.preventDefault(); P.actions.copy(); P.actions.remove(); } return; }
      if (mod && letter === "g") {
        e.preventDefault();
        const next = e.shiftKey ? ungroupElements(P.plan, P.selection) : groupElements(P.plan, P.selection);
        if (next) { P.onCommit(next); setHud((h) => ({ ...h, readout: e.shiftKey ? "Ungrouped" : `Grouped ${P.selection.length} elements` })); }
        return;
      }
      if (mod && letter === "a") { e.preventDefault(); P.actions.selectAll(); return; }
      if (mod) return;
      if (drawing && /^[0-9.,<\-]$/.test(e.key)) {
        S.typed += e.key; setHud((h) => ({ ...h, typed: S.typed })); e.preventDefault();
        // a typed angle turns the shapes at once, the mouse no longer steers
        const deg = Number(S.typed.replace(",", "."));
        if (rotating && Number.isFinite(deg)) { rotateTo(deg); redraw(); }
        return;
      }
      if (drawing && e.key === "Backspace") {
        e.preventDefault();
        if (S.typed) S.typed = S.typed.slice(0, -1); else S.draft = S.draft.slice(0, -1);
        const deg = Number(S.typed.replace(",", "."));
        if (rotating && S.typed && Number.isFinite(deg)) rotateTo(deg);
        setHud((h) => ({ ...h, typed: S.typed })); redraw(); return;
      }
      if (rotating && e.key === "Enter") {
        e.preventDefault();
        const deg = Number(S.typed.replace(",", "."));
        if (S.typed && Number.isFinite(deg)) rotateTo(deg);
        finishRotate(true); redraw(); return;
      }
      if (rotating && e.key === "Escape") { finishRotate(false); redraw(); return; }
      if (P.tool === "calibrate" && (e.key === "Enter" || e.key === "Escape")) {
        e.preventDefault();
        if (e.key === "Enter" && calibrating) applyCalibration(Number(S.typed.replace(",", ".")));
        else { S.cal = []; S.typed = ""; setHud((h) => ({ ...h, typed: "", readout: "" })); }
        redraw(); return;
      }
      if (P.tool === "align" && (e.key === "Enter" || e.key === "Escape")) {
        e.preventDefault();
        if (e.key === "Enter") applyAlign(); else { S.ali = []; setHud((h) => ({ ...h, readout: "" })); }
        redraw(); return;
      }
      if (P.tool === "measure" && (e.key === "Enter" || e.key === "Escape")) {
        e.preventDefault();
        if (e.key === "Enter" && S.meas.length) { S.measDone = true; setHud((h) => ({ ...h, readout: measureText(S.meas, true) })); }
        else if (e.key === "Escape") { S.meas = []; S.measDone = false; setHud((h) => ({ ...h, readout: "" })); }
        redraw(); return;
      }
      // while turning, nothing else (delete, nudge) may change the shapes underneath
      if (rotating) return;
      if (e.key === "Enter") { e.preventDefault(); if (S.typed) applyTyped(); else if (drawing) finish(); return; }
      if (e.key === "Escape") {
        if (S.typed) { S.typed = ""; setHud((h) => ({ ...h, typed: "" })); }
        else if (S.draft.length) S.draft = [];
        else if (P.selection.length) P.setSelection([]);
        else if (P.tool !== "select") P.setTool("select");
        redraw(); return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && P.selection.length) { e.preventDefault(); P.actions.remove(); return; }
      if (e.key.startsWith("Arrow") && P.selection.length) {
        e.preventDefault();
        const k = e.shiftKey ? 1 : 0.1;
        P.actions.nudge(e.key === "ArrowLeft" ? -k : e.key === "ArrowRight" ? k : 0, e.key === "ArrowUp" ? k : e.key === "ArrowDown" ? -k : 0);
        return;
      }
      if (letter === "f") { fitAll(); return; }
      const tool = TOOL_KEYS[letter];
      if (tool && !drawing) { S.draft = []; P.setTool(tool); }
    };
    const up = (e: KeyboardEvent) => { if (e.key === " ") { st.current.space = false; if (cv.current) cv.current.style.cursor = ""; } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyTyped, finish, redraw]);

  // switching tools drops a half-drawn shape
  useEffect(() => {
    const S = st.current;
    S.draft = []; S.typed = ""; S.cal = []; S.ali = []; S.meas = []; S.measDone = false;
    if (S.rot) { S.rot = null; S.overrides.clear(); }
    redraw();
  }, [props.tool, redraw]);

  // frame what was just imported
  const focusN = props.focus?.n;
  useEffect(() => {
    const f = live.current.focus;
    if (!focusN || !f) return;
    fitTo(f.box); redraw();
  }, [focusN, fitTo, redraw]);

  // full screen for the whole editor
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void box.current?.requestFullscreen?.().catch(() => {});
  };

  const saveText = () => {
    if (!textEdit) return;
    const P = live.current, value = textEdit.value.trim().slice(0, 500);
    setTextEdit(null);
    if (textEdit.id) {
      if (!value) { P.onCommit({ ...P.plan, elements: P.plan.elements.filter((e) => e.id !== textEdit.id) }); P.setSelection([]); return; }
      P.onCommit({ ...P.plan, elements: P.plan.elements.map((e) => (e.id === textEdit.id ? { ...e, text: value } : e)) });
      return;
    }
    if (!value) return;
    const layer = activeLayer();
    if (layer.locked || !layer.visible) return;
    commitElement(makeElement("text", layer, [textEdit.at], { text: value, size: textEdit.size, angle: 0 }));
  };

  const P = props;
  const cursorCss = P.tool === "hand" ? "cursor-grab" : P.tool === "select" ? "cursor-default" : "cursor-crosshair";
  const tools: { t: PlanTool; icon: ReactNode; label: string; key: string }[] = [
    { t: "select", icon: <MousePointer2 className="size-4" />, label: "Select and move", key: "V" },
    { t: "hand", icon: <Hand className="size-4" />, label: "Pan", key: "H" },
    { t: "line", icon: <Minus className="size-4 -rotate-45" />, label: "Line", key: "L" },
    { t: "polyline", icon: <Spline className="size-4" />, label: "Polyline", key: "P" },
    { t: "polygon", icon: <Pentagon className="size-4" />, label: "Closed shape", key: "G" },
    { t: "rect", icon: <Square className="size-4" />, label: "Rectangle", key: "R" },
    { t: "circle", icon: <Circle className="size-4" />, label: "Circle", key: "C" },
    { t: "text", icon: <Type className="size-4" />, label: "Text", key: "T" },
    { t: "building", icon: <Building2 className="size-4" />, label: "Building", key: "B" },
    { t: "tree", icon: <TreeDeciduous className="size-4" />, label: "Tree", key: "E" },
    { t: "treerow", icon: <Trees className="size-4" />, label: "Row of trees", key: "W" },
    { t: "parking", icon: <SquareParking className="size-4" />, label: "Parking row", key: "K" },
    { t: "road", icon: <Route className="size-4" />, label: "Road or path with a width", key: "A" },
    { t: "symbol", icon: <Armchair className="size-4" />, label: "Site furniture and plants", key: "Y" },
    { t: "dim", icon: <MoveHorizontal className="size-4" />, label: "Dimension", key: "D" },
    { t: "rotate", icon: <RotateCw className="size-4" />, label: "Rotate", key: "O" },
    { t: "erase", icon: <Eraser className="size-4" />, label: "Clear the surroundings", key: "X" },
    { t: "measure", icon: <Ruler className="size-4" />, label: "Measure distance and area", key: "M" },
    { t: "calibrate", icon: <Scan className="size-4" />, label: "Calibrate the scale (two points and a real distance)", key: "" },
    { t: "align", icon: <Move3d className="size-4" />, label: "Align (move, turn and scale onto points)", key: "" },
  ];
  const snap = P.plan.snap;
  const toggle = (k: "point" | "mid" | "edge" | "grid" | "inter" | "perp") => P.onPrefs({ snap: { ...snap, [k]: !snap[k] } });
  const hint = P.tool === "select" ? "Click to select · drag to move · drag on empty space to select an area · Shift adds"
    : P.tool === "hand" ? "Drag to pan · wheel to zoom"
    : P.tool === "text" ? "Click where the text goes"
    : P.tool === "line" ? "Click the start and the end · type a length and press Enter"
    : P.tool === "rect" ? "Click two corners · type width,height · Shift for a square"
    : P.tool === "circle" ? "Click the centre, then the edge · type a radius"
    : P.tool === "tree" ? "Click to plant a tree · set its kind and size above"
    : P.tool === "treerow" ? "Click along the row · Enter or double-click to plant · trees every set spacing"
    : P.tool === "parking" ? "Click the start and end of the kerb · Shift puts the bays on the other side · angle and accessible bays above"
    : P.tool === "road" ? "Click along the centre line · Enter or double-click to finish · width and surface above"
    : P.tool === "symbol" ? "Click to place · choose the symbol above · rotate and scale it afterwards"
    : P.tool === "dim" ? "Click two points, then where the dimension line goes (or type how far off it stands)"
    : P.tool === "building" ? "Click the corners of the building · Enter to finish · height and roof above"
    : P.tool === "erase" ? "Drag over the surroundings to clear them · click a tree to remove just that one"
    : P.tool === "rotate" ? "Select, click the base point, turn with the mouse (Shift: 15° steps) or type an angle, click or Enter to finish"
    : P.tool === "measure" ? "Click points to measure · Enter closes the area · Esc clears · nothing is drawn"
    : P.tool === "calibrate" ? "Select the drawing, click two points whose real distance you know, type it in metres, Enter"
    : P.tool === "align" ? "Select the drawing, then click a point on it and where it belongs; two pairs or more, Enter to apply"
    : "Click the corners · Enter or double-click to finish · type a length, length<angle or dx,dy";

  return (
    <div ref={box} className="absolute inset-0 flex flex-col bg-white text-fg" data-testid="plan-editor">
      <div className="flex shrink-0 items-center gap-1 border-b border-border bg-surface px-2 py-1.5">
        {P.onSave && (
          <button type="button" onClick={P.onSave} title="Save (Ctrl+S)" data-testid="plan-save"
            className={cn("mr-1 inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium",
              P.saveState === "failed" ? "border-danger/40 text-danger" : P.saveState === "unsaved" ? "border-accent/40 text-fg" : "border-border text-muted")}>
            <Save className="size-3.5" />
            {P.saveState === "saving" ? "Saving…" : P.saveState === "failed" ? "Save failed" : P.saveState === "unsaved" ? "Unsaved changes" : P.saveState === "local" ? "Kept in this browser" : "Saved"}
          </button>
        )}
        {P.onImport && <IconButton label="Import images, PDF or DXF" onClick={() => fileInput.current?.click()}><Upload className="size-4" /></IconButton>}
        <input ref={fileInput} type="file" multiple hidden accept=".png,.jpg,.jpeg,.webp,.tif,.tiff,.svg,.pdf,.dxf,.dwg" data-testid="plan-import-input"
          onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) importFiles(fs); }} />
        <span className="mx-1 h-5 w-px bg-border" />
        <IconButton label="Undo (Ctrl+Z)" onClick={P.onUndo} disabled={!P.canUndo}><Undo2 className="size-4" /></IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" onClick={P.onRedo} disabled={!P.canRedo}><Redo2 className="size-4" /></IconButton>
        <span className="mx-1 h-5 w-px bg-border" />
        <IconButton label="Zoom in" onClick={() => zoomBy(1.4)}><ZoomIn className="size-4" /></IconButton>
        <IconButton label="Zoom out" onClick={() => zoomBy(1 / 1.4)}><ZoomOut className="size-4" /></IconButton>
        <IconButton label="Fit the drawing (F)" onClick={fitAll}><Scan className="size-4" /></IconButton>
        <IconButton label="Zoom to the selection" onClick={zoomToSelection} disabled={!P.selection.length}><ScanSearch className="size-4" /></IconButton>
        <IconButton label={full ? "Leave full screen" : "Full screen"} onClick={toggleFull}>{full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</IconButton>
        <span className="mx-1 h-5 w-px bg-border" />
        <div role="radiogroup" aria-label="View" className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5 text-[11px]">
          {(["drawing", "presentation"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={P.plan.style.view === m} onClick={() => P.onPrefs({ style: { ...P.plan.style, view: m } })}
              className={cn("rounded-md px-2 py-1 font-medium", P.plan.style.view === m ? "bg-surface text-fg shadow-soft" : "text-muted hover:text-fg")}>
              {m === "drawing" ? "Drawing" : "Presentation"}
            </button>
          ))}
        </div>
        <ToolOptions plan={P.plan} tool={P.tool} onPrefs={P.onPrefs} />
        <p className="ml-2 hidden min-w-0 flex-1 truncate text-[11px] text-muted xl:block">{hint}</p>
      </div>
      <div className="relative min-h-0 flex-1"
        onDragOver={(e) => { if (P.onImport && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); setDropping(true); } }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }}
        onDrop={(e) => { if (!P.onImport) return; e.preventDefault(); setDropping(false); const fs = [...e.dataTransfer.files]; if (fs.length) importFiles(fs); }}>
        {dropping && (
          <div className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-accent/5 text-sm font-medium text-accent">
            Drop images, PDF or DXF files to place them in the plan
          </div>
        )}
        <div className="absolute left-2 top-2 z-10 flex flex-col gap-0.5 rounded-xl border border-border bg-surface p-1 shadow-soft" role="toolbar" aria-label="Drawing tools">
          {tools.map((b) => (
            <button key={b.t} type="button" aria-label={b.label} aria-pressed={P.tool === b.t} title={`${b.label} (${b.key})`} onClick={() => P.setTool(b.t)}
              className={cn("grid size-8 place-items-center rounded-lg transition-colors", P.tool === b.t ? "bg-accent text-white" : "text-muted hover:bg-surface-2 hover:text-fg")}>
              {b.icon}
            </button>
          ))}
        </div>
        <canvas ref={cv} tabIndex={0} data-plan-canvas aria-label="Site plan drawing" className={cn("absolute inset-0 size-full touch-none outline-none", cursorCss)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={onDoubleClick}
          onPointerLeave={() => { st.current.snap = null; redraw(); }} onContextMenu={(e) => e.preventDefault()} />
        {textEdit && (
          <input autoFocus aria-label="Text to place" value={textEdit.value} placeholder="Type, then Enter"
            onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") saveText(); if (e.key === "Escape") setTextEdit(null); e.stopPropagation(); }}
            onBlur={saveText}
            style={{ left: textEdit.left, top: textEdit.top - 26 }}
            className="absolute z-20 w-56 rounded-md border border-accent bg-surface px-2 py-1 text-sm shadow-float outline-none" />
        )}
        {hud.typed && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full bg-fg px-3 py-1 font-mono text-sm text-bg shadow-float" data-testid="plan-typed">{hud.typed}<span className="opacity-60"> ↵</span></div>
        )}
      </div>
      {/* one line, scrolling sideways when narrow: a wrapping bar would resize the canvas and shift the drawing */}
      <div className="flex shrink-0 flex-nowrap items-center gap-x-3 overflow-x-auto whitespace-nowrap border-t border-border bg-surface px-3 py-1.5 text-[11px] [scrollbar-width:none]">
        <span className="font-mono tabular-nums text-muted" data-testid="plan-cursor">{hud.cursor ? `E ${fmt(hud.cursor[0])}  N ${fmt(hud.cursor[1])} m` : "—"}</span>
        {hud.readout && <span className="font-mono tabular-nums text-fg" data-testid="plan-readout">{hud.readout}</span>}
        <span className="text-muted" title="Screen scale (a screen pixel taken as 0.26 mm)" data-testid="plan-zoom">{zoomLabel}</span>
        <span className="hidden text-muted lg:inline" title="New drawings go on this layer">Layer: <span className="text-fg">{P.plan.layers.find((l) => l.id === P.plan.active)?.name ?? "—"}</span></span>
        {P.selection.length > 0 && <span className="text-muted" data-testid="plan-selection-count">{P.selection.length} selected</span>}
        <span className="ml-auto flex items-center gap-1 text-muted"><Magnet className="size-3.5" /> Snap</span>
        {(["point", "mid", "inter", "perp", "edge", "grid"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={snap[k]} onClick={() => toggle(k)}
            className={cn("rounded-full border px-2 py-0.5", snap[k] ? "border-accent bg-accent/10 text-fg" : "border-border text-muted hover:text-fg")}>
            {k === "point" ? "Corners" : k === "mid" ? "Midpoints" : k === "inter" ? "Intersections" : k === "perp" ? "Perpendicular" : k === "edge" ? "Edges" : "Grid"}
          </button>
        ))}
        {snap.grid && (
          <select aria-label="Grid step" value={snap.gridStep} onChange={(e) => P.onPrefs({ snap: { ...snap, gridStep: Number(e.target.value) } })} className="rounded border border-border bg-surface px-1 py-0.5">
            {[0.1, 0.25, 0.5, 1, 2, 5, 10].map((s) => <option key={s} value={s}>{s} m</option>)}
          </select>
        )}
        <button type="button" aria-pressed={P.plan.show.grid} onClick={() => P.onPrefs({ show: { ...P.plan.show, grid: !P.plan.show.grid } })} title="Show the grid"
          className={cn("grid size-6 place-items-center rounded", P.plan.show.grid ? "text-fg" : "text-muted")}><Grid3x3 className="size-3.5" /></button>
      </div>
    </div>
  );
}

/** Sizes for the site tools, kept with the plan so the next tree or bay matches the last. */
function ToolOptions({ plan, tool, onPrefs }: { plan: Plan; tool: PlanTool; onPrefs: (patch: Partial<Plan>) => void }) {
  const t = plan.tools;
  const set = (patch: Partial<Plan["tools"]>) => onPrefs({ tools: { ...t, ...patch } });
  const num = (label: string, value: number, min: number, max: number, on: (v: number) => void, unit = "m") => (
    <label className="flex items-center gap-1 text-[11px] text-muted">
      {label}
      <input key={`${label}-${value}`} aria-label={label} inputMode="decimal" defaultValue={value} className="h-6 w-12 rounded border border-border bg-surface px-1 text-right font-mono text-[11px] text-fg"
        onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v >= min && v <= max) on(Math.round(v * 100) / 100); else e.target.value = String(value); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); e.stopPropagation(); }} />
      {unit}
    </label>
  );
  if (tool === "tree" || tool === "treerow") {
    return (
      <div className="ml-2 flex items-center gap-2" data-testid="tool-options">
        <select aria-label="Tree kind" value={t.tree} onChange={(e) => set({ tree: e.target.value as TreeKind })} className="h-6 rounded border border-border bg-surface px-1 text-[11px]">
          {TREE_KINDS.map((k) => <option key={k} value={k}>{TREE_NAMES[k]}</option>)}
        </select>
        {num("Canopy", t.treeR * 2, 0.6, 60, (v) => set({ treeR: v / 2 }))}
        {tool === "treerow" && num("Every", t.spacing, 1, 100, (v) => set({ spacing: v }))}
      </div>
    );
  }
  if (tool === "erase") {
    return (
      <div className="ml-2 flex items-center gap-2" data-testid="tool-options">
        <label className="flex items-center gap-1 text-[11px] text-muted">Removes
          <select aria-label="What the eraser removes" value={t.clears} onChange={(e) => set({ clears: e.target.value as Plan["tools"]["clears"] })} className="h-6 rounded border border-border bg-surface px-1 text-[11px] text-fg">
            <option value="trees">Trees</option>
            <option value="buildings">Buildings</option>
            <option value="all">Trees and buildings</option>
          </select>
        </label>
      </div>
    );
  }
  if (tool === "align") {
    return (
      <label className="ml-2 flex items-center gap-1.5 text-[11px] text-muted" data-testid="tool-options">
        <input type="checkbox" checked={t.alignScale} onChange={(e) => set({ alignScale: e.target.checked })} />
        Scale too (off: only move and turn)
      </label>
    );
  }
  if (tool === "parking") {
    return (
      <div className="ml-2 flex items-center gap-2" data-testid="tool-options">
        <select aria-label="Bay angle" value={t.parkAngle} onChange={(e) => set({ parkAngle: Number(e.target.value) as ParkAngle })} className="h-6 rounded border border-border bg-surface px-1 text-[11px]">
          {PARK_ANGLES.map((a) => <option key={a} value={a}>{a ? `${a}°` : "Parallel"}</option>)}
        </select>
        {num("Bay", t.bay, 1.5, 10, (v) => set({ bay: v }))}
        {num(t.parkAngle === 0 ? "Length" : "Depth", t.depth, 2, 20, (v) => set({ depth: v }))}
        {num("Accessible", t.accessible, 0, 20, (v) => set({ accessible: Math.round(v) }), "")}
      </div>
    );
  }
  if (tool === "road") {
    return (
      <div className="ml-2 flex items-center gap-2" data-testid="tool-options">
        {num("Width", t.roadWidth, 0.5, 60, (v) => set({ roadWidth: v }))}
        <select aria-label="Road surface" value={t.roadSurface} onChange={(e) => set({ roadSurface: e.target.value as Plan["tools"]["roadSurface"] })} className="h-6 rounded border border-border bg-surface px-1 text-[11px]">
          <option value="asphalt">Asphalt</option>
          <option value="paving">Paving</option>
          <option value="gravel">Gravel</option>
        </select>
        <label className="flex items-center gap-1 text-[11px] text-muted"><input type="checkbox" checked={t.roadCentre} onChange={(e) => set({ roadCentre: e.target.checked })} /> Centre line</label>
      </div>
    );
  }
  if (tool === "symbol") {
    return (
      <div className="ml-2 flex items-center gap-2" data-testid="tool-options">
        <select aria-label="Symbol" value={t.symbol} onChange={(e) => set({ symbol: e.target.value as SymbolKind })} className="h-6 rounded border border-border bg-surface px-1 text-[11px]">
          {SYMBOLS.map((k) => <option key={k} value={k}>{SYMBOL_NAME[k]}</option>)}
        </select>
      </div>
    );
  }
  if (tool === "building") {
    return (
      <div className="ml-2 flex items-center gap-2" data-testid="tool-options">
        {num("Height", t.height, 1, 300, (v) => set({ height: v }))}
        <select aria-label="Roof" value={t.roof} onChange={(e) => set({ roof: e.target.value as Plan["tools"]["roof"] })} className="h-6 rounded border border-border bg-surface px-1 text-[11px]">
          <option value="hip">Hipped roof</option>
          <option value="flat">Flat roof</option>
        </select>
      </div>
    );
  }
  return null;
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40 disabled:hover:bg-transparent">
      {children}
    </button>
  );
}

