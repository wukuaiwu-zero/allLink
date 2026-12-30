#!/bin/bash
# Use a temporary iPhone simulator only. Never install on a connected iPhone.
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/ios.sh
app=build/ios/Build/Products/Debug-iphonesimulator/AllLink.app
mkdir -p build/ios
xcrun simctl list --json > build/ios/simulators.json
python3 - <<'PY' > build/ios/selection.txt
import json
import sys
with open("build/ios/simulators.json") as f:
    inventory = json.load(f)
ios = [r for r in inventory["runtimes"] if r.get("isAvailable")
       and ".iOS-" in r["identifier"] and int(r["version"].split(".")[0]) >= 16]
if not ios:
    sys.exit("Install an iOS 16 or newer simulator runtime in Xcode.")
runtime = max(ios, key=lambda r: [int(n) for n in r["version"].split(".")])
devices = runtime.get("supportedDeviceTypes") or inventory["devicetypes"]
phones = [d for d in devices if d.get("name","").startswith("iPhone")]
if not phones:
    sys.exit("No compatible iPhone simulator device type found.")
print(phones[0]["identifier"], runtime["identifier"])
PY
read -r model runtime < build/ios/selection.txt
device=$(xcrun simctl create "AllLink-SMOKE-$$" "$model" "$runtime")
cleanup() {
  xcrun simctl shutdown "$device" >/dev/null 2>&1 || true
  xcrun simctl delete "$device"
}
trap cleanup EXIT
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
container=$(xcrun simctl get_app_container "$device" "$bundle" data)
result="$container/Documents/alllink-smoke.txt"
SIMCTL_CHILD_ALLLINK_SMOKE=1 xcrun simctl launch "$device" "$bundle"
for i in {1..60}; do
  if [[ -f "$result" ]]; then
    cat "$result"
    if ! grep -qx 'PASS' "$result"; then
      echo "::error::iOS smoke test failed. $(head -1 "$result")"
      exit 1
    fi
    xcrun simctl io "$device" screenshot build/ios/smoke.png
    exit 0
  fi
  sleep 1
done
echo '::error::iOS scene test did not report a result within 60s.' >&2
exit 1
