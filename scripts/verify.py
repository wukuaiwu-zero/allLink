"""Check that each package or native project contains the exact same current UI."""

import io
import json
import plistlib
import struct
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path
from zipfile import ZipFile

from version import release

root = Path(__file__).resolve().parents[1]
build = root / "build"
clients = root / "clients"
html = (build / "AllLink.html").read_bytes()


def check(label, ok):
    if not ok:
        raise RuntimeError(label + " failed")
    print("PASS", label)


def string(stream):
    size = shift = 0
    while True:
        byte = stream.read(1)[0]
        size |= (byte & 127) << shift
        if byte < 128:
            return stream.read(size).decode()
        shift += 7


def windows():
    # .NET single-file bundle header v6 and newer
    exe = (build / "windows/AllLink.exe").read_bytes()
    check(
        "win-x64 PE",
        exe[:2] == b"MZ"
        and exe[struct.unpack_from("<I", exe, 60)[0] :][:6] == b"PE\x00\x00\x64\x86",
    )
    marker = exe.index(bytes.fromhex("8b1202b96a612038727b930214d7a032"))
    bundle = io.BytesIO(exe)
    bundle.seek(struct.unpack_from("<q", exe, marker - 8)[0])
    major, minor, count = struct.unpack("<III", bundle.read(12))
    check("Windows bundle format", major >= 6 and 0 < count < 10000)
    string(bundle)
    bundle.read(40)
    names = set()
    for i in range(count):
        start, size, compressed, kind = struct.unpack("<qqqB", bundle.read(25))
        name = string(bundle).replace("\\", "/").split("/")[-1]
        names.add(name)
        if name == "AllLink.dll":
            blob = exe[start : start + (compressed or size)]
            payload = zlib.decompress(blob, -15) if compressed else blob
            check(
                "Windows release has no local PDB path", b"AllLink.pdb" not in payload
            )
            check("Windows embedded HTML", len(payload) == size and html in payload)
            check(
                "Windows embedded scene test",
                (root / "tests/native-scene.js").read_bytes() in payload,
            )
    # .NET 10 singlefilehost includes the native CLR directly in its PE image.
    check(
        "Windows CLR",
        "coreclr.dll" in names
        or ("coreclr.dll".encode("utf-16le") in exe and b"CoreCLR" in exe),
    )
    check(
        "Windows managed runtime and WebView2 loader",
        {
            "AllLink.dll",
            "Microsoft.Web.WebView2.Core.dll",
            "Microsoft.Web.WebView2.WinForms.dll",
            "WebView2Loader.dll",
            "System.Private.CoreLib.dll",
            "System.Runtime.dll",
        }
        <= names,
    )


def ios():
    base = clients / "ios"
    with (base / "Info.plist").open("rb") as f:
        check("iOS plist", plistlib.load(f)["CFBundlePackageType"] == "APPL")
    project = base / "AllLink.xcodeproj"
    pbx = (project / "project.pbxproj").read_text(encoding="utf-8")
    target = ET.parse(project / "xcshareddata/xcschemes/AllLink.xcscheme").find(
        ".//BuildableReference"
    )
    check("iOS target", target.get("BlueprintIdentifier") + " = {" in pbx)
    check(
        "iOS project resources",
        all(
            t in pbx
            for t in (
                "AllLink.html",
                "App.swift",
                "Assets.xcassets",
                "../../tests/native-scene.js",
            )
        )
        and (base / "../../tests/native-scene.js").is_file()
        and (base / "AllLink.html").read_bytes() == html,
    )


def main():
    version, build_number = release()
    print(f"PASS consistent version {version} (build {build_number})")
    check(
        "Shared client", b"function sceneEditor" in html and b"<script src=" not in html
    )
    check(
        "macOS resources",
        (build / "macos/AllLink.app/Contents/Resources/AllLink.html").read_bytes()
        == html,
    )
    with ZipFile(clients / "android/app/build/outputs/apk/debug/app-debug.apk") as apk:
        check(
            "Android APK",
            apk.testzip() is None
            and "classes.dex" in apk.namelist()
            and apk.read("assets/AllLink.html") == html,
        )
    with ZipFile(build / "oh/AllLink-unsigned.hap") as hap:
        manifest = json.loads(hap.read("module.json"))
        check(
            "OpenHarmony release metadata",
            manifest["app"]["compileSdkType"] == "OpenHarmony"
            and manifest["app"]["buildMode"] == "release"
            and manifest["app"]["bundleName"] == "com.alllink.home"
            and manifest["module"]["mainElement"] == "EntryAbility"
            and json.loads(hap.read("pack.info"))["summary"]["app"]["version"]["name"]
            == version
            and manifest["app"]["versionCode"] == build_number
            and len(hap.read("rpcid.sc")) > 0,
        )
        check(
            "OpenHarmony HAP",
            hap.testzip() is None
            and hap.read("ets/modules.abc").startswith(b"PANDA")
            and hap.read("resources/rawfile/AllLink.html") == html,
        )
    ios()
    windows()


if __name__ == "__main__":
    main()
