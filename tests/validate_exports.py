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
        elif f.suffix == ".csv":
            lines = f.read_text().splitlines()
            r["rows"] = len(lines) - 1
            r["header"] = lines[0]
        else:
            r["skipped"] = True
        r["ok"] = True
    except Exception as e:  # noqa
        r["ok"] = False
        r["error"] = repr(e)
    out[f.name] = r
print(json.dumps(out))
