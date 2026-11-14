import { describe, expect, it } from "vitest";
import { basemapStyle, satelliteSource } from "@/lib/client/map-style";
import type { RasterSourceSpecification, StyleSpecification } from "maplibre-gl";

describe("satellite basemap", () => {
  it("uses Esri World Imagery with the key and the required attribution when a key is set", () => {
    const s = satelliteSource({ arcgisKey: " AAPK test/key " });
    expect(s.id).toBe("esri");
    expect(s.tiles[0]).toBe("https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=AAPK%20test%2Fkey");
    expect(s.maxzoom).toBe(19);
    expect(s.attribution).toContain("Powered by Esri");
    expect(s.attribution).toContain("Maxar");
  });

  it("falls back to Sentinel-2 cloudless without a key, and an explicit URL wins over both", () => {
    expect(satelliteSource({}).id).toBe("eox");
    expect(satelliteSource({ arcgisKey: "  " }).id).toBe("eox");
    const custom = satelliteSource({ url: "https://tiles.example.com/{z}/{x}/{y}.jpg", arcgisKey: "k" });
    expect(custom.id).toBe("custom");
    expect(custom.tiles).toEqual(["https://tiles.example.com/{z}/{x}/{y}.jpg"]);
  });

  it("builds the satellite style from the chosen source", () => {
    const style = basemapStyle("satellite", false, satelliteSource({ arcgisKey: "k" })) as StyleSpecification;
    const src = style.sources.satellite as RasterSourceSpecification;
    expect(src.type).toBe("raster");
    expect(src.tiles?.[0]).toContain("World_Imagery");
    expect(src.maxzoom).toBe(19);
    expect(style.layers[0].type).toBe("raster");
  });
});
