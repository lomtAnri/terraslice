import { expect, test } from "@playwright/test";
import proj4 from "proj4";
import { generateSite, setupPage } from "./helpers";

const UTM38 = "+proj=utm +zone=38 +datum=WGS84 +units=m +no_defs";

/** An R12 DXF as Georgian cadastral exports look: parcel on NAKVETI, a building drawn twice, AcadNusx text. */
function cadastralDxf(center: [number, number], half: number): Buffer {
  const [E, N] = proj4("WGS84", UTM38, center);
  const poly = (layer: string, h: number) => ["0", "POLYLINE", "8", layer, "66", "1", "70", "1",
    ...([[E - h, N - h], [E + h, N - h], [E + h, N + h], [E - h, N + h]] as [number, number][]).flatMap(([x, y]) => ["0", "VERTEX", "8", layer, "10", x.toFixed(4), "20", y.toFixed(4)]), "0", "SEQEND"];
  return Buffer.from([
    "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "STYLE", "70", "1",
    "0", "STYLE", "2", "NUSX", "70", "0", "40", "0.0", "41", "1.0", "50", "0.0", "71", "0", "42", "2.5", "3", "AcadNusx.ttf", "4", "",
    "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ...poly("NAKVETI", half), ...poly("SHENOBA", half / 4), ...poly("SHENOBA", half / 4),
    "0", "TEXT", "8", "TEXT", "10", E.toFixed(3), "20", N.toFixed(3), "40", "1.5", "1", "nakveTi", "7", "NUSX",
    "0", "ENDSEC", "0", "EOF", "",
  ].join("\n"));
}

test("a cadastral DXF in UTM coordinates lands where it is, becomes the parcel, and can move the site area", async ({ page }) => {
  const con = await setupPage(page);
  await page.goto("/studio");
  await generateSite(page);
  await page.getByRole("tab", { name: "Plan" }).click();
  const panel = page.getByRole("tabpanel", { name: "Plan" });
  await expect(page.getByTestId("plan-editor")).toBeVisible();

  // a parcel 40 × 40 m around Freedom Square, named as the cadastre names its files
  await page.getByTestId("plan-import-input").setInputFiles({ name: "01_10_10_025_094_UTM38.dxf", mimeType: "application/dxf", buffer: cadastralDxf([44.8015, 41.6938], 20) });
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("plan-import-geo")).toBeVisible();
  await expect(dialog.getByLabel("Where to place the drawing")).toHaveValue("geo");
  await expect(dialog.getByTestId("plan-import-crs")).toContainText("UTM zone 38N");
  await expect(dialog.getByTestId("plan-import-crs")).toContainText("the file name says");
  await expect(dialog.getByTestId("plan-import-where")).toContainText("Lands inside the site area");
  const useParcel = dialog.getByLabel(/Use the shape on layer NAKVETI/);
  await expect(useParcel).toBeChecked();
  await dialog.getByTestId("plan-import-go").click();
  await expect(page.getByText(/drawn twice in the file and kept once/)).toBeVisible();
  await expect(panel.getByTestId("plan-layers").locator("li").filter({ hasText: "01_10_10_025_094_UTM38 · NAKVETI" })).toHaveCount(1);
  // the Georgian text came in readable
  await expect(panel.getByTestId("plan-layers").locator("li").filter({ hasText: "· TEXT" })).toHaveCount(1);
  await page.getByRole("tab", { name: "Parcel" }).click();
  await expect(page.getByTestId("parcel-size")).toContainText(/1,(59|60)\d/);

  // a drawing 6 km away: the dialog says so and offers to move the area there
  await page.getByRole("tab", { name: "Plan" }).click();
  await page.getByTestId("plan-import-input").setInputFiles({ name: "far_UTM38.dxf", mimeType: "application/dxf", buffer: cadastralDxf([44.75, 41.72], 30) });
  await expect(dialog.getByTestId("plan-import-where")).toContainText(/Lands [\d.]+ km from the site area/);
  await expect(dialog.getByLabel("Move the site area to the drawing")).toBeChecked();
  // the project has a parcel now, so the drawing's parcel is offered but not taken by default
  await expect(dialog.getByLabel(/Use the shape on layer NAKVETI/)).not.toBeChecked();
  // the zone can be changed by hand: zone 37 puts it hundreds of km off
  await dialog.getByLabel("Zone").fill("37");
  await dialog.getByLabel("Zone").press("Enter");
  await expect(dialog.getByTestId("plan-import-where")).toContainText("check the coordinate system");
  await dialog.getByLabel("Zone").fill("38");
  await dialog.getByLabel("Zone").press("Enter");
  await dialog.getByLabel("Move the site area to the drawing").check();
  await dialog.getByTestId("plan-import-go").click();
  await expect(page.getByText("Site area moved to the drawing")).toBeVisible();
  con.assertClean();
});
