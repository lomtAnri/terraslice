# TOPOLUMA 3D terrain reel — production notes

**Title:** From Flat Maps to 3D Terrain
**Final:** `topoluma-3d-terrain-reel.mp4` · 1080 × 1920 · 30 fps · 26.8 s (804 frames) · H.264 High 4.2 + AAC
**Made:** 15 November 2026. Nothing was deployed, pushed or changed in production.

## 1. Audit: how TOPOLUMA's 3D terrain works

- **Rendering.** The studio map is MapLibre GL (`src/components/studio/map-view.tsx`). The "3D view" toggle calls `map.setTerrain({ source: "ts-dem-3d", exaggeration })` and tilts the camera to 62°. The default exaggeration is 1× (true scale; `src/lib/settings.ts`).
- **Elevation.** Mapterhorn terrain tiles (Copernicus GLO-30 worldwide plus national high-resolution models), with Terrain Tiles on AWS as fallback (`src/lib/geo/dem-source.ts`, `src/lib/client/dem-protocol.ts`). A hillshade layer comes from the same DEM.
- **Contours.** Traced from the same DEM by the studio's contour engine and drawn as `ts-contours-minor` / `ts-contours-index` with elevation labels. They drape onto the 3D terrain.
- **Imagery.** The Satellite basemap uses the user's preferred provider. Production default: Esri World Imagery. Also offered: Sentinel-2 cloudless 2016 (EOX, CC BY 4.0), NASA HLS, USGS and OpenAerialMap (`src/lib/imagery/providers.ts`).
- **Tools seen in the video** (all live on topoluma.com): Layers (contour interval, index lines, labels, 3D terrain surface, exaggeration), Sections (profile with DXF/PDF/SVG/CSV), Analysis (Elevation diagram on an A3 sheet; Slope, Aspect, Sun hours, Shadows and others exist), Plan (site plan editor in metres), Export (DXF 2D/3D, SVG, PDF, STL, OBJ, IFC 4, GeoJSON; Local or UTM coordinates).

## 2. What is real and what is graphics

| Scene | Time | Source |
|---|---|---|
| 1 Hook | 0–3.5 s | **Live studio**, recorded from its MapLibre canvas: satellite view zooming from the Alps to the Matterhorn |
| 2 Transformation | 3.5–8.5 s | **Live studio**: same camera, terrain exaggeration animated 0 → 1× while the camera tilts to 64° |
| 3 Cinematic camera | 8.2–14.2 s | **Live studio**: orbit round the Matterhorn at 1× (no exaggeration), Sentinel-2 imagery draped on the DEM |
| 4 Professional tools | 13.7–20.7 s | **Live studio**: contour lines on the 3D terrain (recorded canvas), then real screenshots of the Layers, Sections (section A–A′ through the summit: 3,257 m, 2,848–4,475 m), Analysis (Elevation diagram), Plan and Export panels |
| 5 Brand reveal | 20.3–26.8 s | Graphics rendered here: brand mark, Geist type, contours from TOPOLUMA's contour engine (`scripts/brand/reel/frames.ts`) |

Title overlays, the location badge, the credit lines and the cover title are graphics laid over the real footage. No interface or feature was mocked up.

**Location.** The Matterhorn (45.9763° N, 7.6586° E), searched in the studio, with a 5 km × 5 km area. The studio reported 247 contours over 2,248–4,475 m. The summit is 4,478 m; the badge uses that published height.

## 3. How the footage was recorded

The sandbox that built the video cannot reach the terrain servers, so recording ran in the Claude desktop app's browser on the owner's computer, on the live https://topoluma.com/studio.

1. `scripts/brand/reel/studio-recorder.js` finds the studio's MapLibre map (read-only) and pins the map element to 1080 × 1920 px. The canvas renders at that size, so no upscaling is needed.
2. For each frame it sets the camera (`jumpTo`), waits until all tiles have loaded (`idle`), then captures that frame from the canvas (`captureStream(0)` + `requestFrame()` inside the `render` event) into `MediaRecorder` (H.264 MP4, 40 Mb/s). Every frame is therefore complete, with no half-loaded tiles and no dropped frames.
3. The clips download to the computer and are copied into the workspace. There they are re-timed to an exact 30 fps (`setpts=N/(30*TB)`), with the first, pre-roll frame dropped.

**Client-side display choices.** Nothing was saved to the project or the account:
- The studio's on-map controls, the area handles and the area outline are hidden in the satellite shots, for clean footage.
- **Imagery:** the satellite scenes use Sentinel-2 cloudless 2016, one of the studio's own providers, CC BY 4.0. It was added as a raster layer in the page rather than chosen in the provider menu, because choosing it there would have changed the account's saved imagery preference. The production default, Esri World Imagery, was not used: CC BY 4.0 clearly allows commercial video with attribution, which Esri's terms do not state as plainly.
- The studio state (unsaved project "Matterhorn", one section A–A′) was left in the browser tab and can simply be discarded.

## 4. Edit

| # | Shot | Length | Transition in |
|---|---|---|---|
| 1 | Hook: Alps → Matterhorn, flat satellite; "WHAT IF YOU COULD SEE THE TERRAIN?" | 3.5 s | — |
| 2 | Map rises into 3D terrain; "TURN ANY LOCATION INTO 3D TERRAIN." | 5.0 s | continuous camera, hard cut |
| 3 | Orbit; lower-third "MATTERHORN · 4,478 M" | 6.0 s | 0.3 s fade |
| 4 | Contours on 3D terrain; "EXPLORE." | 2.5 s | 0.5 s dissolve |
| 5–9 | Layers · Section · Elevation · Plan · Export cards, 0.9 s each; words build "EXPLORE. ANALYSE. DESIGN. EXPORT." | 4.5 s | cuts on the beat |
| 10 | Brand reveal: contours spread from a summit, mark, "UNDERSTAND EVERY SITE.", "Explore TOPOLUMA", TOPOLUMA.COM; 0.5 s hold | 6.5 s | 0.4 s fade through black |

Titles sit at y ≈ 380–560 px and x ≥ 80 px, clear of the Reels header, caption area and right-hand action column. Credits are at the bottom of every footage shot.

## 5. Sound

Original soundtrack synthesised for this video (`scripts/brand/reel/audio.py`, numpy/scipy). No samples or library music, so there are no licence issues.
- Slow ambient pad: D minor add9 → B♭maj7 → F add9 → C sus, changing with the scenes; sub drone.
- Restrained low impact at 4.0 s as the terrain rises; soft whooshes at each scene change.
- Quiet plucked pulse under the tools section; high shimmer and a long reverb tail under the brand reveal.
- Mixed to −14 LUFS integrated, −1.5 dBTP; 48 kHz stereo; 2.2 s fade-out.

## 6. Export settings (exact)

**Final reel:** `topoluma-3d-terrain-reel.mp4`

```
ffmpeg … -c:v libx264 -profile:v high -level 4.2 -preset slow -crf 16 -maxrate 20M -bufsize 40M
       -pix_fmt yuv420p -r 30 -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709
       -c:a aac -b:a 320k -ar 48000 -ac 2 -movflags +faststart
audio: loudnorm=I=-14:TP=-1.5:LRA=11
```
Result: 1080 × 1920, 30 fps constant, about 11.6 Mb/s video, 26.8 s, 39.8 MB. This fits Instagram Reels (9:16, ≤ 90 s, H.264/AAC), TikTok and YouTube Shorts (≤ 60 s).

**Preview:** `topoluma-3d-terrain-preview.mp4` · 540 × 960, CRF 24, max 2.5 Mb/s, AAC 128 kb/s (about 5 MB, for sharing and review).

**Cover:** `topoluma-3d-terrain-cover.png` · 1080 × 1920 PNG. The background is the last frame of the real orbit (the Matterhorn), with the title "FROM FLAT MAPS TO 3D TERRAIN." and the logo.

## 7. Files and how to rebuild

| Path | What |
|---|---|
| `public/brand/social/videos/topoluma-3d-terrain-reel.mp4` | final video |
| `public/brand/social/videos/topoluma-3d-terrain-preview.mp4` | light preview |
| `public/brand/social/videos/topoluma-3d-terrain-cover.png` | cover |
| `public/brand/social/videos/topoluma-reel-caption.md` | caption, hashtags, pinned comment |
| `scripts/brand/reel/studio-recorder.js` | recorder for the live studio, with the exact camera moves |
| `scripts/brand/reel/frames.ts` | overlays, UI cards, brand reveal, cover |
| `scripts/brand/reel/audio.py` | soundtrack |
| `scripts/brand/reel/build.py` | edit and encode |

Raw sources (the five recorded clips, the five studio screenshots, overlays, cards, brand frames and the soundtrack WAV) are delivered separately as `topoluma-reel-sources.zip`. At about 200 MB they are kept out of `public/` so they are not deployed.

Rebuild after editing:
```
npx tsx scripts/brand/reel/frames.ts <work>            # overlays + brand reveal
npx tsx scripts/brand/reel/frames.ts <work> --cards     # UI cards from <work>/ui/*.jpg
python3 scripts/brand/reel/audio.py <work>/music.wav 26.8
python3 scripts/brand/reel/build.py <work> public/brand/social/videos
```

## 8. Limitations, stated honestly

- **Interface shots are screenshots, not screen recordings.** The browser pane captured them at 800 × 756 px, and they are shown at 900 px wide, so they are slightly soft. The terrain and contour shots are native 1080 × 1920. A screen recording of the interface would need a screen-capture tool on the computer; none was used.
- **"Design" card.** The Matterhorn has almost no OpenStreetMap features, so the Plan editor shows the real site plan tools over a sparse base. Nothing was drawn into it, to avoid changing the browser's saved draft.
- **Imagery resolution.** Sentinel-2 is 10 m imagery, so close-ups are soft compared with aerial photography. The terrain geometry comes from the DEM, not the imagery.
- **Sky.** The studio does not draw a sky, so camera pitch was kept at 68° or less to keep the horizon out of frame. The look matches the product as it is.
