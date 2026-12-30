"""Check, or increment, AllLink's shared patch version and platform build numbers."""

import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANDROID = "clients/android/app/build.gradle"
IOS = "clients/ios/AllLink.xcodeproj/project.pbxproj"
MAC = "clients/macos/Info.plist"
OH = "clients/harmonyos/AppScope/app.json5"

# Only replace version-bearing fields. The internal Hvigor entry package has
# its own major version, unrelated to the distributed application release.
VERSION_FIELDS = {
    ANDROID: [('versionName "{}"', 1)],
    IOS: [("MARKETING_VERSION = {};", 2)],
    MAC: [("<key>CFBundleShortVersionString</key><string>{}</string>", 1)],
    OH: [('"versionName":"{}"', 1)],
    "clients/harmonyos/oh-package.json5": [('"version":"{}"', 1)],
    "clients/windows/AllLink.csproj": [("<Version>{}</Version>", 1)],
    "core/main.py": [('version="{}"', 1), ('"version": "{}"', 1)],
    "static/app.js": [("<small>v{} ·", 1)],
    "static/sw.js": [("alllink-shell-{}-", 1)],
    "README.md": [("# AllLink {} ·", 1), ("为 {}。Hvigor", 1)],
}
BUILD_FIELDS = {
    ANDROID: [("versionCode {}\n", 1)],
    IOS: [("CURRENT_PROJECT_VERSION = {};", 2)],
    MAC: [("<key>CFBundleVersion</key><string>{}</string>", 1)],
    OH: [('"versionCode":{},', 1)],
}


def release(root=ROOT, bump=False):
    files = {name: (root / name).read_text(encoding="utf-8") for name in VERSION_FIELDS}
    version = re.search(r'versionName "(\d+\.\d+\.\d+)"', files[ANDROID])
    code = re.search(r"versionCode (\d+)", files[ANDROID])
    if not version or not code:
        raise ValueError("Cannot read Android version")
    current = version.group(1)
    number = int(code.group(1))
    prefix, patch = current.rsplit(".", 1)
    target = f"{prefix}.{int(patch) + int(bump)}"
    build = number + int(bump)
    for fields, old, new in (
        (VERSION_FIELDS, current, target),
        (BUILD_FIELDS, number, build),
    ):
        for name, entries in fields.items():
            for template, count in entries:
                before = template.format(old)
                if files[name].count(before) != count:
                    raise ValueError(f"Version mismatch in {name}, expected {before!r}")
                files[name] = files[name].replace(before, template.format(new))
    # Check every field before touching the working tree.
    if bump:
        for name, text in files.items():
            (root / name).write_text(text, encoding="utf-8")
    return target, build


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--bump", action="store_true", help="increment the patch and build number"
    )
    args = parser.parse_args()
    name, build = release(bump=args.bump)
    print(f"AllLink {name} (build {build})")
