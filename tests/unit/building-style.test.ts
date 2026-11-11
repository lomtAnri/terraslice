import { describe, expect, it } from "vitest";
import { categoryOf, classesFor, classKeys, cleanEdits, BUILDING_MODES } from "@/lib/geo/building-style";
import { DEFAULT_SETTINGS, normalizeSettings } from "@/lib/settings";

describe("building categories and classes", () => {
  it("reads the category from the use tag first, then the building type", () => {
    expect(categoryOf(undefined, "apartments")).toBe("residential");
    expect(categoryOf("office", "apartments")).toBe("office");
    expect(categoryOf("school", "yes")).toBe("education");
    expect(categoryOf("healthcare", "yes")).toBe("health");
    expect(categoryOf(undefined, "yes")).toBe("none");
    expect(categoryOf("other", "yes")).toBe("other");
  });

  it("puts a building in one class per mode", () => {
    expect(classKeys({ cat: "office", height: 17.5, floors: 5, area: 1054, year: 1975 })).toEqual({ b_type: "office", b_height: "2", b_floors: "1", b_area: "3", b_age: "3" });
    expect(classKeys({ cat: "none", height: 3, floors: 1, area: 40 })).toMatchObject({ b_height: "0", b_floors: "0", b_area: "0", b_age: "none" });
    expect(classKeys({ cat: "none", height: 250, floors: 70, area: 9000, year: 2020 })).toMatchObject({ b_height: "5", b_floors: "4", b_area: "4", b_age: "5" });
    expect(classesFor("floors").map((c) => c.label)).toEqual(["1–2 F", "3–5 F", "6–9 F", "10–19 F", "20+ F"]);
    expect(classesFor("plain")).toEqual([]);
    expect(classesFor("figure")).toEqual([]);
    expect(BUILDING_MODES).toContain("age");
  });

  it("keeps valid edits and drops broken ones without resetting the settings", () => {
    expect(cleanEdits({ w1: { levels: 5, height: 17.5 }, w2: { levels: -3 }, w3: { use: "nonsense" }, w4: {}, ["x".repeat(90)]: { levels: 2 } })).toEqual({ w1: { levels: 5, height: 17.5 } });
    expect(cleanEdits(null)).toEqual({});
    const s = normalizeSettings({ buildings: { levelHeight: 3.2, edits: { w1: { use: "hotel" }, w2: { height: "tall" } } }, contours: { interval: 2 } });
    expect(s.buildings).toEqual({ ...DEFAULT_SETTINGS.buildings, levelHeight: 3.2, edits: { w1: { use: "hotel" } } });
    expect(s.contours.interval).toBe(2);
    // old projects without edits
    expect(normalizeSettings({ buildings: { defaultHeight: 9 } }).buildings.edits).toEqual({});
  });
});
