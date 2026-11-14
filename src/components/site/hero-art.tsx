import { LogoMark } from "@/components/site/logo";
import { chaikin, levelsFor, simplify, traceContours } from "@/lib/geo/contours";
import type { XY } from "@/lib/geo/types";

/** Real contour lines of a synthetic landscape, traced with the same engine the studio uses. */
function terrain(x: number, y: number) {
  const g = (cx: number, cy: number, s: number, h: number) => h * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s));
  return 40 + g(78, 30, 22, 60) + g(30, 58, 18, 34) + g(118, 70, 26, 28) - g(60, 80, 14, 12) + 0.12 * y + 4 * Math.sin(x / 9) * Math.cos(y / 11);
}

const W = 160, H = 100;

/** Compact path data: integer coordinates, relative moves after the first point. */
function pathData(pts: XY[], closed: boolean) {
  let d = "", px = 0, py = 0;
  pts.forEach(([x, y], k) => {
    const rx = Math.round(x), ry = Math.round(y);
    if (k === 0) d = `M${rx} ${ry}`;
    else if (rx !== px || ry !== py) d += `l${rx - px} ${ry - py}`;
    px = rx; py = ry;
  });
  return d.replace(/ -/g, "-") + (closed ? "z" : "");
}

function contourPaths() {
  const grid = { z: 0, x0: 0, y0: 0, width: W + 1, height: H + 1, data: new Float32Array((W + 1) * (H + 1)) };
  let mn = Infinity, mx = -Infinity;
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const v = terrain(i, j);
    grid.data[j * (W + 1) + i] = v;
    mn = Math.min(mn, v); mx = Math.max(mx, v);
  }
  const { base, count } = levelsFor(mn, mx, 4);
  const minor: string[] = [], index: string[] = [];
  for (const lvl of traceContours(grid, base, 4, count)) {
    const isIndex = Math.round(lvl.level) % 20 === 0;
    for (const line of lvl.lines) {
      let pts: XY[] = [];
      for (let k = 0; k < line.pts.length; k += 2) pts.push([line.pts[k] * 5, line.pts[k + 1] * 5]);
      pts = chaikin(simplify(pts, 1.2), line.closed, 1);
      if (pts.length < 3) continue;
      let len = 0;
      for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      if (len < 25) continue;
      (isIndex ? index : minor).push(pathData(pts, line.closed));
    }
  }
  return { minor, index };
}

const BUILDINGS = [
  "M455 330h46v30h-46z", "M512 322h30v44h-30z", "M470 372h62v26h-62z", "M552 336h34v36h-34z",
  "M300 140h38v28h-38z", "M346 132h26v40h-26z", "M612 220h40v30h-40z", "M660 214h30v38h-30z",
];

const RAIL = ["Area", "Layers", "Sections", "Sun", "Analysis", "Plan", "Export"];

/** A still of the TOPOLUMA studio: rail, panel, the map with real contours, a section and its profile. */
export function HeroArt() {
  const paths = contourPaths();
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_40px_80px_-30px_rgba(26,28,30,0.35),0_0_0_1px_rgba(26,28,30,0.02)]">
      {/* app bar */}
      <div className="flex h-10 items-center gap-3 border-b border-border px-3 text-xs text-muted">
        <LogoMark className="size-5" />
        <span className="font-medium text-fg">Old town study</span>
        <span className="hidden text-subtle sm:inline">Tbilisi, Georgia</span>
        <span className="ml-auto hidden items-center gap-1.5 font-mono text-[11px] sm:flex"><span className="size-1.5 rounded-full bg-accent" />Saved</span>
      </div>
      <div className="flex">
        {/* rail and panel */}
        <div className="hidden w-14 shrink-0 flex-col items-center gap-1 border-r border-border py-2 md:flex" aria-hidden="true">
          {RAIL.map((r, i) => (
            <span key={r} className={`flex w-11 flex-col items-center gap-1 rounded-md py-1.5 text-[9px] ${i === 2 ? "bg-surface-2 text-fg" : "text-subtle"}`}>
              <span className={`size-3.5 rounded-[3px] border ${i === 2 ? "border-fg" : "border-border-strong"}`} />{r}
            </span>
          ))}
        </div>
        <div className="hidden w-56 shrink-0 border-r border-border p-4 lg:block" aria-hidden="true">
          <p className="eyebrow">Sections</p>
          <div className="mt-3 rounded-lg border border-fg/80 bg-surface p-3">
            <p className="flex justify-between text-xs font-medium"><span>A–A′</span><span className="font-mono text-subtle">642 m</span></p>
            <div className="mt-2 flex gap-1">{["DXF", "PDF", "SVG", "CSV"].map((f) => <span key={f} className="rounded border border-border px-1.5 py-0.5 font-mono text-[9px] text-muted">{f}</span>)}</div>
          </div>
          <div className="mt-2 rounded-lg border border-border p-3"><p className="flex justify-between text-xs"><span>B–B′</span><span className="font-mono text-subtle">318 m</span></p></div>
          <p className="eyebrow mt-6">Layers</p>
          {[["Contours", "1 m · index 5 m"], ["Buildings", "1,284"], ["Roads", "OSM"], ["Water", "OSM"]].map(([a, b]) => (
            <p key={a} className="mt-2.5 flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="size-3 rounded-[3px] bg-accent" />{a}</span><span className="font-mono text-[10px] text-subtle">{b}</span></p>
          ))}
        </div>
        {/* map */}
        <div className="relative min-w-0 flex-1">
          <svg viewBox="0 0 800 500" className="block w-full" role="img" aria-label="Contour map with buildings and a section line">
            <rect width="800" height="500" fill="var(--surface)" />
            <path d="M0 395 C 160 385 260 430 420 410 S 680 360 800 372" fill="none" stroke="#7aa7c7" strokeWidth="7" strokeLinecap="round" opacity="0.45" />
            {/* pathLength=1 lets one CSS animation draw every line regardless of its length */}
            <g fill="none" stroke="var(--contour)" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" style={{ ["--len" as string]: 1 }}>
              <g strokeWidth={0.8} strokeOpacity={0.5}>
                {paths.minor.map((d, i) => <path key={i} d={d} pathLength={1} className="animate-draw" style={{ animationDelay: `${Math.min(1.2, i * 0.012)}s` }} />)}
              </g>
              <g strokeWidth={1.5} strokeOpacity={0.95}>
                {paths.index.map((d, i) => <path key={i} d={d} pathLength={1} className="animate-draw" style={{ animationDelay: `${Math.min(1.2, i * 0.03)}s` }} />)}
              </g>
            </g>
            <path d="M0 262 C 200 250 420 280 800 238" fill="none" stroke="var(--border-strong)" strokeWidth="9" strokeLinecap="round" />
            <path d="M0 262 C 200 250 420 280 800 238" fill="none" stroke="var(--surface)" strokeWidth="6" strokeLinecap="round" />
            <g fill="var(--surface-3)" stroke="var(--fg)" strokeWidth="1.2" strokeOpacity="0.75">
              {BUILDINGS.map((d) => <path key={d} d={d} />)}
            </g>
            <rect x="60" y="40" width="680" height="430" fill="none" stroke="#e5532a" strokeWidth="1.5" strokeOpacity="0.8" />
            <g>
              <line x1="120" y1="440" x2="700" y2="95" stroke="#e5532a" strokeWidth="2" strokeDasharray="10 6" />
              <circle cx="120" cy="440" r="12" fill="#e5532a" />
              <text x="120" y="445" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">A</text>
              <circle cx="700" cy="95" r="12" fill="#e5532a" />
              <text x="700" y="100" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">A′</text>
            </g>
          </svg>
          <div className="absolute left-3 top-3 hidden gap-1 rounded-lg border border-border bg-surface/95 p-1 text-[10px] font-medium shadow-soft sm:flex" aria-hidden="true">
            <span className="rounded-md bg-surface-2 px-2 py-1">Map</span><span className="px-2 py-1 text-muted">Satellite</span><span className="px-2 py-1 text-muted">3D</span>
          </div>
          <div className="absolute bottom-3 right-3 hidden w-[44%] rounded-xl border border-border bg-surface/95 p-3 shadow-float backdrop-blur sm:block">
            <p className="mb-1.5 flex justify-between text-[11px] font-medium text-muted"><span>Section A–A′</span><span className="font-mono">642 m · 2× vert.</span></p>
            <svg viewBox="0 0 300 90" className="block w-full" aria-hidden="true">
              <path d="M0 78 C 30 74 50 62 80 52 S 130 18 160 22 S 220 50 250 46 S 285 34 300 36 L300 90 L0 90Z" fill="color-mix(in oklab, var(--contour) 18%, transparent)" />
              <path d="M0 78 C 30 74 50 62 80 52 S 130 18 160 22 S 220 50 250 46 S 285 34 300 36" fill="none" stroke="var(--contour)" strokeWidth="2" />
              <rect x="176" y="10" width="16" height="22" fill="var(--fg)" opacity="0.85" />
              <rect x="198" y="18" width="12" height="20" fill="none" stroke="var(--subtle)" />
              <circle cx="100" cy="30" r="7" fill="color-mix(in oklab, var(--accent) 35%, transparent)" /><line x1="100" y1="37" x2="100" y2="44" stroke="var(--muted)" />
            </svg>
          </div>
          <div className="absolute bottom-3 left-3 hidden rounded-md border border-border bg-surface/90 px-2 py-1 font-mono text-[10px] text-muted sm:block" aria-hidden="true">41.69312, 44.80148 · 512.4 m</div>
        </div>
      </div>
    </div>
  );
}
