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

export function HeroArt() {
  const paths = contourPaths();
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-float">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs text-muted">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" /><span className="size-2.5 rounded-full bg-[#febc2e]" /><span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 font-mono">site-plan.dxf · 1:1000 · UTM 38N</span>
      </div>
      <svg viewBox="0 0 800 500" className="block w-full" role="img" aria-label="Contour map with buildings and a section line">
        <rect width="800" height="500" fill="var(--surface)" />
        <path d="M0 395 C 160 385 260 430 420 410 S 680 360 800 372" fill="none" stroke="#6aa6da" strokeWidth="6" strokeLinecap="round" opacity="0.55" />
        {/* pathLength=1 lets one CSS animation draw every line regardless of its length */}
        <g fill="none" stroke="var(--contour)" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" style={{ ["--len" as string]: 1 }}>
          <g strokeWidth={0.8} strokeOpacity={0.55}>
            {paths.minor.map((d, i) => <path key={i} d={d} pathLength={1} className="animate-draw" style={{ animationDelay: `${Math.min(1.2, i * 0.012)}s` }} />)}
          </g>
          <g strokeWidth={1.6} strokeOpacity={0.95}>
            {paths.index.map((d, i) => <path key={i} d={d} pathLength={1} className="animate-draw" style={{ animationDelay: `${Math.min(1.2, i * 0.03)}s` }} />)}
          </g>
        </g>
        <path d="M0 262 C 200 250 420 280 800 238" fill="none" stroke="var(--border-strong)" strokeWidth="9" strokeLinecap="round" />
        <path d="M0 262 C 200 250 420 280 800 238" fill="none" stroke="var(--surface)" strokeWidth="6" strokeLinecap="round" />
        <g fill="var(--surface-3)" stroke="var(--fg)" strokeWidth="1.2" strokeOpacity="0.7">
          {BUILDINGS.map((d) => <path key={d} d={d} />)}
        </g>
        <g>
          <line x1="120" y1="455" x2="700" y2="95" stroke="var(--accent)" strokeWidth="2" strokeDasharray="10 6" />
          <circle cx="120" cy="455" r="13" fill="var(--accent)" />
          <text x="120" y="460" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--accent-fg)">A</text>
          <circle cx="700" cy="95" r="13" fill="var(--accent)" />
          <text x="700" y="100" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--accent-fg)">A′</text>
        </g>
      </svg>
      <div className="absolute bottom-4 right-4 w-[46%] rounded-xl border border-border bg-surface/95 p-3 shadow-soft backdrop-blur">
        <p className="mb-1.5 flex justify-between text-[11px] font-medium text-muted"><span>Section A–A′</span><span className="font-mono">640 m · 2× vert.</span></p>
        <svg viewBox="0 0 300 90" className="block w-full" aria-hidden="true">
          <path d="M0 78 C 30 74 50 62 80 52 S 130 18 160 22 S 220 50 250 46 S 285 34 300 36 L300 90 L0 90Z" fill="color-mix(in oklab, var(--contour) 18%, transparent)" />
          <path d="M0 78 C 30 74 50 62 80 52 S 130 18 160 22 S 220 50 250 46 S 285 34 300 36" fill="none" stroke="var(--contour)" strokeWidth="2" />
          <rect x="176" y="10" width="16" height="22" fill="var(--fg)" opacity="0.85" />
          <rect x="198" y="18" width="12" height="20" fill="none" stroke="var(--subtle)" />
          <circle cx="100" cy="30" r="7" fill="#9fc98c" opacity="0.8" /><line x1="100" y1="37" x2="100" y2="44" stroke="#6b5a3e" />
        </svg>
      </div>
    </div>
  );
}
