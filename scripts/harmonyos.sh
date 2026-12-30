#!/bin/bash
# Native HarmonyOS build using an installed DevEco CLI and SDK.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DEVECO_SDK_HOME:?Set DEVECO_SDK_HOME to the installed HarmonyOS SDK}"
runner="${HVIGORW:-hvigorw}"
command -v "$runner" >/dev/null || { echo 'Set HVIGORW to the absolute path of the DevEco hvigorw executable.' >&2; exit 1; }
if [[ -f scripts/package.py ]]; then python3 scripts/package.py; fi
cd clients/harmonyos
"$runner" --mode module -p module=entry@default -p product=default -p buildMode=release assembleHap --no-daemon
dir=entry/build/default/outputs/default
hap="$dir/entry-default-unsigned.hap"
if [[ -f "$dir/entry-default-signed.hap" && "$dir/entry-default-signed.hap" -nt "$hap" ]]; then
    hap="$dir/entry-default-signed.hap"
fi
python3 - "$hap" <<'PY'
import json
import sys
from pathlib import Path
from zipfile import ZipFile

expected = json.loads(Path("AppScope/app.json5").read_text())["app"]
with ZipFile(sys.argv[1]) as package:
    manifest = json.loads(package.read("module.json"))
    app = manifest["app"]
    for name in ("bundleName", "versionName", "versionCode"):
        if app[name] != expected[name]:
            sys.exit(f"Unexpected {name}: {app[name]}")
    if app["compileSdkType"] != "HarmonyOS" or app["buildMode"] != "release":
        sys.exit("Expected a HarmonyOS release build")
    if not {"phone", "tablet"}.issubset(manifest["module"]["deviceTypes"]):
        sys.exit("The HAP must support both phones and tablets")
    if not package.read("ets/modules.abc"):
        sys.exit("Missing compiled application code")
    page = Path("entry/src/main/resources/rawfile/AllLink.html")
    if package.read("resources/rawfile/AllLink.html") != page.read_bytes():
        sys.exit("Embedded UI differs from the current build")
PY
echo "HarmonyOS HAP verified: $PWD/$hap"
