import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import proj4 from "proj4";
import { clearOsmCache, generateSite, setupPage, signUp } from "./helpers";

/** A one-polygon shapefile as the loose files a GIS program writes (.shp, .dbf, .prj), in UTM zone 38N. */
function shapefileParts(base: string, ring: [number, number][]) {
  const n = ring.length, len = 44 + 4 + n * 16;
  const shp = Buffer.alloc(100 + 8 + len);
  shp.writeInt32BE(9994, 0); shp.writeInt32BE(shp.length / 2, 24); shp.writeInt32LE(1000, 28); shp.writeInt32LE(5, 32);
  shp.writeInt32BE(1, 100); shp.writeInt32BE(len / 2, 104);
  shp.writeInt32LE(5, 108); shp.writeInt32LE(1, 144); shp.writeInt32LE(n, 148); shp.writeInt32LE(0, 152);
  ring.forEach(([x, y], i) => { shp.writeDoubleLE(x, 156 + i * 16); shp.writeDoubleLE(y, 164 + i * 16); });
  const dbf = Buffer.alloc(32 + 32 + 1 + 1 + 12 + 1, 0x20);
  dbf.fill(0, 0, 65); dbf[0] = 3; dbf.writeUInt32LE(1, 4); dbf.writeUInt16LE(65, 8); dbf.writeUInt16LE(13, 10);
  dbf.write("PLOT", 32, "latin1"); dbf[43] = "C".charCodeAt(0); dbf[48] = 12; dbf[64] = 0x0d;
  dbf.write("058", 66, "latin1"); dbf[dbf.length - 1] = 0x1a;
  const prj = 'PROJCS["WGS_1984_UTM_Zone_38N",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",45.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
  return [
    { name: `${base}.shp`, mimeType: "application/octet-stream", buffer: shp },
    { name: `${base}.dbf`, mimeType: "application/octet-stream", buffer: dbf },
    { name: `${base}.prj`, mimeType: "text/plain", buffer: Buffer.from(prj) },
  ];
}

test.describe("studio", () => {
  test("generates a preview, cuts a section and exports files without an account", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await expect(page.getByText("Where is your site?")).toBeVisible();
    await generateSite(page);

    // layer counts from the mock OpenStreetMap data
    await page.getByRole("tab", { name: "Layers" }).click();
    await expect(page.getByText(/Buildings\s*3/)).toBeVisible();
    await expect(page.getByText("2 bridges, drawn as decks in 3D")).toBeVisible();
    await expect(page.getByText("Suggested for this site")).toBeVisible();
    // trees generated from ESA WorldCover tree cover and the OSM park and forest
    const generated = Number((await page.getByText(/^Generated trees/).first().textContent())!.replace(/\D/g, ""));
    expect(generated).toBeGreaterThan(300);

    // change the interval: rebuilds locally
    const before = await page.getByText(/contours · \d+ buildings/).textContent();
    await page.getByLabel("Contour interval").selectOption("10");
    await expect(page.getByText(/contours · \d+ buildings/)).not.toHaveText(before!);

    // draw a section across the map
    await page.getByRole("tab", { name: "Sections" }).click();
    await page.getByRole("button", { name: "Draw a section" }).click();
    const map = page.locator(".maplibregl-canvas");
    const box = (await map.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.45);
    await expect(page.getByText(/^Section A–A′/)).toBeVisible();
    await expect(page.getByRole("img", { name: /Elevation profile of section A/ })).toBeVisible();
    // hover readout
    const chart = page.getByRole("img", { name: /Elevation profile of section A/ });
    const cb = (await chart.boundingBox())!;
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await expect(page.getByText(/m elevation/)).toBeVisible();

    // section CSV
    const csvDl = page.waitForEvent("download");
    await page.locator("li").filter({ hasText: /m · \d+–\d+ m/ }).getByRole("button", { name: "CSV" }).click();
    const csv = await csvDl;
    expect(csv.suggestedFilename()).toMatch(/freedom-square_section-a\.csv$/);
    const text = readFileSync((await csv.path())!, "utf8");
    expect(text.split("\n")[0]).toBe("distance_m,elevation_m,x,y,longitude,latitude");

    // export several formats as a ZIP
    await page.getByRole("tab", { name: "Export" }).click();
    for (const f of ["SVG", "STL", "OBJ", "IFC 4", "GeoJSON"]) await page.locator("label").filter({ hasText: new RegExp(`^${f}`) }).getByRole("checkbox").check();
    await expect(page.getByText(/Plan at 1:\d+ on A3/)).toBeVisible();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: /Download 7 formats/ }).click();
    const zip = await dl;
    expect(zip.suggestedFilename()).toBe("freedom-square_terraslice.zip");
    const files = unzipSync(readFileSync((await zip.path())!));
    expect(Object.keys(files).sort()).toEqual([
      "README.txt", "freedom-square_plan.dxf", "freedom-square_layers.geojson", "freedom-square_model.obj",
      "freedom-square_model.stl", "freedom-square_plan.pdf", "freedom-square_plan.svg", "freedom-square_site.ifc",
    ].sort());
    expect(strFromU8(files["freedom-square_plan.dxf"])).toContain("CONTOUR_INDEX");
    // bridge decks in the 3D models
    expect(strFromU8(files["freedom-square_model.obj"])).toContain("o bridges");
    expect(strFromU8(files["freedom-square_site.ifc"])).toContain("'Bridge'");

    // the 3D view draws the decks without errors
    await page.getByRole("button", { name: /^3D view/ }).click();
    await expect(page.getByRole("button", { name: "3D view on" })).toBeVisible();
    await page.waitForTimeout(1500);

    // saving without an account asks to sign in
    await page.getByRole("button", { name: /Save project/ }).click();
    const signIn = page.getByRole("dialog", { name: "Sign in to save projects" });
    await expect(signIn).toBeVisible();
    await expect(signIn.getByRole("button", { name: "Create free account" })).toBeVisible();
    await signIn.getByRole("button", { name: "Close", exact: true }).click();
    await expect(signIn).toBeHidden();
    con.assertClean();
  });

  test("studies the sun in 3D and downloads an insolation sheet", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Sun" }).click();
    // times in the site's own time zone, the model lit by the sun
    await expect(page.getByText("Asia/Tbilisi")).toBeVisible();
    const slider = page.getByRole("slider", { name: "Time of day" });
    await expect(slider).toBeVisible({ timeout: 60_000 });
    await expect(page.getByLabel("3D sun study")).toBeVisible();
    // the June solstice: sunrise and sunset in Tbilisi, then the sun in the west in the afternoon
    await page.getByRole("button", { name: /^Jun \d+/ }).click();
    await expect(page.getByText("05:26").first()).toBeVisible();
    await expect(page.getByText("20:39").first()).toBeVisible();
    await slider.fill("1020");
    await expect(page.getByText(/17:00 · sun \d+\.\d° high, from the W/)).toBeVisible();
    // arrow keys step the sun five minutes
    await page.getByLabel(/^Site model lit by the sun/).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(/^17:05$/).first()).toBeVisible();
    // drag the sun along its path to the sunset end
    const at = async (text: string) => {
      const box = (await page.getByLabel("3D sun study").boundingBox())!;
      const t = await page.locator("[style*='translate(']").filter({ hasText: new RegExp(`^${text}$`) }).first().evaluate((n) => (n as HTMLElement).style.transform);
      const [, x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(t)!;
      return [box.x + Number(x), box.y + Number(y)] as const;
    };
    const [sx, sy] = await at("17:05");
    const [ex, ey] = await at("20:39");
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 5 });
    await page.mouse.move(ex, ey - 2, { steps: 5 });
    await page.mouse.up();
    await expect(page.getByText(/^20:[23]\d · /)).toBeVisible();
    await page.getByRole("button", { name: "Solar noon" }).click();
    await expect(page.getByText(/13:0\d · sun 7\d\.\d° high, from the S/)).toBeVisible();
    // what the study shows
    const panel = page.getByRole("tabpanel", { name: "Sun" });
    await panel.locator("label").filter({ hasText: /^Trees$/ }).click();
    await panel.locator("label").filter({ hasText: /^Contour lines$/ }).click();
    await expect(panel.getByRole("switch", { name: "Trees" })).not.toBeChecked();
    await expect(panel.getByRole("switch", { name: "Contour lines" })).not.toBeChecked();
    await expect(panel.getByRole("switch", { name: "Buildings" })).toBeChecked();

    // the sheet: four panels by default (solstices and equinoxes)
    await expect(page.getByLabel("Sheet date 4")).toBeVisible();
    let dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download insolation sheet" }).click();
    const pdf = await dl;
    expect(pdf.suggestedFilename()).toBe("freedom-square_insolation.pdf");
    const bytes = readFileSync((await pdf.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(100_000);
    // shadows at a clock time, seen from the south-east, as PNG and SVG
    await page.getByLabel("Sun and shadows at").selectOption("time");
    await page.getByLabel("Clock time for the sun and shadows").fill("10:30");
    await page.getByRole("radio", { name: "SE" }).click();
    for (const f of ["PNG", "SVG"]) await page.locator("label").filter({ hasText: new RegExp(`^${f}`) }).getByRole("checkbox").check();
    // at least one format stays chosen
    await page.locator("label").filter({ hasText: /^PDF/ }).getByRole("checkbox").uncheck();
    dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download insolation sheet" }).click();
    const zip = await dl;
    expect(zip.suggestedFilename()).toBe("freedom-square_insolation.zip");
    const files = unzipSync(readFileSync((await zip.path())!));
    expect(Object.keys(files).sort()).toEqual(["freedom-square_insolation.png", "freedom-square_insolation.svg"]);
    const svg = strFromU8(files["freedom-square_insolation.svg"]);
    expect(svg).toContain(">Insolation<");
    expect(svg).toContain("sun and shadows at 10:30");
    expect(svg.match(/<image /g)).toHaveLength(4);
    for (const label of ["June 21", "September 23", "March 20", "December 22", "05:26", "20:39"]) expect(svg).toContain(`>${label}<`);
    // back on the map
    await page.getByRole("tab", { name: "Layers" }).click();
    await expect(page.getByLabel("3D sun study")).toBeHidden();
    con.assertClean();
  });

  test("draws site analysis diagrams in a circle and downloads them", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Analysis" }).click();
    const panel = page.getByRole("tabpanel", { name: "Analysis" });
    const card = page.getByTestId("analysis-card");
    const drawn = async (kind: string) => {
      await expect(card).toHaveAttribute("alt", `${kind} diagram preview`, { timeout: 30_000 });
      await expect(page.getByText("Drawing the diagram…")).toBeHidden({ timeout: 60_000 });
    };
    // figure-ground first, with a radius chosen from the area
    await drawn("figure");
    await expect(panel.getByLabel("Radius in metres")).toHaveValue(/^\d+$/);
    for (const name of ["Figure-ground", "Streets and green", "Land use", "Building heights", "Building use", "Building age", "Walking distance", "Road noise", "Shadows", "Sun hours", "Wind", "Elevation", "Slope", "Aspect", "3D sketch"]) await expect(panel.getByRole("radio", { name })).toBeVisible();
    // site figures inside the frame
    await expect(panel.getByTestId("site-figures")).toContainText(/Site coverage\s*[\d.]+ %/);
    await expect(panel.getByTestId("site-figures")).toContainText(/Floor area ratio\s*[\d.]+/);
    // a smaller circle
    await panel.getByLabel("Radius in metres").fill("180");
    await expect(page.getByText(/radius 180 m/)).toBeVisible();
    await panel.getByRole("radio", { name: "Building heights" }).click();
    await drawn("heights");
    await panel.getByRole("radio", { name: "Walking distance" }).click();
    await panel.getByLabel("Walking time bands").selectOption("3,6,9");
    await drawn("walk");
    await panel.getByRole("radio", { name: "Road noise" }).click();
    await drawn("noise");
    for (const [name, kind] of [["Land use", "landuse"], ["Building use", "use"], ["Building age", "age"], ["Elevation", "elevation"], ["Slope", "slope"], ["Aspect", "aspect"]]) {
      await panel.getByRole("radio", { name, exact: true }).click();
      await drawn(kind);
    }
    // shadows at the winter solstice, with the morning and afternoon
    await panel.getByRole("radio", { name: "Shadows" }).click();
    await panel.getByRole("button", { name: /^Dec \d+/ }).click();
    await expect(panel.getByText(/December 2\d · \d\d:\d\d \(solar noon\), \d\d:\d\d, \d\d:\d\d/)).toBeVisible();
    await drawn("shadow");
    // hours of direct sun on that day, then averaged over the year
    await panel.getByRole("radio", { name: "Sun hours" }).click();
    await drawn("sunhours");
    const cardText = () => card.evaluate(async (img) => (await fetch((img as HTMLImageElement).src)).text()).then((t) => t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
    const sunText = await cardText();
    expect(sunText).toMatch(/December 2\d, \d{4}\. Open ground gets/);
    expect(sunText).toContain("Under tree crowns");
    await panel.getByLabel("Sun hours period").selectOption("year");
    await panel.getByLabel("Hours of sun that count as enough").fill("4");
    await expect.poll(cardText, { timeout: 60_000 }).toMatch(/Average over the year \d{4}\. .* at least 4 h\./);
    // a wind rose from the (stand-in) weather records, for the whole year and for winter
    await panel.getByRole("radio", { name: "Wind" }).click();
    await expect(panel.getByTestId("wind-status")).toContainText(/Records for \d{4}–\d{4}/, { timeout: 30_000 });
    await drawn("wind");
    const windSvg = await card.evaluate(async (img) => (await fetch((img as HTMLImageElement).src)).text());
    expect(windSvg).toContain("Calm, under 0.5 m/s");
    expect(windSvg).toContain("over 11 m/s");
    await panel.getByLabel("Months for the wind rose").selectOption("djf");
    await expect.poll(async () => card.evaluate(async (img) => (await fetch((img as HTMLImageElement).src)).text())).toContain("December–February");
    await panel.getByRole("radio", { name: "3D sketch" }).click();
    await drawn("sketch");

    // this diagram as a PDF
    let dl = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download 3D sketch" }).click();
    const pdf = await dl;
    expect(pdf.suggestedFilename()).toBe("freedom-square_sketch.pdf");
    const bytes = readFileSync((await pdf.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    // a square frame: set by its side
    await panel.getByRole("radio", { name: "Square" }).click();
    await expect(page.getByText(/square 360 × 360 m/)).toBeVisible();
    await expect(panel.getByLabel("Side in metres")).toHaveValue("360");
    await drawn("sketch");
    await panel.getByRole("radio", { name: "Figure-ground" }).click();
    await drawn("figure");
    // all seven on one A2 sheet, as SVG and JPEG
    await panel.getByLabel("What to download").selectOption("all");
    await panel.getByLabel("Paper size for the analysis sheet").selectOption("A2");
    for (const f of ["JPEG", "SVG"]) await panel.locator("label").filter({ hasText: new RegExp(`^${f}`) }).getByRole("checkbox").check();
    await panel.locator("label").filter({ hasText: /^PDF/ }).getByRole("checkbox").uncheck();
    dl = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download analysis sheet" }).click();
    const zip = await dl;
    expect(zip.suggestedFilename()).toBe("freedom-square_site-analysis.zip");
    const files = unzipSync(readFileSync((await zip.path())!));
    expect(Object.keys(files).sort()).toEqual(["freedom-square_site-analysis.jpg", "freedom-square_site-analysis.svg"]);
    expect([...files["freedom-square_site-analysis.jpg"].subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    const svg = strFromU8(files["freedom-square_site-analysis.svg"]);
    expect(svg).toContain('width="594mm" height="420mm"');
    for (const t of ["Site analysis", "Figure-ground", "Streets and green", "Building heights", "Walking distance", "Road noise", "Shadows", "3D sketch", "square 360 × 360 m"]) expect(svg).toContain(t);
    expect(svg).toContain("<clipPath id=\"c1\"><rect");
    expect(svg.match(/<image /g)).toHaveLength(1);
    // the circle on the map
    await page.getByRole("button", { name: "Show on map" }).click();
    await expect(card).toBeHidden();
    await page.getByRole("button", { name: "Show the diagram" }).click();
    await expect(card).toBeVisible();
    con.assertClean();
  });

  test("imports a survey DXF and a GeoJSON file, and measures on the map", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Layers" }).click();
    // a parcel drawn in UTM 38N metres around the site, with a block, a text and an entity type that is not supported
    const toUtm = proj4("+proj=longlat +datum=WGS84 +no_defs", "+proj=utm +zone=38 +datum=WGS84 +units=m +no_defs");
    const [x, y] = toUtm.forward([44.8015, 41.6938]).map((v: number) => Math.round(v));
    const pairs = (...p: (string | number)[]) => p.join("\n");
    const dxf = [
      pairs(0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 6, 0, "ENDSEC"),
      pairs(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "PARCEL", 62, 1, 70, 0, 0, "LAYER", 2, "NOTES", 62, 7, 70, 0, 0, "ENDTAB", 0, "ENDSEC"),
      pairs(0, "SECTION", 2, "ENTITIES",
        0, "LWPOLYLINE", 8, "PARCEL", 90, 4, 70, 1, 10, x - 40, 20, y - 30, 10, x + 40, 20, y - 30, 10, x + 40, 20, y + 30, 10, x - 40, 20, y + 30,
        0, "TEXT", 8, "NOTES", 10, x - 35, 20, y, 40, 4, 1, "Plot 058",
        0, "CIRCLE", 8, "TREES", 10, x, 20, y + 10, 40, 3,
        0, "MLINE", 8, "WALLS", 10, x, 20, y, 0, "ENDSEC"),
      pairs(0, "EOF"),
    ].join("\n");
    await page.getByTestId("import-input").setInputFiles({ name: "survey.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxf) });
    const card = page.getByTestId("import-file").filter({ hasText: "survey.dxf" });
    await expect(card).toBeVisible();
    await expect(card.getByText("DXF · 3 features · 3 layers")).toBeVisible();
    await expect(card.getByText(/Guessed: the numbers look like UTM metres; zone 38N/)).toBeVisible();
    await expect(card.getByText(/Not imported: MLINE \(1\)/)).toBeVisible();
    await expect(card.getByLabel("UTM zone")).toHaveValue("38");
    // switching layers off, and a coordinate system that cannot place the file
    await card.getByLabel("Show layer NOTES").uncheck();
    await expect(card.getByLabel("Show layer NOTES")).not.toBeChecked();
    await card.getByLabel("Coordinate system of survey.dxf").selectOption("wgs84");
    await expect(card.getByText(/outside the globe/)).toBeVisible();
    await card.getByLabel("Coordinate system of survey.dxf").selectOption("utm");
    await expect(card.getByText(/outside the globe/)).toBeHidden();
    await expect(card.getByText(/WGS 84 \/ UTM zone 38N \(EPSG:32638\)/)).toBeVisible();
    // a GeoJSON file in longitude and latitude
    const gj = { type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "Entrance" }, geometry: { type: "Point", coordinates: [44.802, 41.694] } }] };
    await page.getByTestId("import-input").setInputFiles({ name: "points.geojson", mimeType: "application/geo+json", buffer: Buffer.from(JSON.stringify(gj)) });
    await expect(page.getByTestId("import-file").filter({ hasText: "points.geojson" }).getByText(/Guessed: the numbers are longitudes and latitudes/)).toBeVisible();
    await page.getByRole("button", { name: "Remove points.geojson" }).click();
    await expect(page.getByTestId("import-file")).toHaveCount(1);
    // a shapefile chosen as its loose parts: one parcel with attributes and a UTM .prj
    await page.getByTestId("import-input").setInputFiles(shapefileParts("plots", [[x - 20, y - 15], [x - 20, y + 15], [x + 20, y + 15], [x + 20, y - 15], [x - 20, y - 15]]));
    const shp = page.getByTestId("import-file").filter({ hasText: "plots.zip" });
    await expect(shp.getByText("Shapefile · 1 features · 1 layer")).toBeVisible();
    await expect(shp.getByText(/Stated in the file: WGS 84 \/ UTM zone 38N/)).toBeVisible();
    await page.getByRole("button", { name: "Remove plots.zip" }).click();
    await expect(page.getByTestId("import-file")).toHaveCount(1);
    // files that cannot be read say why
    await page.getByTestId("import-input").setInputFiles({ name: "site.dwg", mimeType: "application/octet-stream", buffer: Buffer.from("AC1032....") });
    await expect(page.getByText("Save the drawing as DXF and import that.")).toBeVisible();

    // measure: three points, then close the shape on the first one
    await page.getByRole("button", { name: "Measure" }).click();
    const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.mouse.click(cx - 100, cy - 60);
    await page.mouse.click(cx + 100, cy - 60);
    await expect(page.getByTestId("measure-readout")).toContainText(/Length \d/);
    await page.mouse.click(cx + 100, cy + 60);
    await page.mouse.click(cx - 100, cy - 60);
    await expect(page.getByTestId("measure-readout")).toContainText(/Area [\d,.]+ m² .*perimeter [\d,.]+ m/);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("measure-readout")).toBeHidden();

    // the parcel on the analysis diagrams, and switched off again
    await page.getByRole("tab", { name: "Analysis" }).click();
    const analysis = page.getByRole("tabpanel", { name: "Analysis" });
    const fileSwitch = analysis.getByRole("switch", { name: "survey.dxf" });
    await expect(fileSwitch).toBeChecked();
    const cardSvg = async () => {
      await expect(page.getByText("Drawing the diagram…")).toBeHidden({ timeout: 60_000 });
      return page.getByTestId("analysis-card").evaluate(async (img) => (await fetch((img as HTMLImageElement).src)).text());
    };
    let svg = await cardSvg();
    expect(svg).toContain('stroke="#ff0000"');
    expect(svg).toContain(">survey<");
    await analysis.locator("label").filter({ hasText: /^survey\.dxf$/ }).click();
    await expect(fileSwitch).not.toBeChecked();
    await expect.poll(async () => (await cardSvg()).includes(">survey<"), { timeout: 30_000 }).toBe(false);
    svg = await cardSvg();
    expect(svg).not.toContain('stroke="#ff0000"');
    con.assertClean();
  });

  test("draws a parcel, finds its sides and works out what can be built", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Parcel" }).click();
    const panel = page.getByRole("tabpanel", { name: "Parcel" });
    await expect(panel.getByRole("button", { name: "Pick from a file" })).toBeDisabled();
    await panel.getByRole("button", { name: "Draw on the map" }).click();
    await expect(page.getByTestId("parcel-readout")).toContainText("Click the corners");
    const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    for (const [dx, dy] of [[-80, -50], [80, -50], [80, 50], [-80, 50]]) await page.mouse.click(cx + dx, cy + dy);
    await expect(page.getByTestId("parcel-readout")).toContainText(/Area [\d,.]+ m²/);
    await page.mouse.click(cx - 80, cy - 50);
    await expect(page.getByText("Parcel drawn")).toBeVisible();
    await expect(panel.getByText("Drawn on the map")).toBeVisible();
    const size = panel.getByTestId("parcel-size");
    await expect(size).toContainText(/Area\s*[\d,.]+ m²/);
    await expect(size).toContainText(/Corners\s*4/);
    await expect(size).toContainText(/Average slope\s*[\d.]+ %/);
    await expect(panel.getByTestId("parcel-earthworks")).toContainText(/Whole parcel: cut = fill\s*[\d,]+ m³/);
    await expect(panel.getByTestId("parcel-sides").locator("tbody tr")).toHaveCount(4);
    // the rules, named the Georgian way, then the German way
    await panel.getByLabel("Rule names").selectOption("georgia");
    await panel.getByLabel("K-1 (coverage)").fill("0.4");
    await panel.getByLabel("K-2 (floor area)").fill("1.2");
    await panel.getByLabel("K-3 (greening)").fill("0.3");
    await panel.getByLabel("Height limit").fill("10");
    const limits = panel.getByTestId("parcel-limits");
    await expect(limits).toContainText(/Largest footprint\s*set by (K-1 \(coverage\)|the setbacks)\s*[\d,.]+ m²/);
    await expect(limits).toContainText(/Largest floor area\s*set by K-2 \(floor area\)\s*[\d,.]+ m²/);
    await expect(limits).toContainText(/Floors the height rules allow.*3/);
    await panel.getByLabel("Rule names").selectOption("germany");
    await expect(panel.getByLabel("GRZ (Grundflächenzahl)")).toHaveValue("0.4");
    await panel.getByLabel("Rule names").selectOption("us");
    await expect(panel.getByLabel("Lot coverage")).toHaveValue("40");
    // bigger setbacks shrink the buildable area
    const buildable = async () => Number(((await limits.textContent()) ?? "").match(/Buildable area \(after setbacks\)([\d,.]+) m²/)?.[1].replace(/,/g, ""));
    const before = await buildable();
    await panel.getByLabel("side setback").fill("8");
    await expect.poll(buildable).toBeLessThan(before);
    // a side marked as the front by hand
    await panel.getByLabel("Side 1").selectOption("front");
    await expect(panel.getByText("Front, side and rear set by hand.")).toBeVisible();
    await panel.getByRole("button", { name: "Find from the streets again" }).click();
    // corners: one added from the middle of the top side and dragged out, removed, then brought back with Undo
    const areaOf = async () => Number(((await size.textContent()) ?? "").match(/Area([\d,.]+) m²/)?.[1].replace(/,/g, ""));
    const rectArea = await areaOf();
    await panel.getByRole("button", { name: "Edit corners" }).click();
    await expect(page.getByTestId("parcel-edit-readout")).toBeVisible();
    await page.waitForTimeout(400);
    await page.mouse.move(cx, cy - 50);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 70, { steps: 4 });
    await page.mouse.move(cx, cy - 90, { steps: 4 });
    await page.mouse.up();
    await expect(size).toContainText(/Corners\s*5/);
    await expect(panel.getByText("Drawn on the map (edited)")).toBeVisible();
    expect(await areaOf()).toBeGreaterThan(rectArea);
    await page.waitForTimeout(300);
    await page.mouse.dblclick(cx, cy - 90);
    await expect(size).toContainText(/Corners\s*4/);
    await panel.getByRole("button", { name: "Undo" }).click();
    await expect(size).toContainText(/Corners\s*5/);
    await panel.getByRole("button", { name: "Undo" }).click();
    await expect(size).toContainText(/Corners\s*4/);
    await expect.poll(areaOf).toBeCloseTo(rectArea, 0);
    await panel.getByRole("button", { name: "Done editing" }).click();
    await expect(page.getByTestId("parcel-edit-readout")).toBeHidden();
    // imperial
    await panel.getByRole("radio", { name: "Imperial" }).click();
    await expect(size).toContainText(/Area\s*[\d,]+ ft²/);
    // the parcel on the analysis diagrams
    await page.getByRole("tab", { name: "Analysis" }).click();
    await expect(page.getByText("Drawing the diagram…")).toBeHidden({ timeout: 60_000 });
    const svg = await page.getByTestId("analysis-card").evaluate(async (img) => (await fetch((img as HTMLImageElement).src)).text());
    expect(svg).toContain(">Parcel<");
    expect(svg).toContain(">Buildable area (setbacks)<");
    // pick a parcel from an imported KML instead
    await page.getByRole("tab", { name: "Layers" }).click();
    const kml = `<kml><Placemark><name>Plot 12</name><Polygon><outerBoundaryIs><LinearRing><coordinates>44.8008,41.6934 44.8022,41.6934 44.8022,41.6942 44.8008,41.6942 44.8008,41.6934</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`;
    await page.getByTestId("import-input").setInputFiles({ name: "plots.kml", mimeType: "application/vnd.google-earth.kml+xml", buffer: Buffer.from(kml) });
    await expect(page.getByTestId("import-file")).toHaveCount(1);
    await page.getByRole("tab", { name: "Parcel" }).click();
    await panel.getByRole("button", { name: "Pick from a file" }).click();
    await page.waitForTimeout(1200);
    await page.mouse.click(cx, cy);
    await expect(page.getByText("Parcel picked")).toBeVisible();
    await expect(panel.getByText("plots.kml · plots")).toBeVisible();
    // 0.0014° × 0.0008° at 41.69° N: about 116 m × 89 m
    await expect(size).toContainText(/Area\s*[\d,]+ ft²/);
    await panel.getByRole("radio", { name: "Metric" }).click();
    const area = Number(((await size.textContent()) ?? "").match(/Area([\d,.]+) m²/)?.[1].replace(/,/g, ""));
    expect(area).toBeGreaterThan(10_000);
    expect(area).toBeLessThan(10_800);
    con.assertClean();
  });

  test("generates trees without land cover when it is unavailable", async ({ page, request }) => {
    const con = await setupPage(page);
    await clearOsmCache();
    await request.get("http://localhost:4010/__mode?worldcover=fail");
    try {
      await page.goto("/studio");
      // a slightly different area than the other tests, so the server's land cover cache is not used
      await page.getByLabel("Search for a place").fill("Freedom Square");
      await page.getByRole("option", { name: /Freedom Square/ }).click();
      await page.getByLabel("Width (m)").fill("760");
      await page.getByLabel("Width (m)").blur();
      await page.getByRole("button", { name: "Generate preview" }).click();
      await expect(page.getByText(/contours · \d+ buildings/)).toBeVisible({ timeout: 45_000 });
      await expect(page.getByText("Land cover data was unavailable", { exact: false }).first()).toBeVisible();
      await page.getByRole("tab", { name: "Layers" }).click();
      // only the OpenStreetMap forest and park are filled
      const generated = Number((await page.getByText(/^Generated trees/).first().textContent())!.replace(/\D/g, ""));
      expect(generated).toBeGreaterThan(20);
    } finally {
      await request.get("http://localhost:4010/__mode?worldcover=ok");
    }
    // the land cover API reports the failure as 503
    expect(con.errors.filter((e) => !e.includes("/api/landcover") && !e.includes("503"))).toEqual([]);
  });

  test("keeps unsaved work when the visitor signs up to save it", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Draft carried over");
    await page.getByRole("tab", { name: "Layers" }).click();
    await page.getByLabel("Contour interval").selectOption("5");
    await page.getByRole("button", { name: /Save project/ }).click();
    await page.getByRole("dialog", { name: "Sign in to save projects" }).getByRole("button", { name: "Create free account" }).click();
    await page.waitForURL(/\/signup\?next=/);
    await page.getByLabel("Name").fill("Draft Tester");
    await page.getByLabel("Email").fill(`draft-${Date.now()}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("correct horse 1");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/studio(\?|$)/);
    await expect(page.getByLabel("Project name")).toHaveValue("Draft carried over");
    await page.getByRole("tab", { name: "Layers" }).click();
    await expect(page.getByLabel("Contour interval")).toHaveValue("5");
    await page.getByRole("button", { name: /Save project/ }).click();
    await expect(page.getByText("Project saved")).toBeVisible();
    await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/);
    con.assertClean();
  });

  test("saves a project, reopens it and manages it from the dashboard", async ({ page }) => {
    const con = await setupPage(page);
    await signUp(page);
    await expect(page.getByText("No projects yet")).toBeVisible();
    await page.getByRole("link", { name: "Create your first project" }).click();
    await page.waitForURL("**/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Old town study");
    // an imported file is saved with the project
    await page.getByRole("tab", { name: "Layers" }).click();
    const gj = { type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "Plot" }, geometry: { type: "Polygon", coordinates: [[[44.801, 41.6935], [44.802, 41.6935], [44.802, 41.6941], [44.801, 41.6935]]] } }] };
    await page.getByTestId("import-input").setInputFiles({ name: "plot.geojson", mimeType: "application/geo+json", buffer: Buffer.from(JSON.stringify(gj)) });
    await expect(page.getByTestId("import-file").filter({ hasText: "plot.geojson" })).toBeVisible();
    await page.getByTestId("import-file").filter({ hasText: "plot.geojson" }).getByLabel("Opacity of plot.geojson").fill("0.5");
    await page.getByRole("button", { name: /Save project/ }).click();
    await expect(page.getByText("Project saved")).toBeVisible();
    await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/);
    const url = page.url();

    // changes mark the project dirty; Ctrl/Cmd+S saves
    await page.getByRole("tab", { name: "Layers" }).click();
    await page.getByLabel("Index contour every").selectOption("10");
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();

    // export is logged to history
    await page.getByRole("tab", { name: "Export" }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: /Download 2 formats/ }).click();
    await dl;

    await page.goto(url);
    await expect(page.getByLabel("Project name")).toHaveValue("Old town study");
    await page.getByRole("tab", { name: "Layers" }).click();
    await expect(page.getByLabel("Index contour every")).toHaveValue("10");
    const saved = page.getByTestId("import-file").filter({ hasText: "plot.geojson" });
    await expect(saved).toBeVisible();
    await expect(saved.getByText("GeoJSON · 1 features · 1 layer")).toBeVisible();
    await expect(saved.getByLabel("Opacity of plot.geojson")).toHaveValue("0.5");
    await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();

    await page.goto("/dashboard");
    const projects = page.getByRole("region", { name: /^Projects/ });
    await expect(projects.getByRole("link", { name: "Old town study" })).toBeVisible();
    await expect(page.getByText("Freedom Square, Tbilisi, Georgia")).toBeVisible();
    await expect(page.getByRole("cell", { name: /old-town-study_terraslice\.zip/ })).toBeVisible();

    // search, filter, sort
    await page.getByLabel("Search projects").fill("zzz");
    await expect(page.getByText("No projects match")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(projects.getByRole("link", { name: "Old town study" })).toBeVisible();
    await page.getByLabel("Filter projects").selectOption("exported");
    await expect(projects.getByRole("link", { name: "Old town study" })).toBeVisible();
    await page.getByLabel("Filter projects").selectOption("sections");
    await expect(page.getByText("No projects match")).toBeVisible();
    await page.getByLabel("Filter projects").selectOption("all");

    // duplicate, rename, delete
    await page.getByRole("button", { name: "Actions for Old town study" }).click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(projects.getByRole("link", { name: "Old town study (copy)" })).toBeVisible();
    await page.getByRole("button", { name: "Actions for Old town study (copy)" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename project" });
    await dialog.getByLabel("Name").fill("");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("Give the project a name")).toBeVisible();
    await dialog.getByLabel("Name").fill("Variant B");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(projects.getByRole("link", { name: "Variant B" })).toBeVisible();
    await page.getByLabel("Sort projects").selectOption("name");
    await expect(projects.locator("ul li a").first()).toHaveText("Old town study");
    await page.getByRole("button", { name: "Actions for Variant B" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("dialog", { name: "Delete this project?" }).getByRole("button", { name: "Delete project" }).click();
    await expect(projects.getByRole("link", { name: "Variant B" })).toHaveCount(0);
    con.assertClean();
  });

  test("falls back to vector tiles when Overpass is down and validates the area form", async ({ page, request }) => {
    const con = await setupPage(page);
    await clearOsmCache();
    await request.get("http://localhost:4010/__mode?overpass=fail");
    try {
      await page.goto("/studio");
      await page.getByLabel("Search for a place").fill("41.6938, 44.8015");
      await page.getByRole("option", { name: /Coordinates/ }).click();
      // invalid width is rejected inline
      await page.getByLabel("Width (m)").fill("20");
      await page.getByLabel("Width (m)").press("Enter");
      await expect(page.getByText("50–15000 m").first()).toBeVisible();
      await page.getByLabel("Width (m)").fill("600");
      await page.getByLabel("Width (m)").press("Enter");
      await expect(page.getByText(/600 m × 800 m/)).toBeVisible();
      await page.getByRole("button", { name: "Generate preview" }).click();
      // Overpass and the fallback tiles both fail here: terrain still works and the map layers can be retried
      await expect(page.getByText(/contours · 0 buildings/)).toBeVisible({ timeout: 45_000 });
      await expect(page.getByRole("button", { name: "Retry map layers" })).toBeVisible();
      await request.get("http://localhost:4010/__mode?overpass=ok");
      await page.getByRole("button", { name: "Retry map layers" }).click();
      await expect(page.getByText(/contours · 3 buildings/)).toBeVisible({ timeout: 45_000 });
      // moving the area marks the preview stale
      await page.getByRole("button", { name: "1 km" }).click();
      await expect(page.getByRole("button", { name: "Area changed — update preview" })).toBeVisible();
      await page.getByRole("tab", { name: "Export" }).click();
      await expect(page.getByRole("button", { name: "Area changed — generate again" })).toBeDisabled();
    } finally {
      await request.get("http://localhost:4010/__mode?overpass=ok");
    }
    con.assertClean();
  });
});
