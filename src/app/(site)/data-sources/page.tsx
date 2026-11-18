import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/site/prose";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Data sources and accuracy",
  description: "Where TOPOLUMA gets its elevation and map data (Copernicus GLO-30, national models, OpenStreetMap), how accurate it is, and the licences that apply to your exports.",
  path: "/data-sources",
});

export default function DataSourcesPage() {
  return (
    <Prose title="Data sources and accuracy" intro="TOPOLUMA combines open global datasets so it works the same way everywhere. Here is exactly what goes into your drawings, and what it can and cannot tell you.">
      <h2 id="elevation">Elevation</h2>
      <p>Terrain comes from <a href="https://mapterhorn.com" target="_blank" rel="noopener">Mapterhorn</a>, an open terrain tile set that uses the best open elevation model available for each place:</p>
      <ul>
        <li><strong>Copernicus GLO-30</strong> (about 30 m) everywhere on land — a newer and more accurate global model than SRTM.</li>
        <li><strong>National elevation models</strong> where they are open — more than a hundred of them, in much of Europe, North America, Japan, Taiwan and elsewhere, down to about 1 m. The <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">full list</a> is on the Mapterhorn site.</li>
      </ul>
      <p>If Mapterhorn does not answer, TOPOLUMA falls back to <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles on AWS</a> (SRTM and national data, assembled by Mapzen). Empty patches in any tile are rebuilt from coarser data rather than shown as holes, and you are told when that happens.</p>
      <p>TOPOLUMA reads the tiles at up to zoom 15 and interpolates between source samples. Smoothing is applied before contouring so that a 30 m grid does not show as stair-steps. Both Copernicus GLO-30 and SRTM are surface models: in dense forest and cities the ground can read several metres high.</p>
      <p>Want to compare the free elevation datasets yourself, or download one? The <Link href="/guides/free-dem-elevation-data-sources">guide to free DEM data</Link> compares Copernicus, FABDEM, AW3D30, NASADEM, USGS 3DEP and national lidar, and <Link href="/guides/topographic-data-for-a-site">how to get topographic data for a site</Link> explains when open data is enough and when you need a survey.</p>

      <h2 id="accuracy">What the accuracy means for your project</h2>
      <ul>
        <li><strong>Good for:</strong> understanding the shape of the land, orientation and slope, early massing, competition and feasibility drawings, site models, and context around a surveyed plot.</li>
        <li><strong>Not good for:</strong> retaining walls, terraces, kerbs, small embankments, drainage design or anything you will build on. Vertical errors of several metres are possible in steep or forested terrain.</li>
        <li><strong>Always survey</strong> the plot itself before design development or a permit application.</li>
      </ul>

      <h2 id="osm">Buildings, roads, water and vegetation</h2>
      <p>Map layers come from <a href="https://www.openstreetmap.org" target="_blank" rel="noopener">OpenStreetMap</a>, queried live through the Overpass API and cached for seven days. When Overpass is overloaded, TOPOLUMA falls back to OpenStreetMap vector tiles from <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>, which contain the same buildings, roads and water in slightly simplified form but no individual trees.</p>
      <p>Coverage of OpenStreetMap is excellent in most cities and varies in rural areas. Building heights are tagged for a minority of buildings worldwide; the studio tells you how many buildings in your area have a height and uses your default for the rest.</p>

      <h2 id="trees">Generated trees</h2>
      <p>Most forests are mapped in OpenStreetMap as outlines rather than as single trees, and many places have no woods mapped at all. To give 3D views, sections and models realistic tree cover anywhere in the world, TOPOLUMA generates trees from two sources:</p>
      <ul>
        <li><a href="https://esa-worldcover.org" target="_blank" rel="noopener">ESA WorldCover 2021</a>, a global land cover map at 10 m resolution derived from Sentinel-1 and Sentinel-2. Tree cover and mangroves become trees; shrubland becomes low bushes.</li>
        <li>OpenStreetMap woods, orchards and parks, each with its own spacing and height range. Where OpenStreetMap maps any vegetation, including lawns and meadows, it takes priority over the land cover map.</li>
      </ul>
      <p>Trees are kept clear of buildings, water, roads and railways. Their positions are spread evenly through the tree cover and their heights are estimated by type: they show where trees are, not each individual tree. Trees mapped individually in OpenStreetMap are always used as they are.</p>

      <h2 id="basemaps">Background maps</h2>
      <ul>
        <li>Street map: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> styles built on OpenMapTiles.</li>
        <li>Satellite (on screen only, never in exports): <a href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9" target="_blank" rel="noopener">Esri World Imagery</a> (resolution and date per place from Esri&apos;s metadata); <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016 by EOX</a> (10 m); NASA <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">GIBS</a> HLS Sentinel-2 (30 m, one day&apos;s pass); USGS The National Map orthoimagery (1 m NAIP, conterminous US); and <a href="https://openaerialmap.org" target="_blank" rel="noopener">OpenAerialMap</a> drone and aerial surveys where they exist. The comparison tool shows each source&apos;s resolution, date, coverage and credit.</li>
        <li>Place search: <a href="https://photon.komoot.io" target="_blank" rel="noopener">Photon</a> with Nominatim as a fallback.</li>
      </ul>

      <h2 id="licences">Licences and attribution</h2>
      <table>
        <thead><tr><th>Data</th><th>Licence</th><th>What you need to do</th></tr></thead>
        <tbody>
          <tr><td>OpenStreetMap layers</td><td>ODbL 1.0</td><td>Credit “© OpenStreetMap contributors” on drawings you publish. Every export already includes the credit.</td></tr>
          <tr><td>Mapterhorn elevation</td><td>Open licences of each source (Copernicus full, free and open licence; CC BY and government open data licences)</td><td>Credit “© Mapterhorn” and “Copernicus GLO-30 © DLR e.V., Airbus Defence and Space, provided under COPERNICUS by the European Union and ESA”. Exports already include the credit.</td></tr>
          <tr><td>Terrain Tiles (fallback)</td><td>Mixed open licences (public domain and attribution)</td><td>Credit “Terrain Tiles on AWS / Mapzen” where practical.</td></tr>
          <tr><td>ESA WorldCover 2021</td><td>CC BY 4.0</td><td>Credit “© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021)”. Exports already include a credit.</td></tr>
          <tr><td>Esri World Imagery</td><td>Esri terms of use</td><td>Only shown on screen with “Powered by Esri” and its providers; it is not part of exports.</td></tr>
          <tr><td>Sentinel-2 cloudless 2016</td><td>CC BY 4.0</td><td>Only shown on screen; it is not part of exports.</td></tr>
          <tr><td>NASA GIBS (HLS)</td><td>NASA open data</td><td>Only shown on screen.</td></tr>
          <tr><td>USGS The National Map imagery</td><td>Public domain</td><td>Only shown on screen.</td></tr>
          <tr><td>OpenAerialMap</td><td>CC BY 4.0</td><td>Only shown on screen, with the survey&apos;s producer.</td></tr>
        </tbody>
      </table>
      <p>Commercial use of your exports is allowed under these licences.</p>
    </Prose>
  );
}
