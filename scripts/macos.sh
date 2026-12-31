#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
target=build/macos
entry=clients/macos/AllLink.swift
if [[ "${1:-}" == --smoke ]]; then target=build/mac-test; entry=tests/mac-smoke.swift; fi
app="$target/AllLink.app/Contents"
rm -rf "$app"
mkdir -p "$app/MacOS" "$app/Resources" "$target/AllLink.iconset"
cp clients/macos/Info.plist "$app/"
cp clients/shared/demo.json clients/shared/meshes.json static/assets/home.webp "$app/Resources/"
for size in 16 32 128 256 512; do
  sips -z $size $size clients/macos/Icon.png --out "$target/AllLink.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z $((size*2)) $((size*2)) clients/macos/Icon.png --out "$target/AllLink.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$target/AllLink.iconset" -o "$app/Resources/AllLink.icns"
if [[ "${1:-}" == --smoke ]]; then
  xcrun swiftc -swift-version 5 -target "$(uname -m)-apple-macos13.0" clients/apple/*.swift "$entry" -o "$app/MacOS/AllLink"
else
  for arch in arm64 x86_64; do
    xcrun swiftc -swift-version 5 -O -target "$arch-apple-macos13.0" clients/apple/*.swift "$entry" -o "$target/$arch"
  done
  lipo -create "$target/arm64" "$target/x86_64" -output "$app/MacOS/AllLink"
fi
codesign --force --sign - "$target/AllLink.app"
codesign --verify --deep --strict "$target/AllLink.app"
if [[ "${1:-}" == --smoke ]]; then
  "$app/MacOS/AllLink"
else
  python3 scripts/verify_apple.py "$target/AllLink.app"
fi
