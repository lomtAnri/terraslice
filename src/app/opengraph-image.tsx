import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";

export const alt = "TOPOLUMA — terrain intelligence for architecture";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Concentric contour lines of a hill at the right edge, the same language as the mark. */
function contours() {
  const out: { d: string; index: boolean }[] = [];
  for (let i = 0; i < 14; i++) {
    const rx = 60 + i * 46, ry = 44 + i * 34, cx = 960 - i * 9, cy = 300 + i * 6;
    const k = 1 + 0.06 * Math.sin(i * 1.7);
    out.push({ d: `M${cx - rx} ${cy}C${cx - rx} ${cy - ry * 0.9 * k} ${cx - rx * 0.4} ${cy - ry * 1.08} ${cx + rx * 0.1} ${cy - ry}C${cx + rx * 0.7} ${cy - ry * 0.95} ${cx + rx} ${cy - ry * 0.4} ${cx + rx} ${cy + ry * 0.05}C${cx + rx} ${cy + ry * 0.7} ${cx + rx * 0.35} ${cy + ry * k} ${cx - rx * 0.2} ${cy + ry}C${cx - rx * 0.75} ${cy + ry * 0.98} ${cx - rx} ${cy + ry * 0.55} ${cx - rx} ${cy}Z`, index: i % 5 === 0 });
  }
  return out;
}

export default function OpengraphImage() {
  const c = BRAND.colors;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0e1011", color: "#ecebe6", position: "relative", fontFamily: "sans-serif" }}>
        <svg width="1200" height="630" style={{ position: "absolute", left: 0, top: 0 }}>
          {contours().map((p, i) => <path key={i} d={p.d} fill="none" stroke={p.index ? c.sand : "#3a3530"} strokeWidth={p.index ? 2.6 : 1.4} />)}
          <ellipse cx="962" cy="298" rx="34" ry="26" fill={c.greenLight} />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", padding: 80, maxWidth: 720 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <svg width="60" height="60" viewBox="0 0 32 32">
              <rect width="32" height="32" rx={BRAND.tileRadius} fill="#ecebe6" />
              {BRAND.contours.slice(1).map((d, i) => <path key={i} d={d} fill="none" stroke="#0e1011" strokeWidth={BRAND.strokeWidth} />)}
              <path d={BRAND.summit} fill={c.green} />
            </svg>
            <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: 7 }}>{BRAND.name}</span>
          </div>
          <div style={{ fontSize: 70, fontWeight: 700, lineHeight: 1.04, marginTop: 84, letterSpacing: -2 }}>Terrain intelligence for architecture</div>
          <div style={{ fontSize: 28, color: "#a3a8a6", marginTop: 28 }}>Contours · terrain · buildings · sections · analysis → DXF, PDF, IFC, STL</div>
        </div>
      </div>
    ),
    size,
  );
}
