import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { generateSite, setupPage, signUp } from "./helpers";

/** The canvas centre, in page pixels. */
async function canvasCenter(page: Page) {
  const box = (await page.getByLabel("Site plan drawing").boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

test.describe("site plan editor", () => {
  test("draws to scale with typed lengths, edits, undoes, uses layers and saves the plan", async ({ page }) => {
    const con = await setupPage(page);
    await signUp(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Plan test");
    // an imported file to copy into the plan later
    await page.getByRole("tab", { name: "Layers" }).click();
    const gj = { type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "Plot", layer: "PARCELS" }, geometry: { type: "Polygon", coordinates: [[[44.801, 41.6935], [44.802, 41.6935], [44.802, 41.6941], [44.801, 41.6941], [44.801, 41.6935]]] } }] };
    await page.getByTestId("import-input").setInputFiles({ name: "plots.geojson", mimeType: "application/geo+json", buffer: Buffer.from(JSON.stringify(gj)) });
    await expect(page.getByTestId("import-file")).toHaveCount(1);

    await page.getByRole("tab", { name: "Plan" }).click();
    const panel = page.getByRole("tabpanel", { name: "Plan" });
    const editor = page.getByTestId("plan-editor");
    await expect(editor).toBeVisible();
    await expect(panel.getByTestId("plan-layers").locator("li")).toHaveCount(4);
    // closer in: the area fills the view at first
    for (let i = 0; i < 3; i++) await editor.getByRole("button", { name: "Zoom in" }).click();
    const c = await canvasCenter(page);

    // a 20 × 12 m rectangle: one corner by click, the size typed
    await editor.getByRole("button", { name: "Rectangle" }).click();
    await page.mouse.click(c.x, c.y);
    await page.keyboard.type("20,12");
    await expect(page.getByTestId("plan-typed")).toHaveText(/20,12/);
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("heading", { name: "Rectangle" })).toBeVisible();
    await expect(panel.getByText("20 m × 12 m")).toBeVisible();
    await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*240 m²/);
    await expect(panel.getByTestId("plan-measures")).toContainText(/Perimeter\s*64 m/);

    // a polyline: 15 m east, then 10 m north, then Enter
    await editor.getByRole("button", { name: "Polyline" }).click();
    await page.mouse.click(c.x - 220, c.y + 120);
    await page.keyboard.type("15");
    await page.keyboard.press("Enter");
    await page.keyboard.type("10<90");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("heading", { name: "Polyline" })).toBeVisible();
    await expect(panel.getByTestId("plan-measures")).toContainText(/Length\s*25 m/);

    // select the rectangle by its left side, delete, undo, redo, undo
    await page.keyboard.press("v");
    await page.mouse.click(c.x, c.y - 13);
    await expect(panel.getByRole("heading", { name: "Rectangle" })).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(panel.getByRole("heading", { name: "Rectangle" })).toBeHidden();
    const count = (name: string) => panel.getByTestId("plan-layers").locator("li").filter({ hasText: name }).locator("span.tabular-nums");
    await expect(count("Proposed buildings")).toHaveText("1");
    await page.keyboard.press("Control+z");
    await expect(count("Proposed buildings")).toHaveText("2");
    await page.keyboard.press("Control+Shift+z");
    await expect(count("Proposed buildings")).toHaveText("1");
    await editor.getByRole("button", { name: "Undo (Ctrl+Z)" }).click();
    await expect(count("Proposed buildings")).toHaveText("2");

    // move the rectangle by dragging it, then style it
    await page.mouse.click(c.x, c.y - 13);
    await page.mouse.move(c.x, c.y - 13);
    await page.mouse.down();
    await page.mouse.move(c.x + 40, c.y - 13, { steps: 6 });
    await expect(page.getByTestId("plan-readout")).toContainText(/moved/);
    await page.mouse.up();
    await panel.getByLabel("Fill the shape").check();
    await panel.getByLabel("Line weight").selectOption("0.7");
    await expect(panel.getByLabel("Line weight")).toHaveValue("0.7");
    // duplicate and select everything (shortcuts work while the drawing has the focus)
    await page.getByLabel("Site plan drawing").focus();
    await page.keyboard.press("Control+d");
    await expect(count("Proposed buildings")).toHaveText("3");
    await page.keyboard.press("Control+a");
    await expect(panel.getByRole("heading", { name: "3 elements" })).toBeVisible();
    await page.keyboard.press("Escape");

    // a new layer, named, takes new drawings; a locked layer cannot be picked
    await panel.getByRole("button", { name: "Add" }).click();
    await panel.getByLabel("Layer name").fill("Trees");
    await panel.getByLabel("Layer name").press("Enter");
    await expect(panel.getByTestId("plan-layers").locator("li").first()).toContainText("Trees");
    await editor.getByRole("button", { name: "Circle" }).click();
    await page.mouse.click(c.x - 120, c.y - 120);
    await page.keyboard.type("3");
    await page.keyboard.press("Enter");
    await expect(count("Trees")).toHaveText("1");
    await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*28.27 m²/);
    await page.keyboard.press("Escape");
    await panel.getByRole("button", { name: "Lock layer Proposed buildings" }).click();
    await page.getByLabel("Site plan drawing").focus();
    await page.keyboard.press("v");
    await page.mouse.click(c.x + 40, c.y - 13);
    await expect(panel.getByRole("heading", { name: "Rectangle" })).toBeHidden();
    // text
    await editor.getByRole("button", { name: "Text" }).click();
    await page.mouse.click(c.x - 60, c.y + 60);
    await page.getByLabel("Text to place").fill("Block A");
    await page.getByLabel("Text to place").press("Enter");
    await expect(count("Trees")).toHaveText("2");

    // an imported file copied into the plan as editable layers
    await panel.getByRole("button", { name: "Edit in the plan" }).click();
    await expect(page.getByText("plots.geojson is in the plan")).toBeVisible();
    await expect(panel.getByTestId("plan-layers").locator("li").filter({ hasText: "plots · PARCELS" })).toHaveCount(1);

    // the drawing view downloads as a vector PDF (paths and embedded fonts, no picture) and as SVG layers
    await panel.getByLabel("Scale of the plan").selectOption("200");
    await expect(panel.getByTestId("sheet-scale-note")).toContainText("1 m on the ground = 5 mm on paper");
    await expect(panel.getByTestId("sheet-format-note")).toContainText("Vector");
    await panel.getByLabel("Drawing number").fill("A-101");
    await panel.getByLabel("Drawing number").press("Enter");
    const dlPdf = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download the plan" }).click();
    const pdf = readFileSync((await (await dlPdf).path())!).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toContain("/FontFile2");
    expect(pdf).not.toContain("/Subtype /Image");
    await expect(page.getByText(/Scale 1:200 at A3, vector/)).toBeVisible();
    await panel.getByLabel("Format of the plan").selectOption("svg");
    const dlSvg = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download the plan" }).click();
    const svg = readFileSync((await (await dlSvg).path())!, "utf8");
    expect(svg).toContain('inkscape:label="Proposed buildings"');
    expect(svg).toContain("Drawing A-101");
    // a scale at which the drawing cannot fit is not changed silently: the panel says so and offers a fix
    await panel.getByLabel("Scale of the plan").selectOption("50");
    await panel.getByLabel("Paper size for the plan").selectOption("A4");
    await expect(panel.getByTestId("sheet-fit-warning")).toBeVisible();
    await panel.getByTestId("sheet-fit-warning").getByRole("button", { name: /^Use 1:/ }).click();
    await expect(panel.getByTestId("sheet-fit-warning")).toBeHidden();

    // saved with the project and back after a reload
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Project saved")).toBeVisible();
    await page.reload();
    await page.getByRole("tab", { name: "Plan" }).click();
    await expect(panel.getByTestId("plan-layers").locator("li").filter({ hasText: "Trees" })).toHaveCount(1);
    await expect(count("Proposed buildings")).toHaveText("3");
    await expect(count("Trees")).toHaveText("2");
    await expect(count("plots · PARCELS")).toHaveText("1");
    await expect(panel.getByRole("button", { name: "Unlock layer Proposed buildings" })).toBeVisible();
    con.assertClean();
  });
});

test.describe("masterplan", () => {
  test("plants trees and rows, lays parking and buildings, shows the presentation and downloads a sheet", async ({ page }) => {
    test.setTimeout(120_000);
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Plan" }).click();
    const panel = page.getByRole("tabpanel", { name: "Plan" });
    const editor = page.getByTestId("plan-editor");
    for (let i = 0; i < 3; i++) await editor.getByRole("button", { name: "Zoom in" }).click();
    const c = await canvasCenter(page);
    const canvas = page.getByLabel("Site plan drawing");
    const count = (name: string) => panel.getByTestId("plan-layers").locator("li").filter({ hasText: name }).locator("span.tabular-nums");

    // a building from typed sides, with its height and roof set above
    await editor.getByRole("button", { name: "Building" }).click();
    await expect(editor.getByTestId("tool-options")).toBeVisible();
    await editor.getByLabel("Height").fill("12");
    await editor.getByLabel("Height").press("Enter");
    await page.mouse.click(c.x - 150, c.y - 100);
    for (const t of ["24", "14<90", "24<180"]) { await page.keyboard.type(t); await page.keyboard.press("Enter"); }
    await page.keyboard.press("Enter");
    await expect(count("Proposed buildings")).toHaveText("1");
    await expect(panel.getByLabel("What the shape is")).toHaveValue("building");
    await expect(panel.getByLabel("Building height")).toHaveValue("12");
    await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*336 m²/);

    // a lawn: a rectangle turned into grass
    await canvas.focus(); await page.keyboard.press("r");
    await page.mouse.click(c.x - 150, c.y + 20);
    await page.keyboard.type("40,20"); await page.keyboard.press("Enter");
    await panel.getByLabel("What the shape is").selectOption("grass");

    // single trees and a row of trees, on the Landscape layer
    await canvas.focus(); await page.keyboard.press("e");
    await editor.getByLabel("Tree kind").selectOption("conifer");
    for (const dx of [0, 30, 60]) await page.mouse.click(c.x + dx, c.y - 120);
    await expect(count("Landscape")).toHaveText("3");
    await canvas.focus(); await page.keyboard.press("w");
    await editor.getByLabel("Every").fill("10");
    await editor.getByLabel("Every").press("Enter");
    await page.mouse.click(c.x - 150, c.y + 100);
    await page.keyboard.type("50"); await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    // 50 m with a tree every 10 m: six trees
    await expect(count("Landscape")).toHaveText("9");
    await expect(panel.getByRole("heading", { name: "6 trees" })).toBeVisible();

    // a parking row of 2.5 m bays along a 25 m kerb, on Roads and paths
    await canvas.focus(); await page.keyboard.press("k");
    await page.mouse.click(c.x + 40, c.y + 40);
    await page.keyboard.type("25"); await page.keyboard.press("Enter");
    await expect(count("Roads and paths")).toHaveText("1");
    await expect(panel.getByTestId("parking-count")).toHaveText("10 bays");
    await panel.getByLabel("Bay width").fill("3");
    await panel.getByLabel("Bay width").press("Enter");
    await expect(panel.getByTestId("parking-count")).toHaveText("8 bays");

    // rotate the building as in AutoCAD: pick it, a base point on its corner, turn with the mouse
    await canvas.focus(); await page.keyboard.press("Escape");
    await page.keyboard.press("o");
    await page.mouse.click(c.x - 150, c.y - 100);
    await expect(page.getByTestId("plan-readout")).toHaveText("Now click the base point");
    await expect(panel.getByLabel("What the shape is")).toHaveValue("building");
    await page.mouse.click(c.x - 150, c.y - 100);
    await page.keyboard.down("Shift");
    await page.mouse.move(c.x - 100, c.y - 152, { steps: 4 });
    await page.keyboard.up("Shift");
    await expect(page.getByTestId("plan-readout")).toHaveText("Rotate 45.0°");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("plan-readout")).toBeHidden();
    // or a typed angle; Enter finishes and the tool goes back to Select
    await page.mouse.click(c.x - 150, c.y - 100);
    await page.keyboard.type("90");
    await expect(page.getByTestId("plan-typed")).toHaveText(/90/);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("plan-readout")).toHaveText("Rotated 90.0°");
    await expect(editor.getByRole("button", { name: "Select and move" })).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*336 m²/);
    await page.keyboard.press("Control+z");

    // the presentation view, its light, and a sheet
    await editor.getByRole("radio", { name: "Presentation" }).click();
    await expect(editor.getByRole("radio", { name: "Presentation" })).toHaveAttribute("aria-checked", "true");
    // clear the generated trees in one place with the eraser, then bring them back
    await canvas.focus(); await page.keyboard.press("f");
    const b = c.box;
    await page.keyboard.press("x");
    await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.8, { steps: 5 });
    await page.mouse.up();
    await expect(page.getByTestId("plan-readout")).toHaveText(/^Removed [1-9]\d* trees?$/);
    await expect(count("Landscape")).toHaveText("10");
    await page.keyboard.press("Control+z");
    await expect(count("Landscape")).toHaveText("9");
    await panel.getByLabel("Light from").selectOption("135");
    await panel.getByLabel("Scale of the plan").selectOption("500");
    await panel.getByLabel("Format of the plan").selectOption("jpg");
    const dl = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download the plan" }).click();
    const f = await dl;
    expect(f.suggestedFilename()).toBe("freedom-square_site-plan.jpg");
    const bytes = readFileSync((await f.path())!);
    expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    await expect(page.getByText(/Scale 1:500 at A3/)).toBeVisible();
    // and as a PDF
    await panel.getByLabel("Format of the plan").selectOption("pdf");
    const dl2 = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download the plan" }).click();
    const pdf = readFileSync((await (await dl2).path())!);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    con.assertClean();
  });
});
