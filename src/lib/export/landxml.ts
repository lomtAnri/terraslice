import type { TerrainGrid } from "../geo/mesh";
import type { XY } from "../geo/types";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface LandXmlMeta {
  title: string;
  description: string;
  date: Date;
  epsg: number;
  crsName: string;
  url: string;
}

/**
 * LandXML 1.2 TIN surface of the existing ground for Civil 3D, InfraWorks and survey software.
 * Points are "northing easting elevation" in the given projected system (UTM here), metres.
 */
export function terrainToLandXml(grid: TerrainGrid, toProjected: (x: number, y: number) => XY, meta: LandXmlMeta): string {
  const { nx, ny } = grid;
  const iso = meta.date.toISOString();
  let zmin = Infinity, zmax = -Infinity;
  for (const z of grid.z) { if (z < zmin) zmin = z; if (z > zmax) zmax = z; }
  const area = (nx - 1) * grid.dx * (ny - 1) * grid.dy;
  const out: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.landxml.org/schema/LandXML-1.2 http://www.landxml.org/schema/LandXML-1.2/LandXML-1.2.xsd" date="${iso.slice(0, 10)}" time="${iso.slice(11, 19)}" version="1.2" language="English" readOnly="false">`,
    `<Units><Metric areaUnit="squareMeter" linearUnit="meter" volumeUnit="cubicMeter" temperatureUnit="celsius" pressureUnit="milliBars" diameterUnit="millimeter" angularUnit="decimal degrees" directionUnit="decimal degrees"/></Units>`,
    `<CoordinateSystem name="${esc(meta.crsName)}" epsgCode="${meta.epsg}" horizontalDatum="WGS84" verticalDatum="Mean sea level (from the source elevation models)"/>`,
    `<Project name="${esc(meta.title)}" desc="${esc(meta.description)}"/>`,
    `<Application name="TOPOLUMA" manufacturer="TOPOLUMA" version="1" manufacturerURL="${esc(meta.url)}" timeStamp="${iso.slice(0, 19)}"/>`,
    `<Surfaces name="TOPOLUMA">`,
    `<Surface name="Existing ground" desc="${esc(meta.description)}">`,
    `<Definition surfType="TIN" area2DSurf="${area.toFixed(1)}" elevMax="${zmax.toFixed(3)}" elevMin="${zmin.toFixed(3)}">`,
    `<Pnts>`,
  ];
  const lines: string[] = [];
  const flush = () => { if (lines.length) { out.push(lines.join("\n")); lines.length = 0; } };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const [e, n] = toProjected(grid.minX + i * grid.dx, grid.minY + j * grid.dy);
      lines.push(`<P id="${k + 1}">${n.toFixed(3)} ${e.toFixed(3)} ${grid.z[k].toFixed(3)}</P>`);
      if (lines.length >= 20_000) flush();
    }
  }
  flush();
  out.push(`</Pnts>`, `<Faces>`);
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i + 1, b = a + 1, c = a + nx, d = c + 1;
      lines.push(`<F>${a} ${b} ${d}</F>`, `<F>${a} ${d} ${c}</F>`);
      if (lines.length >= 20_000) flush();
    }
  }
  flush();
  out.push(`</Faces>`, `</Definition>`, `</Surface>`, `</Surfaces>`, `</LandXML>`);
  return out.join("\n") + "\n";
}
