import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { generateSite, setupPage } from "./helpers";

async function canvasCenter(page: Page) {
  const box = (await page.getByLabel("Site plan drawing").boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("site plan editor, professional drawing: dimensions, hatches, roads, angled and accessible parking, symbols, building labels, groups, cut", async ({ page }) => {
  const con = await setupPage(page);
  await page.goto("/studio");
  await generateSite(page);
  await page.getByRole("tab", { name: "Plan" }).click();
  const panel = page.getByRole("tabpanel", { name: "Plan" });
  const editor = page.getByTestId("plan-editor");
  await expect(editor).toBeVisible();
  for (let i = 0; i < 3; i++) await editor.getByRole("button", { name: "Zoom in" }).click();
  const c = await canvasCenter(page);
  const count = (name: string) => panel.getByTestId("plan-layers").locator("li").filter({ hasText: name }).locator("span.tabular-nums");

  // the new snaps are on and can be switched
  await expect(editor.getByRole("button", { name: "Intersections" })).toHaveAttribute("aria-pressed", "true");
  await expect(editor.getByRole("button", { name: "Perpendicular" })).toHaveAttribute("aria-pressed", "true");

  // a 20 × 12 m rectangle, then a dimension along its bottom side: two points (the second typed), then the stand-off typed
  await editor.getByRole("button", { name: "Rectangle" }).click();
  await page.mouse.click(c.x, c.y);
  await page.keyboard.type("20,12");
  await page.keyboard.press("Enter");
  await editor.getByRole("button", { name: "Dimension" }).click();
  await page.mouse.click(c.x, c.y);
  await page.mouse.move(c.x + 150, c.y);
  await page.keyboard.type("20");
  await page.keyboard.press("Enter");
  await page.mouse.move(c.x + 80, c.y + 60);
  await expect(page.getByTestId("plan-readout")).toContainText(/20\.0 m · stands off/);
  await page.keyboard.type("3");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("heading", { name: "Dimension" })).toBeVisible();
  await expect(panel.getByTestId("dim-value")).toHaveText("20.000 m");
  await expect(panel.getByLabel("Stand-off")).toHaveValue("-3");
  await expect(count("Text and dimensions")).toHaveText("1");
  // text written by hand replaces the measured value
  await panel.getByLabel("Dimension text").fill("20.00 (survey)");
  await panel.getByLabel("Dimension text").press("Tab");

  // hatch the rectangle, and set its size exactly
  await page.getByLabel("Site plan drawing").focus();
  await page.keyboard.press("v");
  await page.mouse.click(c.x, c.y - 13);
  await expect(panel.getByRole("heading", { name: "Rectangle" })).toBeVisible();
  await panel.getByLabel("Hatch pattern").selectOption("brick");
  await expect(panel.getByLabel("Hatch spacing")).toHaveValue("1");
  await panel.getByLabel("Width of the selection").fill("25");
  await panel.getByLabel("Width of the selection").press("Enter");
  await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*300 m²/);
  await expect(panel.getByLabel("Height of the selection")).toHaveValue("12.00");

  // a road 6 m wide along a centre line
  await page.getByLabel("Site plan drawing").focus();
  await page.keyboard.press("a");
  await expect(editor.getByLabel("Width", { exact: true })).toHaveValue("6");
  await page.mouse.click(c.x - 250, c.y + 160);
  await page.mouse.move(c.x + 50, c.y + 160);
  await page.keyboard.type("40");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("heading", { name: "Road" })).toBeVisible();
  await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*240 m²/);
  await expect(panel.getByTestId("plan-measures")).toContainText(/Length\s*40 m/);
  await expect(count("Roads and paths")).toHaveText("1");

  // a parking row at 45° with one accessible bay
  await page.getByLabel("Site plan drawing").focus();
  await page.keyboard.press("k");
  await editor.getByLabel("Bay angle").selectOption("45");
  await editor.getByLabel("Accessible", { exact: true }).fill("1");
  await editor.getByLabel("Accessible", { exact: true }).press("Enter");
  await page.mouse.click(c.x - 250, c.y - 160);
  await page.mouse.move(c.x, c.y - 160);
  await page.keyboard.type("25");
  await page.keyboard.press("Enter");
  // the row: one bay of 3.7 / sin 45° = 5.23 m, then (25 − 5.23) / 3.54 = 5 bays
  await expect(panel.getByTestId("parking-count")).toHaveText("6 bays");
  await expect(panel.getByLabel("Bay angle of the row")).toHaveValue("45");
  await expect(panel.getByLabel("Accessible bays")).toHaveValue("1");
  // parallel parking along the same kerb
  await panel.getByLabel("Bay angle of the row").selectOption("0");
  await expect(panel.getByLabel("Bay length")).toBeVisible();

  // a car from the symbol library
  await page.getByLabel("Site plan drawing").focus();
  await page.keyboard.press("y");
  await editor.getByLabel("Symbol", { exact: true }).selectOption("car");
  await page.mouse.click(c.x + 250, c.y - 60);
  await expect(panel.getByRole("heading", { name: "Symbol" })).toBeVisible();
  await expect(panel.getByLabel("Symbol of the selection")).toHaveValue("car");
  await panel.getByLabel("Symbol angle").fill("90");
  await panel.getByLabel("Symbol angle").press("Enter");
  await expect(panel.getByLabel("Width of the selection")).toHaveValue("1.80");

  // cut and paste it back
  await page.getByLabel("Site plan drawing").focus();
  await expect(count("Landscape")).toHaveText("1");
  await page.keyboard.press("Control+x");
  await expect(count("Landscape")).toHaveText("0");
  await page.keyboard.press("Control+v");
  await expect(count("Landscape")).toHaveText("1");
  await page.keyboard.press("Escape");

  // a building with a name and floors (floors set the height)
  await page.keyboard.press("b");
  await page.mouse.click(c.x + 150, c.y + 60);
  await page.keyboard.type("15");
  await page.keyboard.press("Enter");
  await page.keyboard.type("10<90");
  await page.keyboard.press("Enter");
  await page.keyboard.type("15<180");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await panel.getByLabel("Building name or number").fill("Block A");
  await panel.getByLabel("Building name or number").press("Tab");
  await panel.getByLabel("Floors").fill("4");
  await panel.getByLabel("Floors").press("Enter");
  await expect(panel.getByLabel("Building height")).toHaveValue("12");

  // group the building and the rectangle: a click on one picks both
  await page.getByLabel("Site plan drawing").focus();
  await page.keyboard.press("v");
  await page.keyboard.down("Shift");
  await page.mouse.click(c.x, c.y - 13);
  await page.keyboard.up("Shift");
  await expect(panel.getByRole("heading", { name: "2 closed shapes" }).or(panel.getByRole("heading", { name: "2 elements" }))).toBeVisible();
  await page.keyboard.press("Control+g");
  await expect(panel.getByTestId("plan-grouped")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.click(c.x, c.y - 13);
  await expect(page.getByTestId("plan-selection-count")).toHaveText("2 selected");
  await page.keyboard.press("Control+Shift+g");
  await expect(panel.getByTestId("plan-grouped")).toBeHidden();

  // everything goes onto the vector sheet
  await panel.getByLabel("Scale of the plan").selectOption("500");
  await panel.getByLabel("Format of the plan").selectOption("svg");
  const dl = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Download the plan" }).click();
  const svg = readFileSync((await (await dl).path())!, "utf8");
  expect(svg).toContain(">20.00 (survey)<");
  expect(svg).toContain(">Block A<");
  expect(svg).toContain(">4 floors<");
  expect(svg).toContain("#2f6fb3");
  expect((svg.match(/<clipPath/g) ?? []).length).toBeGreaterThanOrEqual(2);
  // the same drawing as DXF in UTM metres
  await panel.getByLabel("Format of the plan").selectOption("dxf");
  await expect(panel.getByTestId("sheet-format-note")).toContainText("real-world metres");
  const dl2 = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Download the plan" }).click();
  const dxfFile = await dl2;
  expect(dxfFile.suggestedFilename()).toMatch(/_site-plan\.dxf$/);
  const dxf = readFileSync((await dxfFile.path())!, "utf8");
  expect(dxf).toMatch(/EPSG:326\d\d/);
  expect(dxf).toContain("PROPOSED_BUILDINGS");
  expect(dxf).toContain("Block A");
  await expect(page.getByText("Plan downloaded as DXF")).toBeVisible();
  // presentation view draws them too, without errors
  await editor.getByRole("radio", { name: "Presentation" }).click();
  await page.waitForTimeout(500);
  con.assertClean();
});
