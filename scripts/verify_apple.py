"""Check final native Apple binaries and their bundled resources."""

import plistlib
import subprocess
import sys
from pathlib import Path

from version import release

ROOT = Path(__file__).resolve().parents[1]


def verify_apple(app):
    version, number = release()
    mac = (app / "Contents").is_dir()
    base = app / "Contents" if mac else app
    resources = base / "Resources" if mac else base
    binary = base / "MacOS/AllLink" if mac else base / "AllLink"
    info = plistlib.loads((base / "Info.plist").read_bytes())
    bundle_id = "com.alllink.home.desktop" if mac else "com.alllink.home"
    if (
        info["CFBundleIdentifier"] != bundle_id
        or info["CFBundleShortVersionString"] != version
        or info["CFBundleVersion"] != str(number)
    ):
        raise ValueError("Incorrect bundle ID or version")
    for source in ["clients/shared/demo.json", "clients/shared/meshes.json", "static/assets/home.webp"]:
        if (resources / Path(source).name).read_bytes() != (ROOT / source).read_bytes():
            raise ValueError("Missing or stale asset " + source)
    for file in resources.rglob("*"):
        if file.suffix.lower() in {".html", ".htm", ".js", ".mjs", ".css"}:
            raise ValueError("Web resource " + str(file))
    binaries = [binary, *base.glob("*.debug.dylib")]
    links = "".join(
        subprocess.check_output(["otool", "-L", str(path)], text=True) for path in binaries
    )
    if "WebKit.framework" in links or any(b"WKWebView" in path.read_bytes() for path in binaries):
        raise ValueError("Unexpected embedded browser")
    if "RealityKit.framework" not in links or "SwiftUI.framework" not in links:
        raise ValueError("Missing native frameworks")
    if mac:
        architectures = subprocess.check_output(["lipo", "-archs", str(binary)], text=True).split()
        if not {"arm64", "x86_64"}.issubset(architectures):
            raise ValueError(f"Missing macOS architecture in {architectures}")
    print(f"PASS {app.name} {version} ({number}) · SwiftUI, RealityKit, native assets")


if __name__ == "__main__":
    verify_apple(Path(sys.argv[1]))
