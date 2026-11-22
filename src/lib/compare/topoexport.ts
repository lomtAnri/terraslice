/**
 * Facts for the TOPOLUMA vs TopoExport page. Every TopoExport entry comes from TopoExport's own pages
 * (sources below), checked on the date given; nothing here is estimated. When their site changes,
 * update the entries and the date together. TOPOLUMA entries describe this code base.
 */

import { MAX_AREA_KM2 } from "../settings";

export const CHECKED = "2026-11-14";
export const CHECKED_LABEL = "14 November 2026";
/** When this page's own text last changed (the TopoExport facts keep their CHECKED date). */
export const UPDATED = "2026-11-15";

export const SOURCES = [
  { label: "TopoExport home page", url: "https://topoexport.com/" },
  { label: "TopoExport plans and pricing", url: "https://app.topoexport.com/plans" },
  { label: "TopoExport API pricing", url: "https://topoexport.com/api" },
];

/** One row of the comparison table: what each tool offers for the same question. */
export interface Row { topic: string; topoluma: string; topoexport: string }

export const ROWS: Row[] = [
  {
    topic: "Price today",
    topoluma: "Free during the beta, every feature included. Planned after the beta: Free, Pro at $9.99/month early access ($19.99 later), Studio at $49.99/month. Nothing is charged without your agreement.",
    topoexport: "BASIC free; PRO $39/month; PRO+ $99/month (yearly billing advertised as 50% cheaper). Prices as shown in US dollars on its plans page.",
  },
  {
    topic: "Largest area per export",
    topoluma: `${MAX_AREA_KM2} km² for everyone during the beta.`,
    topoexport: "1 km² on BASIC, 10 km² on PRO, 50 km² on PRO+.",
  },
  {
    topic: "Export allowance",
    topoluma: "No daily or monthly export count during the beta, and exporting works without an account (an account saves projects and files). Map-data requests are rate-limited per network to protect the free data services.",
    topoexport: "BASIC: 2 exports per day. PRO: unlimited BASIC exports plus 5 PRO exports per month. PRO+: unlimited BASIC plus 20 PRO+ exports per month.",
  },
  {
    topic: "Terrain data",
    topoluma: "Copernicus GLO-30 (about 30 m) on all land, and national elevation models down to about 1 m where they are open, through Mapterhorn.",
    topoexport: "DTM at 10 m on BASIC; 5 m worldwide and 0.5 m in its listed countries on PRO and PRO+.",
  },
  {
    topic: "Contour lines",
    topoluma: "Interval from 0.25 m to 100 m with index lines, labels and smoothing; real accuracy follows the elevation source.",
    topoexport: "Listed as 5 m on BASIC and 0.1 m on PRO and PRO+ (in its listed countries).",
  },
  {
    topic: "Map layers",
    topoluma: "Buildings with heights, roads by class, paths, railways, water, vegetation and trees from OpenStreetMap, plus trees generated from ESA WorldCover. Parcels are drawn or imported by you.",
    topoexport: "Buildings, cadastral parcels (in listed countries), roads, railways, waterways, building shadows, trees and green spaces, AI-detected trees on PRO and PRO+, LoD2 roofs in Germany and Switzerland.",
  },
  {
    topic: "File formats",
    topoluma: "DXF 2D, DXF 3D, SVG, PDF, Rhino 3DM, a Revit kit (toposolid points + IFC), IFC 4, SketchUp DAE, OBJ, glTF GLB, STL, GeoJSON, Google Earth KML, LandXML, DEM grid and XYZ points; sections as DXF, PDF, SVG and CSV; analysis and plan sheets as PDF, SVG, PNG and JPEG.",
    topoexport: "DXF, PDF, SVG, OBJ and STL on every plan; IFC and Revit (RVT) on PRO+.",
  },
  {
    topic: "Coordinates",
    topoluma: "Local metres from the south-west corner or the centre, or UTM; IFC carries a map conversion to UTM; GeoJSON in WGS 84.",
    topoexport: "Georeferenced model on PRO and PRO+.",
  },
  {
    topic: "Sections",
    topoluma: "Up to 12 per project inside the chosen area, with buildings cut on the line and elevations behind.",
    topoexport: "2 per day up to 1 km on BASIC; unlimited up to 5 km on PRO and PRO+.",
  },
  {
    topic: "Site analysis",
    topoluma: "Sun path, shadows and insolation sheets, wind roses, slope, aspect, figure-ground, heights, uses, walking distance, modelled noise, parcel rules and a site plan editor.",
    topoexport: "A building shadows layer; other analysis tools are not listed on its plans page.",
  },
  {
    topic: "Your own files",
    topoluma: "Import DXF, GeoJSON, KML, KMZ and shapefiles with their coordinate system; they are kept with the project.",
    topoexport: "Not listed on its plans page.",
  },
  {
    topic: "API",
    topoluma: "No public API.",
    topoexport: "Yes: 10,000 API credits on PRO+, and separate usage-based API pricing.",
  },
];

/** Where TopoExport is the better choice, stated plainly. */
export const TOPOEXPORT_STRENGTHS = [
  "Finer terrain in its listed countries: 0.5 m DTM and contours listed at 0.1 m on the paid plans.",
  "Cadastral parcels in its listed countries, and LoD2 buildings with roof shapes in Germany and Switzerland.",
  "Native Revit (RVT) files on PRO+, and an API for automated exports.",
  "An established product: TopoExport states that more than 100,000 people use it every month.",
];

/** Where TOPOLUMA is the better choice, stated plainly. */
export const TOPOLUMA_STRENGTHS = [
  `Large sites at no cost during the beta: up to ${MAX_AREA_KM2} km² per export, with IFC, OBJ, STL and 3D DXF included.`,
  "Site analysis in the same tool: sun and shadow studies, insolation, wind roses, slope and aspect and the diagrams of an analysis board.",
  "A site plan editor with CAD-style precision and presentation sheets from A4 to A0.",
  "Your own survey or CAD files imported into the project with their coordinate system.",
];

/**
 * Questions people ask when they look for a TopoExport alternative. Every answer restates facts from
 * ROWS above (same sources, same date); nothing new is claimed here.
 */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is there a free alternative to TopoExport?",
    a: `Yes. TOPOLUMA is free during its beta with every feature included: areas up to ${MAX_AREA_KM2} km² per export, no daily export count, and every export format, including Rhino 3DM, IFC with a Revit kit, LandXML and DEM. Exporting works without an account. TopoExport's free BASIC plan, as published on its plans page, allows 1 km² and 2 exports per day.`,
  },
  {
    q: "What is the difference between TopoExport and TOPOLUMA?",
    a: "Both turn a place on the map into CAD, BIM and 3D files. TopoExport has finer terrain and cadastral parcels in its listed countries, LoD2 roofs in Germany and Switzerland, Revit files and an API. TOPOLUMA adds site analysis (sun and shadows, insolation, wind, slope and aspect), a site plan editor, presentation sheets and the import of your own survey or CAD files.",
  },
  {
    q: "Does TOPOLUMA export the same file formats as TopoExport?",
    a: "TOPOLUMA exports DXF (2D and 3D), PDF, SVG, Rhino 3DM, IFC 4, SketchUp DAE, OBJ, glTF GLB, STL, GeoJSON, KML, LandXML, a DEM grid and XYZ points, plus sections and analysis sheets. TopoExport lists DXF, PDF, SVG, OBJ and STL on every plan, and IFC and Revit (RVT) on PRO+. TOPOLUMA does not write RVT, which is a closed format; its Revit kit is a toposolid points file and a georeferenced IFC with step-by-step instructions, and Revit 2022 and later can also link its Rhino 3DM.",
  },
  {
    q: "Which one has more accurate contour lines?",
    a: "It depends on the country. TopoExport lists a 0.5 m terrain model and 0.1 m contours on its paid plans in its listed countries. TOPOLUMA uses Copernicus GLO-30 (about 30 m) everywhere and national models down to about 1 m where they are open, with an interval you choose from 0.25 m to 100 m. Neither replaces a site survey.",
  },
  {
    q: "Is TOPOLUMA affiliated with TopoExport?",
    a: "No. TOPOLUMA is an independent product. TopoExport is a trademark of its owner, and its details on this page come from its own website.",
  },
];
