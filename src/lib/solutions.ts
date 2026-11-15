/**
 * Landing pages for what people search for. Each page states what TOPOLUMA actually does for
 * that task, its limits, and how to do it, so the pages are useful on their own and do not repeat
 * each other. No invented numbers or testimonials.
 */

export interface Solution {
  slug: string;
  /** H1 and the search intent */
  title: string;
  description: string;
  intro: string;
  points: [string, string][];
  steps: string[];
  limits: string;
  /** where in the guide the details are */
  guide: string;
  /** closest other pages (slugs), linked under "Related"; falls back to the first others */
  related?: string[];
  /** a real screenshot of the studio doing this task */
  image?: SolutionImage;
  /** who uses it and for what */
  useCases?: [string, string][];
  /** questions people ask about this task; also published as FAQPage */
  faq?: { q: string; a: string }[];
  /** guides that go deeper into this task (slugs) */
  guides?: string[];
}

export interface SolutionImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
}

/** Real screenshots of the studio (Matterhorn area). Map data credit kept in every caption that shows map data. */
const IMG = {
  contours: {
    src: "/images/solutions/contour-lines-settings-studio.webp", width: 800, height: 756,
    alt: "TOPOLUMA studio with the contour settings open (20 m interval, index line every 5th line, light smoothing, elevation labels) over a contour map of the Matterhorn",
    caption: "Contour settings in the studio, with the lines traced over the Matterhorn. Map data © OpenStreetMap contributors.",
  },
  section: {
    src: "/images/solutions/terrain-section-profile.webp", width: 800, height: 756,
    alt: "A terrain section A–A′ drawn across the Matterhorn in TOPOLUMA, showing the ground profile from about 2,850 m to 4,475 m with DXF, PDF, SVG and CSV export buttons",
    caption: "A section through the terrain, drawn on the map and exported as DXF, PDF, SVG or CSV. Map data © OpenStreetMap contributors.",
  },
  analysis: {
    src: "/images/solutions/site-analysis-elevation-diagram.webp", width: 800, height: 756,
    alt: "The Analysis panel listing site diagrams (figure-ground, land use, building heights, walking distance, road noise, shadows, sun hours, wind, elevation, slope, aspect) next to a preview of an A3 elevation diagram sheet",
    caption: "Site analysis diagrams and the preview of an A3 sheet with legend, north arrow and scale bar.",
  },
  plan: {
    src: "/images/solutions/cad-site-plan-editor.webp", width: 800, height: 756,
    alt: "The TOPOLUMA site plan editor with drawing tools, layers for proposed buildings, roads and landscape, and snapping to corners, midpoints, intersections and edges",
    caption: "The site plan editor, drawing in metres over the generated site. Map data © OpenStreetMap contributors.",
  },
  export: {
    src: "/images/solutions/export-dxf-ifc-stl-formats.webp", width: 800, height: 756,
    alt: "The TOPOLUMA Export panel with DXF 2D, DXF 3D, SVG, PDF, STL, OBJ, IFC 4 and GeoJSON formats, coordinates set to local south-west, local centre or UTM 32N, and an A3 sheet",
    caption: "The Export panel: formats, coordinates and sheet. Several formats download together as a ZIP with a README. Map data © OpenStreetMap contributors.",
  },
  layersImport: {
    src: "/images/solutions/contour-lines-settings-studio.webp", width: 800, height: 756,
    alt: "The Layers panel in the TOPOLUMA studio: the Your files section for importing DXF, GeoJSON, KML, KMZ or shapefiles, above the terrain and contour settings, next to the map of the Matterhorn area",
    caption: "The Layers panel: import your own DXF, GeoJSON, KML, KMZ or shapefile under Your files; the terrain and contour settings follow below. Map data © OpenStreetMap contributors.",
  },
  terrain3d: {
    src: "/images/solutions/3d-terrain-matterhorn.webp", width: 620, height: 760,
    alt: "The Matterhorn as 3D terrain in the TOPOLUMA studio, with Sentinel-2 satellite imagery draped over the elevation model",
    caption: "The 3D view in the studio. Imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0).",
  },
} satisfies Record<string, SolutionImage>;

/**
 * The deeper part of the pages people search for most: who it is for, the questions they ask and a
 * screenshot. Every answer describes the product as built (settings.ts, export/*, the help page).
 */
const DETAILS: Record<string, Pick<Solution, "image" | "useCases" | "faq" | "guides">> = {
  "contour-line-generator": {
    image: IMG.contours,
    guides: ["export-contour-lines-to-dxf", "choosing-contour-interval", "dem-to-dxf-contours"],
    useCases: [
      ["Architects", "A contour base for site plans, sections and massing studies while the survey is still on its way."],
      ["Landscape designers", "See how a garden, park or slope falls before planning paths, terraces and planting."],
      ["Engineers and planners", "Contours for feasibility studies and route options, ahead of a survey."],
      ["Students", "Contours for a studio project site anywhere in the world, without installing GIS software."],
    ],
    faq: [
      { q: "How accurate are the contour lines?", a: "As accurate as the elevation model under them. In most of the world that is Copernicus GLO-30, a 30 m surface model, so errors of several metres are possible in steep or wooded terrain. Where an open national model exists, the source is much finer, down to about 1 m. Use the lines for design and context, and survey the plot before detailed design." },
      { q: "Which contour interval should I choose?", a: "Start from the interval the studio suggests for the relief of your area, then check it against the drawing scale: lines closer than about 1 mm on paper start to merge. On 30 m data a very fine interval adds lines but not detail, because the extra lines are interpolated." },
      { q: "Do the contours keep their elevation in AutoCAD and Civil 3D?", a: "Yes. In the DXF every contour is a polyline with its elevation as Z, on the CONTOUR_MINOR or CONTOUR_INDEX layer, so Civil 3D can build a surface from them. Labels are on CONTOUR_LABELS, so you can switch them off." },
      { q: "Can I use the contours in QGIS or ArcGIS?", a: "Export GeoJSON in WGS 84. Every line carries its elevation as a property, so it can be styled or labelled by height straight away." },
      { q: "How large an area can I draw?", a: "Up to 150 km². A smaller area gives a faster preview and a lighter file, so draw only what the drawing needs." },
    ],
  },
  "3d-terrain-generator": {
    image: IMG.terrain3d,
    guides: ["3d-print-terrain-model-stl", "free-dem-elevation-data-sources", "terrain-ifc-revit-archicad"],
    useCases: [
      ["Site models", "A physical model of the site for a review or a competition, printed from STL."],
      ["Renders and animations", "Real terrain under a design in Blender, Rhino or SketchUp, from OBJ with buildings and trees as separate objects."],
      ["BIM context", "The ground and surrounding masses in Revit or ArchiCAD from a georeferenced IFC 4."],
      ["Teaching and outreach", "A real mountain, valley or coastline in 3D for a class, a talk or a poster."],
    ],
    faq: [
      { q: "Where does the 3D terrain come from?", a: "From Mapterhorn, an open terrain tile set: Copernicus GLO-30 (about 30 m) everywhere on land, and open national elevation models, down to about 1 m, where they exist. The data page lists what is used where." },
      { q: "Can I 3D print the terrain?", a: "Yes. STL is exported as a watertight solid with a base below the lowest point, and you can set the printed size of the longest side in millimetres (20 to 2,000 mm). The 3D printing guide covers exaggeration, base and slicer settings." },
      { q: "Which format should I use for Blender, Rhino or SketchUp?", a: "OBJ, in metres, with terrain, buildings and trees as named objects. Choose Z-up for CAD programs and Rhino, Y-up for Blender, 3ds Max and Unity." },
      { q: "What does vertical exaggeration do?", a: "It multiplies the heights in the exported model by 1× to 5×, which makes gentle relief readable in a print or a render. Keep it at 1× for anything you measure, and for BIM." },
      { q: "Are buildings included?", a: "If the Buildings layer is on, OpenStreetMap footprints are extruded to their mapped height or number of levels, or to the default height you set for untagged buildings." },
    ],
  },
  "topographic-map-generator": {
    image: IMG.export,
    guides: ["choosing-contour-interval", "export-contour-lines-to-dxf"],
    useCases: [
      ["Site and location plans", "A to-scale base for planning drawings and design boards."],
      ["Fieldwork and hiking", "A printable contour map of an area, at the scale and paper size you choose."],
      ["Graphic work", "A vector map to restyle in Illustrator, Inkscape or Affinity Designer from SVG."],
    ],
    faq: [
      { q: "Which scales and paper sizes can I print?", a: "Any scale from 1:50 to 1:200,000 on A4 to A0, portrait or landscape. The Export panel tells you whether the area fits the sheet at that scale, or you can choose Fit to sheet." },
      { q: "Is the map vector or an image?", a: "PDF and SVG are vector drawings, so lines stay sharp at any zoom and the SVG can be restyled in a vector editor. The same map is also available as DXF for CAD." },
      { q: "Does the map show contour labels?", a: "Yes, elevation labels can run along the index contours. You choose the interval, how often an index line appears and how much smoothing is applied." },
      { q: "Is it an official topographic map?", a: "No. It is drawn from OpenStreetMap and open elevation models, so it is as complete as those sources. Where accuracy matters, check it against your national mapping agency's maps." },
    ],
  },
  "cad-terrain-export": {
    image: IMG.export,
    guides: ["terrain-ifc-revit-archicad", "export-contour-lines-to-dxf", "dem-to-dxf-contours"],
    useCases: [
      ["Design base in CAD", "Contours at their heights in AutoCAD, BricsCAD or Vectorworks to draw the scheme over."],
      ["Surfaces in Civil 3D", "A TIN surface built from the contour polylines for early grading studies."],
      ["BIM site", "A toposolid or mesh in Revit or ArchiCAD, from IFC 4 or from DXF contours."],
    ],
    faq: [
      { q: "How do I get the terrain into Revit?", a: "Either link the IFC 4 file (terrain mesh and context buildings, already placed), or import the DXF in metres, origin to origin, and create a Toposolid from the contours (Revit 2024 and later) or a Toposurface in earlier versions. The Revit and ArchiCAD guide walks through both." },
      { q: "Should I export in local coordinates or UTM?", a: "Local coordinates (from the south-west corner or the centre) keep numbers small, which CAD programs handle best. Choose UTM when the drawing must line up with a survey or GIS data in the same zone; the README states the zone and its EPSG code." },
      { q: "Why is the DXF written as R12?", a: "R12 is the most widely readable DXF version, so it opens in almost every CAD, BIM and GIS program. The trade-off is that it has no hatches or dimension objects." },
      { q: "Can the exported terrain replace a survey?", a: "No. It is built from open elevation models, about 30 m in most of the world. It is a reliable base for context and early design, but levels you build to need a survey." },
    ],
  },
  "dxf-site-plan-export": {
    image: IMG.export,
    guides: ["export-contour-lines-to-dxf", "terrain-ifc-revit-archicad"],
    useCases: [
      ["Starting a project", "The surroundings of a new site in CAD in minutes, instead of tracing a map."],
      ["Competitions", "A consistent context drawing for anywhere in the world, on layers you can restyle."],
      ["Checking a survey", "Context around a surveyed plot, placed in UTM so the two line up."],
    ],
    faq: [
      { q: "Which layers are in the DXF?", a: "CONTOUR_MINOR, CONTOUR_INDEX and CONTOUR_LABELS for the terrain; BUILDINGS, ROADS_MAJOR, ROADS_MINOR, PATHS and RAILWAYS; WATER and WATERWAYS; VEGETATION and TREES; plus AREA_BOUNDARY and ATTRIBUTION. Map layers you turn off in the studio are left out of the drawing." },
      { q: "Which programs open it?", a: "The file is DXF R12, which AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino, SketchUp Pro and QGIS all read." },
      { q: "What units does it use?", a: "Metres. If your template is in millimetres, insert it with the units set to metres or scale it by 1,000." },
      { q: "Can I get the buildings in 3D too?", a: "Yes: tick DXF 3D for 3D faces of the terrain and buildings, or IFC 4 for BIM. Both can download in the same ZIP as the 2D plan." },
    ],
  },
  "3d-terrain-model-export": {
    image: IMG.terrain3d,
    guides: ["3d-print-terrain-model-stl", "terrain-ifc-revit-archicad"],
    useCases: [
      ["3D printing", "A watertight STL scaled to the size of your printer bed."],
      ["Modelling and rendering", "OBJ in Rhino, SketchUp, Blender or 3ds Max as the ground under a design."],
      ["BIM", "IFC 4 terrain and buildings with a map conversion to UTM."],
    ],
    faq: [
      { q: "What is the difference between the STL and the OBJ?", a: "STL is one closed solid with a base, made for printing; it can be scaled so the longest side has a size in millimetres. OBJ keeps terrain, buildings and trees as separate named objects in metres, made for modelling and rendering." },
      { q: "Is the vertical exaggeration applied to every format?", a: "It is applied to STL, OBJ and DXF 3D. The IFC terrain is always at true height, because a BIM model should not be exaggerated." },
      { q: "How detailed is the terrain mesh?", a: "You choose a mesh resolution from 2 m to 50 m. For large areas the mesh is coarsened automatically so the file stays workable, and a mesh finer than the source data (about 30 m in most places) gives a smoother surface, not more detail." },
      { q: "Can I export only the terrain?", a: "Yes. Turn off buildings and trees in Layers and keep the 3D terrain surface on. Turn the terrain off instead to export only buildings and trees." },
    ],
  },
  "terrain-analysis-software": {
    image: IMG.section,
    guides: ["free-dem-elevation-data-sources", "choosing-contour-interval", "dem-to-dxf-contours"],
    useCases: [
      ["Site selection", "Compare how steep and how exposed several candidate sites are before visiting them."],
      ["Early design", "Find where a building needs a stepped section and where paths can stay gentle."],
      ["Reports and boards", "Elevation, slope and aspect diagrams with a legend and scale for a feasibility report."],
    ],
    faq: [
      { q: "Which terrain diagrams are available?", a: "Elevation bands with contours, slope and aspect, in the Analysis tab, on sheets from A4 to A1. Sections are drawn on the map and export as DXF, PDF, SVG or CSV." },
      { q: "What does a section show?", a: "The ground profile along the line you draw, with optional vertical exaggeration. Buildings on the line are drawn cut, and buildings and trees behind it are drawn in elevation, to the depth you choose." },
      { q: "Is the elevation a bare-earth model?", a: "Not everywhere. Copernicus GLO-30, used in most of the world, is a surface model, so in dense forest or cities the ground can read several metres high. Many national lidar models are bare earth." },
      { q: "Can I use it instead of a topographic survey?", a: "No. It shows the shape of the land, which is what early decisions need, but it cannot show retaining walls, kerbs or small earthworks, and its vertical error can be several metres." },
    ],
  },
  "architectural-site-analysis-software": {
    image: IMG.analysis,
    guides: ["choosing-contour-interval"],
    useCases: [
      ["Design studios", "The standard analysis diagrams for a student project, ready to lay out on a board."],
      ["Competitions and feasibility", "Context, climate and terrain diagrams for a site you have not visited yet."],
      ["Planning applications", "A consistent set of context diagrams with legends and scale bars."],
    ],
    faq: [
      { q: "Which diagrams can I make?", a: "Figure-ground, streets and green space, land use, building heights, building use and age, walking distance, modelled road noise, shadows, sun hours, wind, elevation, slope and aspect, and a 3D sketch of the site." },
      { q: "Where does the wind data come from?", a: "From ERA5 reanalysis (Copernicus Climate Change Service) through Open-Meteo: hourly wind 10 m above ground, summarised into wind roses." },
      { q: "How reliable are building heights and uses?", a: "They come from OpenStreetMap, which maps heights and uses for some buildings and not others. Each diagram states how many buildings have the value mapped, and you set the height used for the rest." },
      { q: "Can I add my own parcel or survey?", a: "Yes. Import a DXF, GeoJSON or KML in Layers and it is drawn over the diagrams in its own colours." },
    ],
  },
  "cad-site-plan-generator": { image: IMG.plan },
  "gis-site-analysis-tool": { image: IMG.layersImport },
};

const BASE: Solution[] = [
  {
    slug: "architectural-site-analysis-software",
    title: "Architectural site analysis software",
    description: "Make the diagrams of an architectural site analysis in the browser: figure-ground, heights, uses, walking distance, noise, sun, shadow and wind, with legends and scale.",
    intro: "A site analysis board usually takes days of tracing maps. TOPOLUMA draws the standard diagrams from open data around any site and lays them out on a sheet you can print or edit.",
    points: [
      ["Diagrams from data", "Figure-ground, streets and green space, building heights in bands, building use and age, land use, walking distance in minutes, modelled road noise, shadows, elevation, slope and aspect."],
      ["Climate", "Sun path and shadows for any date, insolation sheets, and wind roses from five years of hourly data."],
      ["Figures", "Coverage, estimated floor area and floor area ratio, green share and street length inside the frame."],
      ["Ready for a board", "One diagram or a set on A4 to A1, as PDF, PNG, JPEG or SVG, each with a legend, north arrow and scale bar."],
    ],
    steps: ["Search the site and draw the area.", "Generate the preview.", "Open Analysis, choose a circle or square around the site and its size.", "Pick the diagrams and download the sheet."],
    limits: "Building heights, uses and ages come from OpenStreetMap and are only as complete as the map; each diagram states how many buildings have the value mapped. Noise is a model from road classes, not a measurement.",
    guide: "/help#analysis",
    related: ["sun-path-analysis-tool", "architectural-shadow-analysis", "terrain-analysis-software", "gis-site-analysis-tool"],
  },
  {
    slug: "gis-site-analysis-tool",
    title: "GIS site analysis tool for designers",
    description: "Site analysis with GIS data but without a GIS: OpenStreetMap layers, terrain, land cover and your own DXF, KML, GeoJSON or shapefiles, with coordinate systems handled for you.",
    intro: "TOPOLUMA gives architects and landscape designers the GIS layers they need around a site without setting up QGIS: open data, your own files and the coordinate systems in one place.",
    points: [
      ["Open data", "OpenStreetMap buildings, roads, railways, water and vegetation; ESA WorldCover tree cover; terrain from Mapterhorn (Copernicus GLO-30 and national models)."],
      ["Your files", "Import DXF, GeoJSON, KML, KMZ and shapefiles. Choose WGS 84, a UTM zone, an EPSG code or a proj4 string; the system is guessed from the file first."],
      ["Measurements", "Distance, path length, area and perimeter on the map; parcel sides, angles and the direction each side faces."],
      ["Back to GIS", "Export GeoJSON in WGS 84, or DXF and IFC in UTM, so the work goes back into QGIS or ArcGIS."],
    ],
    steps: ["Draw the area or import a file and set the area around it.", "Choose the layers and generate.", "Check the coordinate system of each imported file in Layers.", "Export the formats you need."],
    limits: "TOPOLUMA is not a full GIS: there is no attribute table editing, raster analysis or custom projections for output beyond local metres and UTM.",
    guide: "/help#layers",
    related: ["architectural-site-analysis-software", "terrain-analysis-software", "dxf-site-plan-export", "contour-line-generator"],
  },
  {
    slug: "terrain-analysis-software",
    title: "Terrain analysis software for building sites",
    description: "Read the ground of a site: contours, elevation, slope and aspect maps, height difference across a plot and terrain sections, from global elevation data.",
    intro: "Before a survey arrives, TOPOLUMA shows how a site falls: contours, slope and aspect, the height difference across the plot, and sections through the ground.",
    points: [
      ["Contours", "Any interval from 0.25 m to 100 m, index contours and labels, with a suggested interval for the relief."],
      ["Slope and aspect", "Elevation, slope and aspect diagrams in the Analysis tab."],
      ["Across the plot", "Height difference and average slope of a parcel once the preview is generated."],
      ["Sections", "Ground profiles with vertical exaggeration, buildings cut on the line and trees behind."],
    ],
    steps: ["Draw the area.", "Set the contour interval and generate.", "Draw the parcel in the Parcel tab for its height difference and slope.", "Cut sections where the ground matters."],
    limits: "The elevation data is about 30 m in most of the world (Copernicus GLO-30), finer where an open national model exists. It shows the shape of the land, not retaining walls or small earthworks, and it is not a substitute for a survey.",
    related: ["contour-line-generator", "3d-terrain-generator", "topographic-map-generator", "cad-terrain-export"],
    guide: "/data-sources",
  },
  {
    slug: "topographic-map-generator",
    title: "Topographic map generator",
    description: "Generate a topographic map of any area with contours, buildings, roads and water, and download it as a true-scale PDF or SVG, or as DXF for CAD.",
    intro: "Draw a rectangle anywhere and TOPOLUMA makes a topographic map of it: contours with index lines and labels, buildings, roads, railways, water and vegetation, at the scale you choose.",
    points: [
      ["True scale", "PDF and SVG at 1:50 to 1:200,000 on A4 to A0, with a title block, north arrow and scale bar."],
      ["Contours your way", "Interval, index lines, labels and smoothing."],
      ["Layers", "Buildings, roads by class, paths, railways, waterways, water bodies, vegetation and trees."],
      ["CAD and GIS too", "The same map as DXF on named layers in metres, or as GeoJSON."],
    ],
    steps: ["Search the place and draw the area (up to 150 km²).", "Choose the layers and contour interval.", "In Export, choose the paper and scale; the panel says whether it fits.", "Download PDF, SVG or DXF."],
    limits: "Map content comes from OpenStreetMap and global elevation models; check it against official maps where accuracy matters.",
    guide: "/help#export",
    related: ["contour-line-generator", "dxf-site-plan-export", "3d-terrain-generator", "terrain-analysis-software"],
  },
  {
    slug: "contour-line-generator",
    title: "Contour line generator",
    description: "Generate contour lines for any area on Earth from global and national elevation models, with index lines and labels, and download them as DXF at their elevations, PDF, SVG or GeoJSON.",
    intro: "Draw an area and TOPOLUMA traces contour lines from the terrain model in your browser. Choose the interval, index lines, smoothing and labels, check the result on the map or in 3D, then take the lines into CAD or GIS.",
    points: [
      ["Your interval", "From 0.25 m to 100 m, with an interval suggested from the relief of the area. Index lines every 2nd, 4th, 5th or 10th line."],
      ["Readable lines", "Smoothing in steps from off to strong, and elevation labels along the index lines."],
      ["At their height in CAD", "In DXF each contour is a polyline at its elevation on CONTOUR_MINOR or CONTOUR_INDEX, labels on CONTOUR_LABELS, so Civil 3D or Revit can build a surface from them."],
      ["Paper and GIS", "True-scale PDF and SVG with a title block, north arrow and scale bar, or GeoJSON in WGS 84 with the elevation on every line."],
    ],
    steps: ["Search the place and draw the area (up to 150 km²).", "In Layers, set the interval, index lines, smoothing and labels.", "Generate the preview and check the lines on the map or in 3D.", "In Export, choose DXF, PDF, SVG or GeoJSON and the coordinates, and download."],
    limits: "Contours are traced from the elevation model: about 30 m (Copernicus GLO-30) in most of the world, finer where an open national model exists. A fine interval over a coarse model looks precise but is interpolated, so it will not show terraces, retaining walls or small earthworks. It is a design base, not a survey.",
    guide: "/guides/export-contour-lines-to-dxf",
    related: ["topographic-map-generator", "dxf-site-plan-export", "terrain-analysis-software", "cad-terrain-export"],
  },
  {
    slug: "3d-terrain-generator",
    title: "3D terrain generator",
    description: "Turn any place on Earth into 3D terrain from real elevation data: explore it in the browser with buildings or imagery, then export OBJ, STL for 3D printing, DXF 3D or IFC.",
    intro: "TOPOLUMA builds 3D terrain from global and national elevation models. Look at the site in 3D in the browser, set the mesh and the vertical exaggeration, and download a model for CAD, BIM, rendering or a 3D printer.",
    points: [
      ["3D in the browser", "The terrain in 3D with OpenStreetMap buildings, roads and water, or with satellite imagery draped over it, at true scale by default."],
      ["A mesh you control", "Mesh resolution from 2 m to 50 m and vertical exaggeration from 1× to 5× for the exported terrain."],
      ["Ready to print", "A watertight STL with a solid base of the thickness you set, scaled to the print width you choose."],
      ["Ready for CAD and BIM", "OBJ with named objects (Z-up or Y-up), DXF 3D faces, and IFC 4 with triangulated terrain and a map conversion to UTM."],
    ],
    steps: ["Search the place and draw the area.", "Turn on 3D view to read the terrain, and keep the 3D terrain surface on in Layers.", "Set the mesh resolution, the exaggeration and, for STL, the base thickness and print width.", "Export OBJ, STL, DXF 3D or IFC."],
    limits: "The model follows the elevation data, so it is smoothed at the resolution of the source (about 30 m in most places). A 2 m mesh over 30 m data gives a smoother surface, not more detail. Buildings are extruded footprints with mapped or default heights.",
    guide: "/help#export",
    related: ["3d-terrain-model-export", "terrain-analysis-software", "contour-line-generator", "cad-terrain-export"],
  },
  {
    slug: "cad-site-plan-generator",
    title: "CAD site plan generator",
    description: "Draw a site plan to scale over the real surroundings with CAD-style tools, then download a vector PDF or SVG sheet or a presentation image.",
    intro: "TOPOLUMA puts the generated site under a drawing board in metres. Draw the proposal with CAD precision, add buildings, trees and parking, and download a sheet at a true scale.",
    points: [
      ["CAD precision", "Typed lengths and angles, offsets, 15° steps, snapping to corners, midpoints and edges of the site and your files, rotate around a base point."],
      ["Site elements", "Buildings with height and roof, trees and rows of trees, parking rows with bay sizes, and ground finishes."],
      ["Your drawings", "Copy an imported DXF, KML, GeoJSON or shapefile into editable layers."],
      ["Sheets", "Vector PDF and SVG of the drawing with selectable text; a presentation image with textures and shadows at up to 600 dpi."],
    ],
    steps: ["Generate the site preview.", "Open the Plan tab and draw on the layers.", "Switch to Presentation for a rendered look.", "Choose paper, scale and format and download."],
    limits: "The editor has no dimension lines or offset command yet, and the plan itself exports as PDF, SVG, PNG and JPEG (the site context exports as DXF from the Export tab).",
    guide: "/help#plan",
  },
  {
    slug: "sun-path-analysis-tool",
    title: "Sun path analysis tool",
    description: "See the sun path over a site for any date, with sunrise, sunset and the sun's position in the site's own time zone, and download an insolation sheet.",
    intro: "TOPOLUMA draws the day's sun path over a 3D model of the site and its surroundings, in the site's own time zone, for any date.",
    points: [
      ["Any date and time", "Solstices and equinoxes are one click away; a slider moves from sunrise to sunset."],
      ["Real surroundings", "Terrain, OpenStreetMap buildings, generated trees and bridges cast shadows."],
      ["Accurate positions", "NOAA solar equations; times are worked out for the site's location."],
      ["Insolation sheet", "One panel per date with the model, the compass ring and the sun path, as PDF, PNG, JPEG or SVG on A4 to A1."],
    ],
    steps: ["Generate the preview.", "Open Sun and pick a date.", "Move through the day and orbit the model.", "Download the insolation sheet."],
    limits: "Building heights come from OpenStreetMap (or a default height when none is mapped), so shadows of individual buildings may differ from reality.",
    guide: "/help#sun",
  },
  {
    slug: "architectural-shadow-analysis",
    title: "Architectural shadow analysis",
    description: "Study the shadows on and around a site through the day and the year, in 3D and as plan diagrams with the shadow 3 hours either side.",
    intro: "Check what shades a site and when: the surrounding buildings, trees and the terrain itself, in 3D or as a plan diagram for a board.",
    points: [
      ["3D shadows", "Terrain, buildings, trees and bridges lit by the real sun at any date and time."],
      ["Plan diagram", "Shadows on level ground at a chosen time, with lighter shadows 3 hours either side."],
      ["Sun hours", "Hours of direct sun on the ground for a day or averaged over the year, with shadows from terrain, buildings and trees, and the share of open ground over your threshold."],
      ["Your proposal", "Buildings drawn in the site plan editor cast shadows in the presentation view from a chosen sun."],
      ["Sheets", "Insolation sheets and analysis diagrams ready to print."],
    ],
    steps: ["Generate the preview.", "Use Sun for 3D shadows, or Analysis for the shadow diagram.", "Choose the dates that matter (often the winter solstice).", "Download the sheet."],
    limits: "The shadow diagram assumes level ground for shadow lengths; the sun hours diagram and the 3D view include terrain. Sun hours are clear-sky figures (no cloud). Building heights are as mapped in OpenStreetMap.",
    guide: "/help#sun",
  },
  {
    slug: "dxf-site-plan-export",
    title: "DXF site plan export",
    description: "Download the surroundings of any site as a DXF in metres with named layers: contours at their elevations, buildings, roads, water and trees, in local or UTM coordinates.",
    intro: "Get a clean DXF of a site to start drawing in AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks or Rhino, in metres and on layers you can switch off.",
    points: [
      ["Named layers", "CONTOUR_MINOR, CONTOUR_INDEX, BUILDINGS, ROADS_MAJOR and more, with closed polylines for buildings and water."],
      ["Real elevations", "Contours sit at their height, so Civil 3D and Revit can build a surface from them."],
      ["Coordinates", "Local metres from the south-west corner or the centre, or UTM, stated in the README in the download."],
      ["Also 3D", "DXF 3D faces of terrain and buildings, and IFC 4 for BIM."],
    ],
    steps: ["Draw the area and generate.", "In Export, choose DXF 2D (and 3D if needed) and the coordinates.", "Download; several formats come as one ZIP with a README.", "In CAD, insert in metres, origin to origin."],
    limits: "DXF R12 is used for compatibility; there are no hatches or dimension entities, and text uses the standard font of your CAD program.",
    guide: "/help#cad",
    related: ["cad-terrain-export", "contour-line-generator", "cad-site-plan-generator", "3d-terrain-model-export"],
  },
  {
    slug: "cad-terrain-export",
    title: "CAD terrain export",
    description: "Get the terrain of a site into AutoCAD, Civil 3D, Revit, ArchiCAD, Rhino or SketchUp: contours at their elevations, a 3D terrain mesh or an IFC site, in local metres or UTM.",
    intro: "Each CAD and BIM program prefers terrain in a different form. TOPOLUMA exports the same site as contour lines at their heights, as a triangulated surface or as an IFC site, so you can use whichever your software builds on best.",
    points: [
      ["AutoCAD and Civil 3D", "DXF 2D with contours as polylines at their elevation to build a surface, or DXF 3D faces for the terrain mesh."],
      ["Revit and ArchiCAD", "IFC 4 with the terrain, buildings and a map conversion to UTM, or DXF contours to build a toposurface or mesh."],
      ["Rhino, SketchUp and Blender", "OBJ in metres with terrain, buildings and trees as separate objects, Z-up or Y-up."],
      ["Coordinates that line up", "Local metres from the south-west corner or the centre, or UTM (WGS 84), written down in the README in every download."],
    ],
    steps: ["Draw the area and generate the preview.", "In Export, pick the format for your program and the coordinates.", "Download; several formats come as one ZIP with a README.", "In your program, insert in metres: origin to origin for local coordinates, or at the UTM position."],
    limits: "DXF is written as R12 for compatibility, without hatches or dimension objects. Terrain detail follows the elevation source (about 30 m in most places). Read the workflow for your program in the guide before relying on the terrain for design levels.",
    guide: "/guides/terrain-ifc-revit-archicad",
    related: ["dxf-site-plan-export", "3d-terrain-model-export", "contour-line-generator", "3d-terrain-generator"],
  },
  {
    slug: "3d-terrain-model-export",
    title: "3D terrain model export",
    description: "Export a 3D model of a site's terrain and buildings as OBJ, watertight STL for 3D printing, DXF 3D or georeferenced IFC 4.",
    intro: "TOPOLUMA builds a 3D model of the ground and the buildings on it, ready for Rhino, SketchUp, Blender, a BIM model or a 3D printer.",
    points: [
      ["OBJ", "Terrain, buildings and trees as named objects, Z-up or Y-up, in metres."],
      ["STL for printing", "A watertight solid with a base, scaled to the print width you choose, with vertical exaggeration."],
      ["IFC 4", "IfcSite with triangulated terrain and extruded buildings, with a map conversion to UTM."],
      ["DXF 3D", "3D faces for CAD programs."],
    ],
    steps: ["Draw the area and generate.", "In Export, choose OBJ, STL, IFC or DXF 3D.", "For STL, set the print width.", "Download and open in your 3D software or slicer."],
    limits: "The terrain follows global elevation data (about 30 m in most places), so small features of the ground are smoothed; buildings are extruded footprints with mapped or default heights.",
    guide: "/help#export",
    related: ["3d-terrain-generator", "cad-terrain-export", "terrain-analysis-software", "dxf-site-plan-export"],
  },
];

export const SOLUTIONS: Solution[] = BASE.map((s) => ({ ...s, ...DETAILS[s.slug] }));

export const solutionBySlug = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);
