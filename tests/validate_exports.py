"""Validate exported files with independent parsers. Usage: python3 validate_exports.py <dir>"""
import json, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path

import ezdxf
from ezdxf import recover
import trimesh

out = {}
d = Path(sys.argv[1])
for f in sorted(d.iterdir()):
    r = {"bytes": f.stat().st_size}
    try:
        if f.suffix == ".dxf":
            doc, auditor = recover.readfile(str(f))
            msp = doc.modelspace()
            r["dxfversion"] = doc.dxfversion
            r["errors"] = len(auditor.errors)
            r["fixes"] = len(auditor.fixes)
            types = {}
            for e in msp:
                types[e.dxftype()] = types.get(e.dxftype(), 0) + 1
            r["entities"] = types
            r["layers"] = sorted(l.dxf.name for l in doc.layers)
            # strict reader too
            ezdxf.readfile(str(f))
        elif f.suffix == ".stl":
            m = trimesh.load(str(f))
            r["faces"] = len(m.faces)
            r["watertight"] = bool(m.is_watertight)
            r["winding"] = bool(m.is_winding_consistent)
            r["volume_positive"] = bool(m.volume > 0)
            r["extents"] = [round(float(v), 3) for v in m.extents]
        elif f.suffix == ".obj":
            m = trimesh.load(str(f), force="mesh")
            r["faces"] = len(m.faces)
            r["objects"] = [l[2:].strip() for l in f.read_text().splitlines() if l.startswith("o ")]
        elif f.suffix == ".svg":
            root = ET.parse(str(f)).getroot()
            r["groups"] = [g.get("id") for g in root if g.tag.endswith("g")]
            r["width"] = root.get("width")
        elif f.suffix == ".pdf":
            info = subprocess.run(["pdfinfo", str(f)], capture_output=True, text=True)
            r["pdfinfo_ok"] = info.returncode == 0
            r["pages"] = [l for l in info.stdout.splitlines() if l.startswith("Pages")]
            r["size"] = [l for l in info.stdout.splitlines() if l.startswith("Page size")]
            txt = subprocess.run(["pdftotext", str(f), "-"], capture_output=True, text=True).stdout
            r["text_sample"] = " ".join(txt.split())[:20000]
        elif f.suffix == ".geojson":
            gj = json.loads(f.read_text())
            layers = {}
            for ft in gj["features"]:
                layers[ft["properties"]["layer"]] = layers.get(ft["properties"]["layer"], 0) + 1
            r["layers"] = layers
        elif f.suffix == ".csv" and "revit-toposolid" in f.name:
            # Revit points file: x,y,z per line, comma separated, no header
            rows = [l.split(",") for l in f.read_text().splitlines() if l.strip()]
            assert all(len(x) == 3 for x in rows), "every line must have exactly x,y,z"
            vals = [[float(v) for v in x] for x in rows]
            r["rows"] = len(vals)
            r["min"] = [round(min(v[k] for v in vals), 3) for k in range(3)]
            r["max"] = [round(max(v[k] for v in vals), 3) for k in range(3)]
        elif f.suffix == ".csv":
            lines = f.read_text().splitlines()
            r["rows"] = len(lines) - 1
            r["header"] = lines[0]
        elif f.suffix == ".3dm":
            import rhino3dm
            m = rhino3dm.File3dm.Read(str(f))
            assert m is not None, "rhino3dm could not read the file"
            r["archive_version"] = rhino3dm.File3dm.ReadArchiveVersion(str(f))
            r["units"] = str(m.Settings.ModelUnitSystem)
            ea = m.Settings.EarthAnchorPoint
            r["earth"] = [round(ea.EarthBasepointLatitude, 6), round(ea.EarthBasepointLongitude, 6)]
            layers = {i: m.Layers[i].FullPath for i in range(len(m.Layers))}
            r["layers"] = sorted(layers.values())
            by = {}
            solids = 0
            extrusions = 0
            for o in m.Objects:
                g = o.Geometry
                key = layers.get(o.Attributes.LayerIndex, "?") + ":" + type(g).__name__
                by[key] = by.get(key, 0) + 1
                if isinstance(g, rhino3dm.Extrusion):
                    extrusions += 1
                    solids += 1 if g.IsSolid else 0
            r["objects"] = by
            r["extrusions"] = extrusions
            r["solid_extrusions"] = solids
            r["blocks"] = [m.InstanceDefinitions[i].Name for i in range(len(m.InstanceDefinitions))]
            r["strings"] = len(m.Strings)
            r["string_keys"] = [m.Strings[i][0] for i in range(len(m.Strings))]
            r["profiles"] = sorted(o.Geometry.ProfileCount for o in m.Objects if isinstance(o.Geometry, rhino3dm.Extrusion))
        elif f.suffix == ".glb":
            import pygltflib
            g = pygltflib.GLTF2().load(str(f))
            r["meshes"] = [x.name for x in g.meshes]
            r["generator"] = g.asset.generator
            sc = trimesh.load(str(f))
            r["faces"] = int(sum(len(x.faces) for x in sc.geometry.values()))
            r["bounds"] = [[round(float(v), 2) for v in row] for row in sc.bounds]
        elif f.suffix == ".dae":
            import collada
            c = collada.Collada(str(f))
            r["geometries"] = [g.name for g in c.geometries]
            r["up_axis"] = c.assetInfo.upaxis
            r["unit_meter"] = c.assetInfo.unitmeter
            r["triangles"] = int(sum(len(p) for g in c.geometries for p in g.primitives))
            sc = trimesh.load(str(f))
            r["faces"] = int(sum(len(x.faces) for x in sc.geometry.values()))
        elif f.suffix == ".xml":
            root = ET.parse(str(f)).getroot()
            ns = {"l": "http://www.landxml.org/schema/LandXML-1.2"}
            pts = root.findall(".//l:Pnts/l:P", ns)
            faces = root.findall(".//l:Faces/l:F", ns)
            ids = {p.get("id") for p in pts}
            assert all(all(i in ids for i in fc.text.split()) for fc in faces), "faces refer to missing points"
            first = [float(v) for v in pts[0].text.split()]
            r["points"] = len(pts)
            r["faces"] = len(faces)
            r["first_point_NEZ"] = first
            r["epsg"] = root.find("l:CoordinateSystem", ns).get("epsgCode")
        elif f.suffix == ".kml":
            root = ET.parse(str(f)).getroot()
            ns = {"k": "http://www.opengis.net/kml/2.2"}
            r["placemarks"] = len(root.findall(".//k:Placemark", ns))
            r["polygons"] = len(root.findall(".//k:Polygon", ns))
            r["folders"] = [x.find("k:name", ns).text for x in root.findall(".//k:Folder", ns)]
            for c in root.findall(".//k:coordinates", ns):
                for t in c.text.split():
                    lng, lat = [float(v) for v in t.split(",")[:2]]
                    assert -180 <= lng <= 180 and -90 <= lat <= 90
        elif f.suffix == ".asc":
            import numpy as np
            lines = f.read_text().splitlines()
            head = {l.split()[0].lower(): float(l.split()[1]) for l in lines[:6]}
            grid = np.loadtxt(lines[6:])
            assert grid.shape == (int(head["nrows"]), int(head["ncols"])), "grid size does not match the header"
            valid = grid[grid != head["nodata_value"]]
            r["header"] = head
            r["valid_fraction"] = round(float(valid.size) / grid.size, 3)
            r["z_range"] = [round(float(valid.min()), 2), round(float(valid.max()), 2)]
        elif f.suffix == ".prj":
            t = f.read_text()
            assert t.startswith("PROJCS[") and "Transverse_Mercator" in t
            r["name"] = t.split('"')[1]
        elif f.suffix == ".xyz":
            import numpy as np
            a = np.loadtxt(str(f))
            assert a.ndim == 2 and a.shape[1] == 3
            r["points"] = int(a.shape[0])
            r["min"] = [round(float(v), 2) for v in a.min(axis=0)]
            r["max"] = [round(float(v), 2) for v in a.max(axis=0)]
        elif f.suffix == ".txt":
            r["text_sample"] = f.read_text()[:4000]
        else:
            r["skipped"] = True
        r["ok"] = True
    except Exception as e:  # noqa
        r["ok"] = False
        r["error"] = repr(e)
    out[f.name] = r
print(json.dumps(out))
