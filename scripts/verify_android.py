"""Check the Android preview independently from the clients using the web bundle."""

import json
from pathlib import Path
from zipfile import ZipFile

from version import release

root = Path(__file__).resolve().parents[1]
app = root / "clients/android/app"
preview = app / "build/outputs/apk/preview"


def verify_android():
    version, code = release()
    meta = json.loads((preview / "output-metadata.json").read_text())
    artifact = meta["elements"][0]
    if (meta["applicationId"], artifact["versionName"], artifact["versionCode"]) != (
        "com.alllink.home",
        version,
        code,
    ):
        raise ValueError("Wrong Android package or version")
    with ZipFile(preview / artifact["outputFile"]) as apk:
        names = apk.namelist()
        if apk.testzip() or "classes.dex" not in names:
            raise ValueError("Corrupt APK")
        for path in (app / "src/main/native").iterdir():
            if (
                path.is_file()
                and not path.name.startswith(".")
                and apk.read("assets/" + path.name) != path.read_bytes()
            ):
                raise ValueError("Stale asset " + path.name)
        if (
            apk.read("assets/home.webp")
            != (root / "static/assets/home.webp").read_bytes()
        ):
            raise ValueError("Stale home image")
        if apk.read("assets/meshes.json") != (root / "clients/shared/meshes.json").read_bytes():
            raise ValueError("Stale device meshes")
        if apk.read("assets/demo.json") != (root / "clients/shared/demo.json").read_bytes():
            raise ValueError("Stale demo data")
        if "lib/arm64-v8a/libfilament-jni.so" not in names:
            raise ValueError("Missing Filament renderer")
        if any(
            name.lower().endswith((".htm", ".html", ".js", ".mjs", ".css"))
            for name in names
        ):
            raise ValueError("Unexpected web content in Android preview")
        for name in names:
            if name.endswith(".dex"):
                dex = apk.read(name)
                if any(
                    key in dex
                    for key in (
                        b"android/webkit/WebView",
                        b"addJavascriptInterface",
                        b"evaluateJavascript",
                    )
                ):
                    raise ValueError("Unexpected browser API in " + name)
    print(
        f"PASS Android {version} ({code}) · native assets, Filament, no web content or WebView references"
    )


if __name__ == "__main__":
    verify_android()
