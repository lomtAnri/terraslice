import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon: the mark on a full-bleed tile (iOS rounds the corners itself). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: BRAND.colors.graphite }}>
        <svg width="180" height="180" viewBox="-3 -3 38 38">
          {BRAND.contours.map((d, i) => <path key={i} d={d} fill="none" stroke={BRAND.colors.paper} strokeWidth={BRAND.strokeWidth} />)}
          <path d={BRAND.summit} fill={BRAND.colors.greenLight} />
        </svg>
      </div>
    ),
    size,
  );
}
