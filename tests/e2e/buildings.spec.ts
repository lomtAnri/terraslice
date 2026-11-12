import { expect, test } from "@playwright/test";
import { generateSite, setupPage } from "./helpers";

test("colours buildings by type and floors, and corrects a building picked on the map", async ({ page }) => {
  const con = await setupPage(page);
  await page.goto("/studio");
  await generateSite(page);
  // generating again shows how far it has got
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByTestId("progress-pct")).toHaveText(/^\d{1,3}%$/);
  await expect(page.getByRole("button", { name: "Regenerate" })).toBeVisible({ timeout: 45_000 });

  // colour modes and their legend
  const modes = page.getByRole("radiogroup", { name: "Colour buildings by" });
  await expect(modes).toBeVisible();
  await modes.getByRole("radio", { name: "Type" }).click();
  const legend = page.getByTestId("building-legend");
  await expect(legend.getByRole("button", { name: /Residential/ })).toBeVisible();
  await expect(legend.getByRole("button", { name: /Not mapped/ })).toBeVisible();
  // a chip hides its class and shows it again
  await legend.getByRole("button", { name: /Residential/ }).click();
  await expect(legend.getByRole("button", { name: /Residential/ })).toHaveAttribute("aria-pressed", "false");
  await legend.getByRole("button", { name: /Residential/ }).click();
  await modes.getByRole("radio", { name: "Floors" }).click();
  await expect(legend.getByRole("button", { name: /3–5 F/ })).toBeVisible();

  // Block A (apartments, 5 floors) is just west of the centre of the area
  const map = page.locator(".maplibregl-canvas");
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 - 8, box.y + box.height / 2 + 2);
  const card = page.getByTestId("building-card");
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading", { name: "Block A" })).toBeVisible();
  await expect(card.getByText("OpenStreetMap", { exact: true }).first()).toBeVisible();
  await expect(card.getByLabel("Floors")).toHaveValue("5");
  await expect(card.getByLabel("Total height")).toHaveValue("15");
  await expect(card.getByText("Floors mapped in OpenStreetMap.")).toBeVisible();

  // 8 floors of 3.5 m: the height follows, the building is rebuilt and marked as edited
  await card.getByLabel("Floor height").fill("3.5");
  await card.getByLabel("Floor height").press("Enter");
  await expect(card.getByLabel("Total height")).toHaveValue("17.5", { timeout: 30_000 });
  await card.getByLabel("Floors").fill("8");
  await card.getByLabel("Floors").press("Enter");
  await expect(card.getByLabel("Total height")).toHaveValue("28", { timeout: 30_000 });
  await expect(card.getByText("Edited", { exact: true })).toBeVisible();
  await expect(legend.getByRole("button", { name: /6–9 F/ })).toBeVisible();
  // a new category
  await card.getByLabel("Building category").selectOption("office");
  await modes.getByRole("radio", { name: "Type" }).click();
  await expect(legend.getByRole("button", { name: /Office\s*1/ })).toBeVisible({ timeout: 30_000 });

  // back to the mapped values
  await card.getByRole("button", { name: "Back to the mapped values" }).click();
  await expect(card.getByLabel("Floors")).toHaveValue("5", { timeout: 30_000 });
  await expect(card.getByText("OpenStreetMap", { exact: true }).first()).toBeVisible();
  await card.getByRole("button", { name: "Close the building card" }).click();
  await expect(card).toBeHidden();
  con.assertClean();
});

test("does not give up on a slow OpenStreetMap server when no map tiles can stand in", async ({ page }) => {
  test.setTimeout(120_000);
  const con = await setupPage(page);
  // Overpass takes 25 s; the vector tiles are not reachable in the test setup
  await page.route("**/api/osm/tile/**", async (route) => { await new Promise((r) => setTimeout(r, 25_000)); await route.continue(); });
  await page.goto("/studio");
  await page.getByLabel("Search for a place").fill("Freedom Square");
  await page.getByRole("option", { name: /Freedom Square/ }).click();
  await page.getByRole("button", { name: "Generate preview" }).click();
  // the percentage moves on while it waits
  await expect(page.getByTestId("progress-pct")).toHaveText(/^([5-9]\d)%$/, { timeout: 20_000 });
  await expect(page.getByText(/contours · [1-9]\d* buildings/)).toBeVisible({ timeout: 60_000 });
  con.assertClean();
});
