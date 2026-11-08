"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SectionProfile } from "@/lib/geo/section";

/** Interactive elevation profile: ground, cut buildings, buildings behind, trees, water, crossings. */
export function ProfileChart({ profile, height = 200 }: { profile: SectionProfile; height?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [W, setW] = useState(900);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height, padL = 52, padR = 16, padT = 14, padB = 26;

  const geo = useMemo(() => {
    let top = profile.maxZ;
    for (const c of profile.cuts) top = Math.max(top, c.top);
    for (const c of profile.behind) top = Math.max(top, c.top);
    for (const t of profile.trees) top = Math.max(top, t.z + t.height);
    const lo = profile.minZ;
    const relief = Math.max(2, top - lo);
    const zMin = lo - relief * 0.08, zMax = lo + relief * 1.08;
    const x = (d: number) => padL + (d / profile.length) * (W - padL - padR);
    const y = (z: number) => padT + (1 - (z - zMin) / (zMax - zMin)) * (H - padT - padB);
    const ground = profile.samples.map((s) => `${x(s.d).toFixed(1)},${y(s.z).toFixed(1)}`).join(" ");
    const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500];
    const zStep = steps.find((s) => (zMax - zMin) / s <= 5) ?? 1000;
    const dStep = steps.concat([1000, 2000, 5000]).find((s) => profile.length / s <= 8) ?? 10000;
    const zTicks: number[] = [];
    for (let z = Math.ceil(zMin / zStep) * zStep; z <= zMax; z += zStep) zTicks.push(z);
    const dTicks: number[] = [];
    for (let d = 0; d <= profile.length + 1e-6; d += dStep) dTicks.push(d);
    return { x, y, ground, zTicks, dTicks, zMin };
  }, [profile, H, W]);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svg.current!.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    const d = ((fx - padL) / (W - padL - padR)) * profile.length;
    if (d < 0 || d > profile.length) { setHover(null); return; }
    setHover(d);
  };

  const at = (d: number) => {
    const s = profile.samples;
    const k = Math.max(0, Math.min(s.length - 2, Math.floor((d / profile.length) * (s.length - 1))));
    const t = (d - s[k].d) / Math.max(1e-9, s[k + 1].d - s[k].d);
    const z = s[k].z + Math.max(0, Math.min(1, t)) * (s[k + 1].z - s[k].z);
    const slope = ((s[k + 1].z - s[k].z) / Math.max(1e-9, s[k + 1].d - s[k].d)) * 100;
    return { z, slope };
  };
  const h = hover !== null ? at(hover) : null;
  const { x, y } = geo;

  return (
    <div ref={wrap} className="relative">
      <svg
        ref={svg}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full touch-none select-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Elevation profile of section ${profile.name}, ${profile.length.toFixed(0)} metres long, from ${profile.minZ.toFixed(0)} to ${profile.maxZ.toFixed(0)} metres`}
      >
        {geo.zTicks.map((z) => (
          <g key={z}>
            <line x1={padL} x2={W - padR} y1={y(z)} y2={y(z)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <text x={padL - 6} y={y(z) + 4} textAnchor="end" fontSize="11" fill="var(--subtle)" style={{ fontFamily: "var(--font-mono)" }}>{z}</text>
          </g>
        ))}
        {geo.dTicks.map((d) => (
          <text key={d} x={x(d)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--subtle)" style={{ fontFamily: "var(--font-mono)" }}>{d >= 1000 ? `${d / 1000} km` : `${d} m`}</text>
        ))}
        {profile.behind.map((b, i) => <rect key={`b${i}`} x={x(b.d0)} y={y(b.top)} width={Math.max(1, x(b.d1) - x(b.d0))} height={Math.max(0, y(b.base) - y(b.top))} fill="var(--surface-2)" stroke="var(--subtle)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {profile.trees.filter((t) => t.depth > 3).map((t, i) => <circle key={`tb${i}`} cx={x(t.d)} cy={y(t.z + t.height * 0.7)} r="5" fill="#cfe3c3" opacity="0.7" />)}
        <polygon points={`${x(0)},${y(geo.zMin)} ${geo.ground} ${x(profile.length)},${y(geo.zMin)}`} fill="color-mix(in oklab, var(--contour) 20%, transparent)" />
        {profile.water.map((w, i) => <rect key={`w${i}`} x={x(w.d0)} y={y(w.z)} width={Math.max(1, x(w.d1) - x(w.d0))} height="3" fill="#3c7fc0" />)}
        <polyline points={geo.ground} fill="none" stroke="var(--contour)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {profile.trees.filter((t) => t.depth <= 3).map((t, i) => (
          <g key={`t${i}`}>
            <line x1={x(t.d)} x2={x(t.d)} y1={y(t.z)} y2={y(t.z + t.height * 0.55)} stroke="#6b5a3e" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <circle cx={x(t.d)} cy={y(t.z + t.height * 0.75)} r="6" fill="#9fc98c" stroke="#4f8a3a" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        {profile.cuts.map((c, i) => <rect key={`c${i}`} x={x(c.d0)} y={y(c.top)} width={Math.max(1.5, x(c.d1) - x(c.d0))} height={Math.max(0, y(c.base) - y(c.top))} fill="var(--fg)" opacity="0.85" />)}
        {profile.crossings.map((c, i) => (
          <line key={`x${i}`} x1={x(c.d)} x2={x(c.d)} y1={padT} y2={H - padB} stroke={c.kind === "waterway" ? "#3c7fc0" : c.kind === "railway" ? "#6b4fa0" : "#d0632f"} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" vectorEffect="non-scaling-stroke" />
        ))}
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="var(--accent)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(h.z)} r="4" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>
      {hover !== null && h && (
        <div className="pointer-events-none absolute top-2 rounded-lg border border-border bg-surface/95 px-2.5 py-1.5 font-mono text-[11px] shadow-soft" style={{ left: `clamp(8px, calc(${(x(hover) / W) * 100}% + 10px), calc(100% - 170px))` }}>
          <div>{hover.toFixed(1)} m along</div>
          <div className="font-semibold">{h.z.toFixed(1)} m elevation</div>
          <div className="text-muted">slope {h.slope >= 0 ? "+" : ""}{h.slope.toFixed(1)} %</div>
        </div>
      )}
    </div>
  );
}
