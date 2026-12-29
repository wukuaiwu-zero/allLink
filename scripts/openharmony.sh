#!/bin/bash
# Build an additional OpenHarmony target with the public SDK. The DevEco
# project's original HarmonyOS target stays untouched in clients/harmonyos.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${OHOS_BASE_SDK_HOME:?Set OHOS_BASE_SDK_HOME to the directory containing 15/ets, 15/native, 15/js, 15/previewer and 15/toolchains}"
: "${HVIGOR_MODULES:?Set HVIGOR_MODULES to the node_modules containing @ohos/hvigor and @ohos/hvigor-ohos-plugin}"
export OHOS_BASE_SDK_HOME="$(cd "$OHOS_BASE_SDK_HOME" && pwd)"
export NODE_PATH="$(cd "$HVIGOR_MODULES" && pwd)"
for tool in ets native js previewer toolchains; do
    test -f "$OHOS_BASE_SDK_HOME/15/$tool/oh-uni-package.json" || { echo "Missing SDK component: $tool" >&2; exit 1; }
done
python3 scripts/package.py
out="$PWD/build/oh"
mkdir -p "$out"
stage="$(mktemp -d "$out/ohbuild.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
python3 - "$stage" <<'PY'
import json
from pathlib import Path
import shutil
import sys

source = Path("clients/harmonyos")
stage = Path(sys.argv[1])
# Only copy sources, not signing materials, caches or local IDE state.
for tree in ["AppScope", "entry/src/main"]:
    shutil.copytree(source / tree, stage / tree)
for item in ["hvigor/hvigor-config.json5", "hvigorfile.ts", "entry/hvigorfile.ts",
             "oh-package.json5", "entry/oh-package.json5", "entry/build-profile.json5"]:
    (stage / item).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source / item, stage / item)
project = json.loads((source / "build-profile.json5").read_text(encoding="utf-8"))
project["app"]["signingConfigs"] = []
project["app"]["products"] = [dict(name="default", runtimeOS="OpenHarmony",
                                  compileSdkVersion=15, targetSdkVersion=15, compatibleSdkVersion=12)]
(stage / "build-profile.json5").write_text(json.dumps(project),encoding="utf-8")
manifest = stage / "entry/src/main/module.json5"
config = json.loads(manifest.read_text(encoding="utf-8"))
config["module"]["deviceTypes"] = ["default", "tablet"]
manifest.write_text(json.dumps(config),encoding="utf-8")
PY
(
  cd "$stage"
  node "$NODE_PATH/@ohos/hvigor/bin/hvigor.js" --mode module -p module=entry@default \
    -p product=default -p buildMode=release assembleHap --no-daemon
)
hap="$stage/entry/build/default/outputs/default/entry-default-unsigned.hap"
unzip -p "$hap" resources/rawfile/AllLink.html | cmp - build/AllLink.html
unzip -p "$hap" ets/modules.abc > "$stage/modules.abc"
"$OHOS_BASE_SDK_HOME/15/toolchains/ark_disasm" "$stage/modules.abc" "$stage/ark.pa"
grep -q 'EntryAbility' "$stage/ark.pa"
grep -q 'AllLink.html' "$stage/ark.pa"
cp "$hap" "$out/AllLink-unsigned.hap"
echo "HAP verified: $out/AllLink-unsigned.hap"
