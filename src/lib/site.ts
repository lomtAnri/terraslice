import { BRAND } from "./brand";

export const SITE = {
  name: BRAND.name,
  tagline: "Terrain intelligence for architecture",
  description:
    "TOPOLUMA turns any place on Earth into a site base: contours, terrain, buildings, roads, water, sections and analysis diagrams, exported to DXF, PDF, SVG, STL, OBJ, IFC and GeoJSON in seconds.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
};
