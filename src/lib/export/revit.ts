import type { TerrainGrid } from "../geo/mesh";

/** Revit thins point files above this many points, so the file stays within it. */
export const REVIT_MAX_POINTS = 10_000;

/** Toposolid / toposurface points: "x,y,z" per line, metres, origin at the area's south-west corner. */
export function revitPointsCsv(grid: TerrainGrid): string {
  const lines: string[] = [];
  for (let j = 0; j < grid.ny; j++) {
    for (let i = 0; i < grid.nx; i++) {
      lines.push(`${(i * grid.dx).toFixed(3)},${(j * grid.dy).toFixed(3)},${grid.z[j * grid.nx + i].toFixed(3)}`);
    }
  }
  return lines.join("\r\n") + "\r\n";
}

export interface RevitGuide {
  title: string;
  csvName: string;
  ifcName: string | null;
  rhinoName: string | null;
  points: number;
  spacing: number;
  width: number;
  height: number;
  minZ: number;
  maxZ: number;
  utm: { name: string; epsg: number; eastings: number; northings: number; xAxisAbscissa: number; xAxisOrdinate: number };
}

/** Step-by-step instructions for bringing the kit into Revit. */
export function revitReadme(g: RevitGuide): string {
  const angle = (Math.atan2(g.utm.xAxisOrdinate, g.utm.xAxisAbscissa) * 180) / Math.PI;
  const side = angle >= 0 ? "east" : "west";
  const lines = [
    `${g.title} — Revit kit`,
    "",
    "All files share one local coordinate system: metres, origin (0,0) at the south-west corner of the area,",
    "X to the east, Y to true north, Z = elevation above mean sea level.",
    `Area ${Math.round(g.width)} x ${Math.round(g.height)} m, ground from ${g.minZ.toFixed(1)} to ${g.maxZ.toFixed(1)} m.`,
    "",
    "1. TERRAIN AS A TOPOSOLID (Revit 2024 and later)",
    `   ${g.csvName}: ${g.points} points every ${g.spacing.toFixed(1)} m, comma separated (x,y,z), no header.`,
    "   Massing & Site tab > Toposolid > Create from Import > Specify Points File.",
    "   Choose the CSV file and set the units to Meters when Revit asks.",
    "   Revit places the points relative to the project's internal origin.",
    "   Revit 2023 and earlier: Massing & Site tab > Toposurface > Create from Import > Specify Points File.",
    "   (Menu names can differ slightly between Revit versions.)",
    "",
  ];
  let step = 2;
  if (g.ifcName) {
    lines.push(
      `${step}. BUILDINGS, BRIDGES AND PROPOSED MASSING (IFC)`,
      `   ${g.ifcName}: Insert tab > Link IFC, positioning "Auto - Origin to Internal Origin".`,
      "   It lines up with the toposolid. The IFC also contains a terrain surface; hide it in the",
      "   linked model if you use the toposolid instead.",
      "",
    );
    step++;
  }
  if (g.rhinoName) {
    lines.push(
      `${step}. THE WHOLE MODEL FROM RHINO (Revit 2022 and later)`,
      `   ${g.rhinoName}: Insert tab > Link CAD (or Import CAD), file type Rhino 3DM files,`,
      "   positioning \"Auto - Origin to Internal Origin\", units Meters. Revit shows its surfaces,",
      "   solids and meshes; curves such as contours stay in Rhino.",
      "",
    );
    step++;
  }
  lines.push(
    `${step}. OPTIONAL: SHARED COORDINATES (UTM)`,
    `   The internal origin of these files is ${g.utm.name} (EPSG:${g.utm.epsg})`,
    `   E ${g.utm.eastings.toFixed(3)}, N ${g.utm.northings.toFixed(3)}, elevation 0.`,
    `   Here UTM grid north is ${Math.abs(angle).toFixed(4)}° ${side} of true north (the files' Y axis).`,
    "   Manage tab > Coordinates > Specify Coordinates at Point, pick the internal origin and enter",
    `   these values, with the angle from Project North to True North set to ${Math.abs(angle).toFixed(4)}° ${angle >= 0 ? "East" : "West"}.`,
    "   Check the result against a known point before relying on it.",
    "",
    "Accuracy: elevation comes from public elevation models (often 30 m resolution) and building heights",
    "partly from defaults. Use this for context and early design; it does not replace a site survey.",
  );
  return lines.join("\r\n") + "\r\n";
}
