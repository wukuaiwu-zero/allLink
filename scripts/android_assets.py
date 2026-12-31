"""Refresh Android's data and vector paths. No JS interpreter needed by the app."""

import json
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
assets = root / "static/assets"
dest = root / "clients/android/app/src/main/native"


def path(element):
    a = element.attrib
    if element.tag == "path":
        return "M0,0 " + a["d"] if a["d"].startswith("m") else a["d"]
    if element.tag == "line":
        return "M{x1},{y1} L{x2},{y2}".format(**a)
    if element.tag == "circle":
        x, y, r = (float(a[k]) for k in ("cx", "cy", "r"))
        return f"M{x - r},{y} a{r},{r} 0 1,0 {2 * r},0 a{r},{r} 0 1,0 {-2 * r},0 Z"
    assert element.tag == "rect"
    x, y, w, h = (float(a[k]) for k in ("x", "y", "width", "height"))
    r = min(float(a.get("rx", 0)), w / 2, h / 2)
    return (
        f"M{x + r},{y} H{x + w - r} Q{x + w},{y} {x + w},{y + r} V{y + h - r} Q{x + w},{y + h} {x + w - r},{y + h} "
        f"H{x + r} Q{x},{y + h} {x},{y + h - r} V{y + r} Q{x},{y} {x + r},{y} Z"
    )


def refresh():
    dest.mkdir(exist_ok=True, parents=True)
    license, icons = (assets / "icons.js").read_text().split("const icons = ")
    paths = {
        k: " ".join(path(p) for p in ET.fromstring("<svg>" + value + "</svg>"))
        for k, value in json.loads(icons.rstrip(";\n")).items()
    }
    sample = (
        (assets / "sample.js").read_text().split("const sampleHome = ")[1].rstrip(";\n")
    )
    for name, value in [("demo", json.loads(sample)), ("icons", paths)]:
        folder = root / "clients/shared" if name == "demo" else dest
        (folder / (name + ".json")).write_text(
            json.dumps(value, ensure_ascii=False, indent=2) + "\n"
        )
    (dest / "Lucide-LICENSE.txt").write_text(license.strip() + "\n")


if __name__ == "__main__":
    refresh()
