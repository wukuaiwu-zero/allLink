#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/package.py
target=build/macos
extra=()
if [[ "${1:-}" == --smoke ]]; then target=build/mac-test; extra=(-D SMOKE); fi
app="$target/AllLink.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources" "$target/AllLink.iconset"
cp clients/macos/Info.plist "$app/"
cp build/AllLink.html "$app/Resources/"
if [[ "${1:-}" == --smoke ]]; then cp tests/native-scene.js "$app/Resources/"; fi
for size in 16 32 128 256 512; do
  sips -z $size $size clients/macos/Icon.png --out "$target/AllLink.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z $((size*2)) $((size*2)) clients/macos/Icon.png --out "$target/AllLink.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$target/AllLink.iconset" -o "$app/Resources/AllLink.icns"
for arch in arm64 x86_64; do
  xcrun swiftc -O -target "$arch-apple-macos13.0" -framework AppKit -framework WebKit ${extra[@]+"${extra[@]}"} clients/macos/main.swift -o "$target/$arch"
done
lipo -create "$target/arm64" "$target/x86_64" -output "$app/MacOS/AllLink"
codesign --force --sign - "$target/AllLink.app"
codesign --verify --deep --strict "$target/AllLink.app"
if [[ "${1:-}" == --smoke ]]; then "$app/MacOS/AllLink"; fi
