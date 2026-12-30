"""Freeze shared web assets for all five native clients (no CDN or local server)."""

import base64
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "static"
BUNDLE = ROOT / "build/AllLink.html"


def bundle():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="(?:icon|apple-touch-icon|manifest)".*?>', "", html)
    html = html.replace(
        '<link rel="stylesheet" href="/static/home.css">',
        "<style>" + (WEB / "home.css").read_text(encoding="utf-8") + "</style>",
    )
    for name, mime in (("logo.svg", "image/svg+xml"), ("home.webp", "image/webp")):
        payload = base64.b64encode((WEB / "assets" / name).read_bytes()).decode()
        html = html.replace(f"/static/assets/{name}", f"data:{mime};base64,{payload}")
    html = re.sub(
        r'<script src="/static/([^"]+)"></script>',
        lambda m: (
            "<script>\n"
            + (WEB / m.group(1)).read_text(encoding="utf-8")
            + "\n</script>"
        ),
        html,
    )
    BUNDLE.parent.mkdir(exist_ok=True)
    if re.search(r'<(?:link|script) [^>]*(?:href|src)="/static/', html):
        raise RuntimeError("Unbundled resource in client")
    BUNDLE.write_bytes(html.encode("utf-8"))
    for dest in (
        "ios",
        "android/app/src/main/assets",
        "harmonyos/entry/src/main/resources/rawfile",
    ):
        directory = ROOT / "clients" / dest
        directory.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(BUNDLE, directory / BUNDLE.name)
    print(BUNDLE)


if __name__ == "__main__":
    bundle()
