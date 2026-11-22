import type { ColorPart } from "./gltf";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};

/**
 * COLLADA 1.4.1 (.dae) for SketchUp, Lumion, Blender and Cinema 4D: one geometry, material and
 * node per part, metres, Z up. Coordinates are written to the millimetre.
 */
export function meshesToDae(parts: ColorPart[], meta: { title: string; comments: string; date: Date }): string {
  const used = parts.filter((p) => p.mesh.indices.length > 0);
  const id = (p: ColorPart) => p.name.replace(/[^A-Za-z0-9_-]/g, "_");
  const iso = meta.date.toISOString().replace(/\.\d{3}Z$/, "Z");
  const out: string[] = [];
  out.push(
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">`,
    `<asset><contributor><author>TOPOLUMA</author><authoring_tool>TOPOLUMA</authoring_tool><comments>${esc(meta.comments)}</comments></contributor>`,
    `<created>${iso}</created><modified>${iso}</modified><title>${esc(meta.title)}</title><unit name="meter" meter="1"/><up_axis>Z_UP</up_axis></asset>`,
    `<library_effects>`,
  );
  for (const p of used) {
    out.push(`<effect id="${id(p)}-effect"><profile_COMMON><technique sid="common"><lambert><diffuse><color sid="diffuse">${p.color.map(num).join(" ")} 1</color></diffuse></lambert></technique></profile_COMMON>`
      + `<extra><technique profile="GOOGLEEARTH"><double_sided>1</double_sided></technique></extra></effect>`);
  }
  out.push(`</library_effects>`, `<library_materials>`);
  for (const p of used) out.push(`<material id="${id(p)}-material" name="${esc(p.name)}"><instance_effect url="#${id(p)}-effect"/></material>`);
  out.push(`</library_materials>`, `<library_geometries>`);
  for (const p of used) {
    const m = p.mesh, nv = m.positions.length / 3, nt = m.indices.length / 3, g = id(p);
    out.push(`<geometry id="${g}-mesh" name="${esc(p.name)}"><mesh>`);
    out.push(`<source id="${g}-positions"><float_array id="${g}-positions-array" count="${m.positions.length}">`);
    // join in slices: one huge array join can exceed the engine's string limits
    for (let i = 0; i < m.positions.length; i += 30_000) out.push(m.positions.slice(i, i + 30_000).map(num).join(" "));
    out.push(`</float_array><technique_common><accessor source="#${g}-positions-array" count="${nv}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`);
    out.push(`<vertices id="${g}-vertices"><input semantic="POSITION" source="#${g}-positions"/></vertices>`);
    out.push(`<triangles material="mat" count="${nt}"><input semantic="VERTEX" source="#${g}-vertices" offset="0"/><p>`);
    for (let i = 0; i < m.indices.length; i += 60_000) out.push(m.indices.slice(i, i + 60_000).join(" "));
    out.push(`</p></triangles></mesh></geometry>`);
  }
  out.push(`</library_geometries>`, `<library_visual_scenes><visual_scene id="scene" name="${esc(meta.title)}">`);
  for (const p of used) {
    out.push(`<node id="${id(p)}" name="${esc(p.name)}" type="NODE"><instance_geometry url="#${id(p)}-mesh"><bind_material><technique_common>`
      + `<instance_material symbol="mat" target="#${id(p)}-material"/></technique_common></bind_material></instance_geometry></node>`);
  }
  out.push(`</visual_scene></library_visual_scenes>`, `<scene><instance_visual_scene url="#scene"/></scene>`, `</COLLADA>`);
  return out.join("\n") + "\n";
}
