import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument, rgb } from "pdf-lib";
import { generateSite, setupPage, signUp } from "./helpers";

async function canvasCenter(page: Page) {
  const box = (await page.getByLabel("Site plan drawing").boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** An A4 landscape page with a frame, as an architect's PDF export would be. */
async function a4Pdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([841.89, 595.28]);
  page.drawRectangle({ x: 40, y: 40, width: 760, height: 515, borderColor: rgb(0, 0, 0), borderWidth: 2 });
  page.drawLine({ start: { x: 40, y: 40 }, end: { x: 800, y: 555 }, thickness: 1 });
  doc.addPage([595.28, 841.89]);
  return Buffer.from(await doc.save());
}

const pairs = (...p: (string | number)[]) => p.join("\n");
/** A floor plan in millimetres: a 20 × 10 m outline and a room name. */
const houseDxf = [
  pairs(0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 4, 0, "ENDSEC"),
  pairs(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "WALLS", 62, 7, 70, 0, 0, "LAYER", 2, "NOTES", 62, 1, 70, 0, 0, "ENDTAB", 0, "ENDSEC"),
  pairs(0, "SECTION", 2, "ENTITIES",
    0, "LWPOLYLINE", 8, "WALLS", 90, 4, 70, 1, 10, 0, 20, 0, 10, 20000, 20, 0, 10, 20000, 20, 10000, 10, 0, 20, 10000,
    0, "TEXT", 8, "NOTES", 10, 2000, 20, 5000, 40, 400, 1, "Living room",
    0, "ENDSEC"),
  pairs(0, "EOF"),
].join("\n");

test.describe("site plan editor: importing drawings", () => {
  test("places a picture, calibrates it, places a PDF page at its scale and a DXF in millimetres, measures, saves and exports", async ({ page }) => {
    test.setTimeout(150_000);
    const con = await setupPage(page);
    await signUp(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Import test");
    await page.getByRole("tab", { name: "Plan" }).click();
    const panel = page.getByRole("tabpanel", { name: "Plan" });
    const editor = page.getByTestId("plan-editor");
    await expect(editor).toBeVisible();
    const input = editor.getByTestId("plan-import-input");
    const dialog = page.getByRole("dialog", { name: "Import into the plan" });

    // a scanned plan as PNG, placed to fit the view and not to scale yet
    const pngB64 = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 400; c.height = 200;
      const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, 400, 200);
      g.strokeStyle = "#000"; g.lineWidth = 6; g.strokeRect(20, 20, 360, 160);
      return c.toDataURL("image/png").split(",")[1];
    });
    await input.setInputFiles({ name: "scan.png", mimeType: "image/png", buffer: Buffer.from(pngB64, "base64") });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Ready")).toHaveCount(1);
    await dialog.getByLabel("How to size the picture").selectOption("fit");
    await expect(dialog.getByTestId("plan-import-size")).toContainText("Not to scale until you calibrate");
    await dialog.getByTestId("plan-import-go").click();
    await expect(page.getByText("Placed in the plan")).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Image" })).toBeVisible();
    await expect(panel.getByTestId("image-calibration")).toContainText("Not calibrated");
    const widthBefore = Number(await panel.getByLabel("Width", { exact: true }).inputValue());

    // calibrate: two points on the drawing and their real distance
    await panel.getByRole("button", { name: "Calibrate…" }).click();
    const c = await canvasCenter(page);
    await page.mouse.click(c.x - 90, c.y + 3);
    await page.mouse.click(c.x + 90, c.y + 3);
    const readout = page.getByTestId("plan-readout");
    await expect(readout).toContainText("type the real distance");
    const measured = Number(/Measured ([\d.,]+) m/.exec((await readout.textContent())!)![1].replace(",", ""));
    await page.keyboard.type("50");
    await expect(page.getByTestId("plan-typed")).toHaveText(/50/);
    await page.keyboard.press("Enter");
    await expect(readout).toContainText("Calibrated");
    await expect(panel.getByTestId("image-calibration")).toContainText("Calibrated: sizes are real metres");
    const widthAfter = Number(await panel.getByLabel("Width", { exact: true }).inputValue());
    expect(widthAfter / widthBefore).toBeGreaterThan((50 / measured) * 0.99);
    expect(widthAfter / widthBefore).toBeLessThan((50 / measured) * 1.01);
    await expect(editor.getByRole("button", { name: "Select and move" })).toHaveAttribute("aria-pressed", "true");

    // an A4 PDF drawn at 1:500, second page not wanted: 297 mm × 500 = 148.5 m wide, calibrated
    await input.setInputFiles({ name: "site-plan.pdf", mimeType: "application/pdf", buffer: await a4Pdf() });
    await expect(dialog.getByLabel("Ready")).toHaveCount(1);
    await expect(dialog.getByLabel("PDF page")).toHaveValue("1");
    await expect(dialog.getByTestId("plan-import-size")).toContainText("About 148.5 m wide");
    await dialog.getByTestId("plan-import-go").click();
    await expect(page.getByText("Placed in the plan")).toBeVisible();
    await expect(panel.getByLabel("Width", { exact: true })).toHaveValue("148.5");
    await expect(panel.getByTestId("image-calibration")).toContainText("Calibrated");

    // a DXF floor plan in millimetres, and a DWG that cannot be read here
    await input.setInputFiles([
      { name: "house.dxf", mimeType: "application/dxf", buffer: Buffer.from(houseDxf) },
      { name: "old.dwg", mimeType: "application/octet-stream", buffer: Buffer.from("AC1027 not really a drawing") },
    ]);
    await expect(dialog.getByLabel("Ready")).toHaveCount(1);
    await expect(dialog.getByText(/DWG cannot be read in the browser/)).toBeVisible();
    await expect(dialog.getByLabel("Drawing units")).toHaveValue("mm");
    await dialog.getByTestId("plan-import-go").click();
    await expect(page.getByText("Imported into the plan")).toBeVisible();
    const layers = panel.getByTestId("plan-layers");
    await expect(layers.locator("li").filter({ hasText: "house · WALLS" })).toHaveCount(1);
    await expect(layers.locator("li").filter({ hasText: "house · NOTES" })).toHaveCount(1);
    await expect(layers.locator("li").filter({ hasText: "Imported drawings" }).locator("span.tabular-nums")).toHaveText("2");
    await expect(panel.getByTestId("plan-measures")).toContainText(/Area\s*200 m²/);

    // measure: nothing is drawn, the readout shows the distance
    await editor.getByRole("button", { name: "Measure distance and area" }).click();
    await page.mouse.click(c.x - 50, c.y - 40);
    await page.mouse.click(c.x + 50, c.y - 40);
    await expect(readout).toContainText(/\d m/);
    await page.keyboard.press("Escape");

    // saved with the project: the pictures come back after a reload
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Project saved")).toBeVisible();
    await expect(editor.getByTestId("plan-save")).toContainText("Saved");
    await page.reload();
    await page.getByRole("tab", { name: "Plan" }).click();
    await expect(layers.locator("li").filter({ hasText: "Imported drawings" }).locator("span.tabular-nums")).toHaveText("2");
    await expect(page.getByText(/could not be loaded/)).toHaveCount(0);

    // the plan PDF carries the pictures, blended so white paper shows through
    const dl = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download the plan" }).click();
    const pdf = readFileSync((await (await dl).path())!).toString("latin1");
    expect(pdf).toContain("/Subtype /Image");
    expect(pdf).toContain("/BM /Multiply");

    // autosave: a change to a saved project is saved without asking
    await editor.getByRole("button", { name: "Rectangle" }).click();
    await page.mouse.click(c.x - 20, c.y + 60);
    await page.keyboard.type("5,5");
    await page.keyboard.press("Enter");
    await expect(editor.getByTestId("plan-save")).toContainText("Unsaved changes");
    await expect(editor.getByTestId("plan-save")).toContainText("Saved", { timeout: 15_000 });
    if (process.env.SHOT) { await editor.getByRole("button", { name: "Fit the drawing (F)" }).click(); await page.waitForTimeout(400); await page.screenshot({ path: ".scratch/plan-import.png" }); }
    con.assertClean();
  });
});
