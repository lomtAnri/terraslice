import { ImageResponse } from "next/og";

export const alt = "Terraslice — site context for any place on Earth";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const rings = [0, 1, 2, 3, 4, 5, 6, 7];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0c0e11", color: "#eef0f3", position: "relative", fontFamily: "sans-serif" }}>
        <svg width="1200" height="630" style={{ position: "absolute", left: 0, top: 0 }}>
          {rings.map((i) => (
            <ellipse key={i} cx="930" cy="330" rx={90 + i * 52} ry={60 + i * 38} fill="none" stroke={i % 4 === 0 ? "#d79a6a" : "#6b4a33"} strokeWidth={i % 4 === 0 ? 4 : 2} />
          ))}
          <line x1="700" y1="560" x2="1150" y2="110" stroke="#ff6b3d" strokeWidth="5" strokeDasharray="18 10" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", padding: 80, maxWidth: 760 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 64, height: 64, borderRadius: 18, background: "#ff6b3d", display: "flex" }} />
            <span style={{ fontSize: 44, fontWeight: 700 }}>Terraslice</span>
          </div>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, marginTop: 70, letterSpacing: -2 }}>Site context for any place on Earth</div>
          <div style={{ fontSize: 30, color: "#a3a9b4", marginTop: 28 }}>Contours · terrain · buildings · sections → DXF, PDF, SVG, STL, OBJ, IFC</div>
        </div>
      </div>
    ),
    size,
  );
}
