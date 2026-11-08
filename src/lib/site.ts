export const SITE = {
  name: "Terraslice",
  tagline: "Site context for any place on Earth",
  description:
    "Generate contours, terrain, buildings, roads, water and site sections for any location in the world, and export them to DXF, PDF, SVG, STL, OBJ, IFC and GeoJSON in seconds.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
};
