import type { Metadata } from "next";
import { Prose } from "@/components/site/prose";

export const metadata: Metadata = {
  title: "Data sources and accuracy",
  description: "Where Terraslice gets its elevation and map data, how accurate it is, and the licences that apply to your exports.",
  alternates: { canonical: "/data-sources" },
};

export default function DataSourcesPage() {
  return (
    <Prose title="Data sources and accuracy" intro="Terraslice combines open global datasets so it works the same way everywhere. Here is exactly what goes into your drawings, and what it can and cannot tell you.">
      <h2 id="elevation">Elevation</h2>
      <p>Terrain comes from <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles on AWS</a>, an open dataset originally assembled by Mapzen. It merges several sources and uses the best one available for each place:</p>
      <ul>
        <li><strong>SRTM</strong> (about 30 m) for most land between 60° N and 56° S.</li>
        <li><strong>National elevation models</strong> where they are open — for example the USGS 3DEP data in the United States (down to 3 m) and national datasets in Austria, Canada, Mexico, Norway, Australia and New Zealand.</li>
        <li><strong>GMTED2010 and ETOPO1</strong> for coarse coverage and the sea floor.</li>
      </ul>
      <p>Terraslice reads the tiles at up to zoom 15 (roughly 3–5 m pixels at mid latitudes) and interpolates between source samples. Smoothing is applied before contouring so that the 30 m grid does not show as stair-steps.</p>

      <h2 id="accuracy">What the accuracy means for your project</h2>
      <ul>
        <li><strong>Good for:</strong> understanding the shape of the land, orientation and slope, early massing, competition and feasibility drawings, site models, and context around a surveyed plot.</li>
        <li><strong>Not good for:</strong> retaining walls, terraces, kerbs, small embankments, drainage design or anything you will build on. Vertical errors of several metres are possible in steep or forested terrain.</li>
        <li><strong>Always survey</strong> the plot itself before design development or a permit application.</li>
      </ul>

      <h2 id="osm">Buildings, roads, water and vegetation</h2>
      <p>Map layers come from <a href="https://www.openstreetmap.org" target="_blank" rel="noopener">OpenStreetMap</a>, queried live through the Overpass API and cached for seven days. When Overpass is overloaded, Terraslice falls back to OpenStreetMap vector tiles from <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>, which contain the same buildings, roads and water in slightly simplified form but no individual trees.</p>
      <p>Coverage of OpenStreetMap is excellent in most cities and varies in rural areas. Building heights are tagged for a minority of buildings worldwide; the studio tells you how many buildings in your area have a height and uses your default for the rest.</p>

      <h2 id="trees">Generated trees</h2>
      <p>Most forests are mapped in OpenStreetMap as outlines rather than as single trees, and many places have no woods mapped at all. To give 3D views, sections and models realistic tree cover anywhere in the world, Terraslice generates trees from two sources:</p>
      <ul>
        <li><a href="https://esa-worldcover.org" target="_blank" rel="noopener">ESA WorldCover 2021</a>, a global land cover map at 10 m resolution derived from Sentinel-1 and Sentinel-2. Tree cover and mangroves become trees; shrubland becomes low bushes.</li>
        <li>OpenStreetMap woods, orchards and parks, each with its own spacing and height range. Where OpenStreetMap maps any vegetation, including lawns and meadows, it takes priority over the land cover map.</li>
      </ul>
      <p>Trees are kept clear of buildings, water, roads and railways. Their positions are spread evenly through the tree cover and their heights are estimated by type: they show where trees are, not each individual tree. Trees mapped individually in OpenStreetMap are always used as they are.</p>

      <h2 id="basemaps">Background maps</h2>
      <ul>
        <li>Street map: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> styles built on OpenMapTiles.</li>
        <li>Satellite: <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016 by EOX</a> (10 m resolution, Copernicus Sentinel data 2016).</li>
        <li>Place search: <a href="https://photon.komoot.io" target="_blank" rel="noopener">Photon</a> with Nominatim as a fallback.</li>
      </ul>

      <h2 id="licences">Licences and attribution</h2>
      <table>
        <thead><tr><th>Data</th><th>Licence</th><th>What you need to do</th></tr></thead>
        <tbody>
          <tr><td>OpenStreetMap layers</td><td>ODbL 1.0</td><td>Credit “© OpenStreetMap contributors” on drawings you publish. Every export already includes the credit.</td></tr>
          <tr><td>Terrain Tiles</td><td>Mixed open licences (public domain and attribution)</td><td>Credit “Terrain Tiles on AWS / Mapzen” where practical.</td></tr>
          <tr><td>ESA WorldCover 2021</td><td>CC BY 4.0</td><td>Credit “© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021)”. Exports already include a credit.</td></tr>
          <tr><td>Sentinel-2 cloudless 2016</td><td>CC BY 4.0</td><td>Only shown on screen; it is not part of exports.</td></tr>
        </tbody>
      </table>
      <p>Commercial use of your exports is allowed under these licences.</p>
    </Prose>
  );
}
