# Satellite imagery and comparison

## Providers

| Provider | Resolution | Date | Coverage | Licence | In TOPOLUMA |
|---|---|---|---|---|---|
| Esri World Imagery | varies by place (30 cm – 15 m); read per spot from Esri's metadata (`identify`) | per spot from Esri's metadata | worldwide | Esri terms, ArcGIS Location Platform API key (`NEXT_PUBLIC_ARCGIS_API_KEY`, free tier 2 M tiles/month) | yes, when the key is set |
| Sentinel-2 cloudless 2016 (EOX) | 10 m | 2016–2017 composite | worldwide | CC BY 4.0 | yes |
| NASA GIBS HLS S30 | 30 m (served to zoom 12) | one day, chosen by the user | global land, one pass per day (gaps, clouds) | NASA open data | yes |
| USGS National Map Imagery Only | 1 m NAIP, 15 cm–1 m in places | NAIP leaf-on, service refreshed June 2024 | conterminous US | public domain | yes (bounded to the US) |
| OpenAerialMap | per survey (`gsd` in its STAC item) | per survey | only where someone uploaded | CC BY 4.0 (items with other licences are skipped) | yes, found per area via `api.imagery.hotosm.org/stac`, tiles via its TiTiler |
| EOX Sentinel-2 cloudless 2018–2025 | 10 m | yearly | worldwide | CC BY-NC-SA 4.0 (non-commercial); commercial use needs EOX's paid licence | **no** |
| SentinelMap | — | — | — | an old CC BY-SA portal; no current, documented tile service found | **no** |
| Mapbox, Google, Bing, Maxar, Planet | — | — | — | paid or contract | **no** (not without approval) |

The old OpenAerialMap API (`api.openaerialmap.org`) did not answer when checked (Nov 2026); the new
STAC catalogue and TiTiler do. Satellite imagery is shown on screen only and never goes into exports.

## Swipe comparison (one map)

`map-view.tsx` puts both providers in one MapLibre style (`compareStyle`): A, then B with its own
blank background above it. Two custom layers around B switch the WebGL scissor test on and off, so B
is drawn only to the right of the divider. MapLibre uses the scissor test only for debug drawing, so
nothing else is affected; moving the divider only repaints (no style reload, no new tiles). Same
camera, same tiles grid: the two images are aligned by construction.

- B's background has opacity 0.996 so MapLibre draws it in the translucent pass, where the clip is.
- 3D terrain draws layers into textures, where a screen clip would be wrong, so 3D is off while comparing.
- The divider takes pointer events only on its handle and a 14 px strip; map panning cannot move it.
  Keyboard: arrows 1 %, Shift+arrows 10 %, Home/End. Touch via pointer events with `touch-action: none`.

## Side by side

A second, imagery-only MapLibre map (`compare-side-map.tsx`) whose camera follows the main map and
leads it when moved; a guard prevents echo. Both maps have their own attribution.

## Metadata, quality and "find best imagery"

- Esri: date, resolution, accuracy and source from World Imagery's `identify` for the view centre.
- Others: the published figures above. Nothing is estimated.
- Coverage: four tiles around the view centre at the view's zoom are loaded and checked (transparent
  or perfectly flat tiles count as empty).
- Quality (High ≤ 1 m, Medium ≤ 10 m, Low coarser, Unknown) is lowered one step when under half the
  checked tiles have imagery. It is an approximate indication, not an accuracy statement.
- "Find best imagery" ranks providers: imagery present first, then finer resolution, then newer date,
  and lists the measured reasons. Nothing switches until the user chooses.

## Preference

Signed-in users: `users.preferences.imagery` (migration `0005_user_preferences.sql`, additive),
read and written through `/api/account/preferences` (own account only). Anonymous users: localStorage.
Only built-in providers can be the Satellite basemap (an OpenAerialMap survey covers one place).
