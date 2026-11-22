import { BRAND } from "./brand";

export const SITE = {
  name: BRAND.name,
  tagline: "Terrain intelligence for architecture",
  description:
    "Turn any place on Earth into a site base: contours, terrain, buildings, sections and analysis, exported to DXF, PDF, Rhino 3DM, IFC for Revit, SketchUp, STL, OBJ, LandXML and more.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
};
