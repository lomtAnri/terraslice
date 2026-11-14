"use client";

import { AttributionControl, Map as MlMap } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { compareStyle } from "@/lib/client/map-style";
import type { ImageryProvider } from "@/lib/imagery/providers";

/**
 * The right pane of the side-by-side comparison: a second, imagery-only map whose camera follows
 * the main map (and leads it when the user moves this one). Centre, zoom, bearing and pitch stay
 * identical; a guard stops the two maps from echoing each other's moves.
 */
export function SideMap({ main, provider, dark }: { main: MlMap | null; provider: ImageryProvider; dark: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);

  useEffect(() => {
    if (!box.current || !main) return;
    const map = new MlMap({
      container: box.current,
      style: compareStyle(provider, null, dark),
      center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch(),
      attributionControl: false, maxPitch: 75, fadeDuration: 0,
    });
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");
    mapRef.current = map;
    let lock = false;
    const follow = (from: MlMap, to: MlMap) => () => {
      if (lock) return;
      lock = true;
      to.jumpTo({ center: from.getCenter(), zoom: from.getZoom(), bearing: from.getBearing(), pitch: from.getPitch() });
      lock = false;
    };
    const fromMain = follow(main, map), fromSide = follow(map, main);
    main.on("move", fromMain);
    map.on("move", fromSide);
    map.on("moveend", () => { const c = map.getCenter(); map.getContainer().dataset.camera = `${c.lng.toFixed(5)},${c.lat.toFixed(5)},${map.getZoom().toFixed(2)}`; });
    map.once("load", () => map.fire("moveend"));
    return () => {
      main.off("move", fromMain);
      map.off("move", fromSide);
      map.remove();
      mapRef.current = null;
    };
    // the provider and theme are applied below without recreating the map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [main]);

  const key = `${provider.id}:${provider.tiles[0]}:${dark}`;
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    mapRef.current?.setStyle(compareStyle(provider, null, dark), { diff: false });
  }, [key, provider, dark]);

  return <div ref={box} className="h-full w-full" data-testid="compare-side-map" role="application" aria-label={`Map showing ${provider.name}, moving together with the left map`} />;
}
