import type { Projector, UtmInfo } from "../geo/projection";
import type { Bounds, XY } from "../geo/types";

/** Most cells in an exported elevation grid (about 10 MB of text). */
export const DEM_MAX_CELLS = 1_500_000;
/** Most points in an XYZ file. */
export const XYZ_MAX_POINTS = 250_000;
export const NODATA = -9999;

/** ESRI WKT for a WGS 84 UTM zone, as written next to Esri grids and shapefiles (.prj). */
export function utmPrj(u: UtmInfo): string {
  const cm = u.zone * 6 - 183;
  return `PROJCS["WGS_1984_UTM_Zone_${u.zone}${u.south ? "S" : "N"}",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],`
    + `PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",${u.south ? "10000000.0" : "0.0"}],`
    + `PARAMETER["Central_Meridian",${cm.toFixed(1)}],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]`;
}

/**
 * Maps a straight row of points exactly at both ends and linearly between them. Over the few
 * kilometres of an area the map projection bends a line by far less than a millimetre, and this
 * saves a full projection per point on million-point grids.
 */
export function rowMapper(f: (x: number, y: number) => XY, x0: number, y0: number, x1: number, y1: number): (t: number) => XY {
  const a = f(x0, y0), b = f(x1, y1);
  return (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Elevation raster as an Esri ASCII grid in the area's UTM zone, north up, cells covering the
 * area's UTM extent; cells outside the area are NODATA. True elevations (no exaggeration).
 */
export function demAsciiGrid(proj: Projector, heightAt: (x: number, y: number) => number, resolution: number): { asc: string; cellsize: number; ncols: number; nrows: number } {
  const b = proj.bounds();
  const toUtm = proj.output("utm");
  const corners = [toUtm(b.minX, b.minY), toUtm(b.maxX, b.minY), toUtm(b.maxX, b.maxY), toUtm(b.minX, b.maxY)];
  const minE = Math.min(...corners.map((p) => p[0])), maxE = Math.max(...corners.map((p) => p[0]));
  const minN = Math.min(...corners.map((p) => p[1])), maxN = Math.max(...corners.map((p) => p[1]));
  let cell = Math.max(0.5, resolution);
  while (Math.ceil((maxE - minE) / cell) * Math.ceil((maxN - minN) / cell) > DEM_MAX_CELLS) cell *= 1.25;
  cell = Math.ceil(cell * 100) / 100;
  // snap the lower-left corner to the cell grid so tiles from neighbouring exports line up
  const xll = Math.floor(minE / cell) * cell, yll = Math.floor(minN / cell) * cell;
  const ncols = Math.ceil((maxE - xll) / cell), nrows = Math.ceil((maxN - yll) / cell);
  const inside = (x: number, y: number) => x >= b.minX - 1e-6 && x <= b.maxX + 1e-6 && y >= b.minY - 1e-6 && y <= b.maxY + 1e-6;
  const out: string[] = [
    `ncols ${ncols}`, `nrows ${nrows}`, `xllcorner ${xll.toFixed(3)}`, `yllcorner ${yll.toFixed(3)}`, `cellsize ${cell}`, `NODATA_value ${NODATA}`,
  ];
  const toLocal = (e: number, n: number) => proj.utmToLocal(e, n);
  const row: string[] = new Array(ncols);
  for (let r = 0; r < nrows; r++) {
    // rows run from north to south; values are sampled at cell centres
    const n = yll + (nrows - r - 0.5) * cell;
    const e0 = xll + 0.5 * cell, e1 = xll + (ncols - 0.5) * cell;
    const at = rowMapper(toLocal, e0, n, e1, n);
    for (let c = 0; c < ncols; c++) {
      const [x, y] = at(ncols > 1 ? c / (ncols - 1) : 0);
      if (!inside(x, y)) { row[c] = String(NODATA); continue; }
      const z = heightAt(x, y);
      row[c] = Number.isFinite(z) ? (Math.round(z * 100) / 100).toString() : String(NODATA);
    }
    out.push(row.join(" "));
  }
  return { asc: out.join("\n") + "\n", cellsize: cell, ncols, nrows };
}

/** Grid of elevation points "x y z" (space separated, one per line) in the output coordinates. */
export function xyzPoints(bounds: Bounds, spacing: number, heightAt: (x: number, y: number) => number, toOut: (x: number, y: number) => XY): { text: string; count: number; spacing: number } {
  const w = bounds.maxX - bounds.minX, h = bounds.maxY - bounds.minY;
  let s = Math.max(0.5, spacing);
  while ((Math.floor(w / s) + 1) * (Math.floor(h / s) + 1) > XYZ_MAX_POINTS) s *= 1.25;
  s = Math.ceil(s * 100) / 100;
  const nx = Math.floor(w / s) + 1, ny = Math.floor(h / s) + 1;
  const out: string[] = [];
  const lines: string[] = [];
  for (let j = 0; j < ny; j++) {
    const y = bounds.minY + j * s;
    const x1 = bounds.minX + (nx - 1) * s;
    const at = rowMapper(toOut, bounds.minX, y, x1, y);
    for (let i = 0; i < nx; i++) {
      const [ox, oy] = at(nx > 1 ? i / (nx - 1) : 0);
      lines.push(`${ox.toFixed(3)} ${oy.toFixed(3)} ${heightAt(bounds.minX + i * s, y).toFixed(2)}`);
    }
    if (lines.length > 20_000) { out.push(lines.join("\n")); lines.length = 0; }
  }
  if (lines.length) out.push(lines.join("\n"));
  return { text: out.join("\n") + "\n", count: nx * ny, spacing: s };
}
