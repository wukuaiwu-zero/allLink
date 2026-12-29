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
unzip -p "$hap" resources/rawfile/AllLink.html | cmp - entry/src/main/resources/rawfile/AllLink.html
unzip -p "$hap" module.json | python3 -c 'import json,sys; config=json.load(sys.stdin); assert config["app"]["compileSdkType"]=="HarmonyOS" and "phone" in config["module"]["deviceTypes"]'
echo "HarmonyOS HAP verified: $PWD/$hap"
