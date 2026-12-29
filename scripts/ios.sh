#!/bin/bash
# Builds an unsigned Simulator app, without using a developer account.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -f scripts/package.py ]]; then python3 scripts/package.py; fi
xcrun --sdk iphonesimulator --show-sdk-path >/dev/null
xcodebuild -project clients/ios/AllLink.xcodeproj -scheme AllLink -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$PWD/build/ios" \
  CODE_SIGNING_ALLOWED=NO build
app=build/ios/Build/Products/Debug-iphonesimulator/AllLink.app
test -x "$app/AllLink"
cmp clients/ios/AllLink.html "$app/AllLink.html"
cmp tests/native-scene.js "$app/native-scene.js"
echo "Verified $app"
