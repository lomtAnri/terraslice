/*
 * TOPOLUMA studio recorder — paste into the browser console on https://topoluma.com/studio
 * (after searching a place and pressing "Generate preview"). It records the studio's own MapLibre
 * canvas frame by frame: each frame waits until every tile is loaded, then is captured, so the clip
 * is smooth and complete even on a slow connection. Nothing is saved to the project.
 *
 * The browser window must stay visible while recording (hidden tabs do not render).
 * Each clip downloads as an MP4 (H.264) with wall-clock timestamps; re-time it to 30 fps with
 *   ffmpeg -i in.mp4 -vf "select='gte(n,1)',setpts=N/(30*TB)" -r 30 -an out.mp4
 * (the first frame is dropped: it is the canvas before the first requested frame).
 */
(() => {
  // find the MapLibre map instance through React's fiber tree (read-only)
  const el = document.querySelector(".maplibregl-map");
  const key = el && Object.keys(el).find((k) => k.startsWith("__reactFiber"));
  const isMap = (o) => o && typeof o === "object" && typeof o.getCanvas === "function" && typeof o.flyTo === "function";
  let f = el && el[key], m = null;
  for (let d = 0; f && !m && d < 60; d++, f = f.return) {
    for (let s = f.memoizedState, g = 0; s && g < 60; s = s.next, g++) {
      const v = s.memoizedState;
      if (isMap(v)) m = v; else if (v && isMap(v.current)) m = v.current;
    }
  }
  if (!m) throw new Error("map not found");

  const S = { status: "idle", progress: 0, total: 0, files: [], error: null };
  const box = m.getContainer();
  let saved = null;
  const BASE = m.getStyle().layers.filter((l) => !l.id.startsWith("ts-")).map((l) => l.id);
  /** Render the map at a fixed size (default 1080 × 1920) regardless of the window. */
  function frame(w = 1080, h = 1920) { if (saved === null) saved = box.getAttribute("style") || ""; box.style.cssText = saved + `;position:fixed !important;left:0;top:0;width:${w}px !important;height:${h}px !important;z-index:99999;`; m.resize(); }
  function unframe() { if (saved !== null) { box.setAttribute("style", saved); saved = null; m.resize(); } }
  /** The studio's Sentinel-2 cloudless 2016 imagery (CC BY 4.0) under the TOPOLUMA layers. */
  function satellite(on) {
    if (on) {
      if (!m.getSource("tl-s2")) m.addSource("tl-s2", { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"], tileSize: 256, maxzoom: 16 });
      if (!m.getLayer("tl-s2")) m.addLayer({ id: "tl-s2", type: "raster", source: "tl-s2", paint: { "raster-saturation": -0.1 } }, "ts-hillshade");
      BASE.forEach((id) => m.getLayer(id) && m.setLayoutProperty(id, "visibility", "none"));
    } else {
      if (m.getLayer("tl-s2")) m.removeLayer("tl-s2");
      BASE.forEach((id) => m.getLayer(id) && m.setLayoutProperty(id, "visibility", "visible"));
    }
  }
  function show(ids, on) { ids.forEach((id) => m.getLayer(id) && m.setLayoutProperty(id, "visibility", on ? "visible" : "none")); }
  const idle = () => new Promise((r) => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; m.once("idle", fin); setTimeout(fin, 15000); m.triggerRepaint(); });
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  /** Record `frames` frames; `step(t, k)` sets the camera for t in [0, 1]. Downloads name.mp4. */
  async function record(name, frames, step) {
    try {
      S.status = "recording " + name; S.progress = 0; S.total = frames; S.error = null;
      const stream = m.getCanvas().captureStream(0), track = stream.getVideoTracks()[0];
      const type = MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.640033") ? "video/mp4;codecs=avc1.640033" : "video/webm;codecs=vp9";
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 40000000 });
      const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.start(1000);
      for (let k = 0; k < frames; k++) {
        step(frames > 1 ? k / (frames - 1) : 0, k);
        await idle();
        await new Promise((r) => { m.once("render", () => { track.requestFrame(); r(); }); m.triggerRepaint(); });
        await new Promise((r) => setTimeout(r, 25));
        S.progress = k + 1;
      }
      await new Promise((r) => setTimeout(r, 300));
      await new Promise((r) => { rec.onstop = r; rec.stop(); });
      const blob = new Blob(chunks, { type: type.split(";")[0] });
      const ext = type.includes("mp4") ? "mp4" : "webm";
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; document.body.appendChild(a); a.click(); a.remove();
      S.files.push({ name: `${name}.${ext}`, size: blob.size, frames }); S.status = "done " + name;
    } catch (e) { S.error = String(e); S.status = "error"; }
  }
  window.__TL = { S, m, frame, unframe, satellite, show, record, idle, ease };

  /* The five clips of the reel (Matterhorn, 5 km × 5 km area, terrain exaggeration 1×):
  const T = window.__TL, P = [7.6586, 45.9763];
  T.frame(); T.satellite(true);
  T.show(["ts-handles","ts-area-line","ts-mask","ts-contours-minor","ts-contours-index","ts-contour-labels","ts-buildings","ts-trees","ts-lines","ts-areas-fill","ts-hillshade"], false);
  // A hook (3.5 s)
  m.setTerrain(null);
  await T.record("topoluma-reel-a-hook", 105, (t) => { const e = T.ease(t); m.jumpTo({ center: P, zoom: 8.6 + 4.4 * e, pitch: 0, bearing: -6 * e }); });
  // B flat map rises into terrain (5 s)
  await T.record("topoluma-reel-b-transform", 150, (t) => { const e = T.ease(t); m.setTerrain({ source: "ts-dem-3d", exaggeration: Math.max(0.01, T.ease(Math.min(1, t * 1.15))) }); m.jumpTo({ center: P, zoom: 13.0 + 0.3 * e, pitch: 64 * e, bearing: -6 - 34 * e }); });
  // C orbit (6 s)
  m.setTerrain({ source: "ts-dem-3d", exaggeration: 1 });
  await T.record("topoluma-reel-c-orbit", 181, (t) => m.jumpTo({ center: P, zoom: 13.45 + 0.55 * T.ease(t), pitch: 64 + 4 * t, bearing: -40 + 95 * t }));
  // D the studio's contour lines on the 3D terrain (4 s)
  T.satellite(false); T.show(["ts-contours-minor","ts-contours-index","ts-contour-labels","ts-area-line","ts-mask","ts-hillshade","ts-lines","ts-buildings"], true);
  await T.record("topoluma-reel-d-contours3d", 121, (t) => { const e = T.ease(t); m.jumpTo({ center: P, zoom: 13.15 + 0.25 * e, pitch: 58 + 6 * e, bearing: 25 - 60 * t }); });
  // E contours in plan (2.5 s)
  m.setTerrain(null);
  await T.record("topoluma-reel-e-contours2d", 76, (t) => m.jumpTo({ center: P, zoom: 14.3 + 0.5 * T.ease(t), pitch: 0, bearing: 0 }));
  T.unframe();
  */
})();
