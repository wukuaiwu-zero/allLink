#!/bin/bash
# Builds a Simulator app by default. The optional device build is unsigned.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -f scripts/package.py ]]; then python3 scripts/package.py; fi
case "${1:-simulator}" in
  simulator)
    sdk=iphonesimulator
    configuration=Debug
    platform="iOS Simulator"
    ;;
  device)
    sdk=iphoneos
    configuration=Release
    platform=iOS
    ;;
  *)
    echo "Usage: $0 [simulator|device]" >&2
    exit 2
    ;;
esac
xcrun --sdk "$sdk" --show-sdk-path >/dev/null
mkdir -p build/ios
if ! xcodebuild -project clients/ios/AllLink.xcodeproj -scheme AllLink -configuration "$configuration" \
  -destination "generic/platform=$platform" -derivedDataPath "$PWD/build/ios" \
  CODE_SIGNING_ALLOWED=NO build 2>&1 | tee "build/ios/$sdk.log"; then
  if [[ -n "${GITHUB_ACTIONS:-}" ]]; then
    awk '/error:/ && count++ < 8 {print "::error::" $0}' "build/ios/$sdk.log"
  fi
  exit 1
fi
app="build/ios/Build/Products/$configuration-$sdk/AllLink.app"
test -x "$app/AllLink"
cmp clients/ios/AllLink.html "$app/AllLink.html"
cmp tests/native-scene.js "$app/native-scene.js"
test "$(/usr/libexec/PlistBuddy -c 'Print :DTPlatformName' "$app/Info.plist")" = "$sdk"
echo "Verified $app"
