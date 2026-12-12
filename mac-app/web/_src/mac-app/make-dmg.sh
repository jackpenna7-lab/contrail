#!/bin/bash
# Contrail: build (Apple Silicon), back up the installed app, make a .dmg, optionally install to /Applications.
# Run on your Mac from ~/Contrail-src (the folder that has web/ with airports/, models/, vendor/, web-ocean/ and serve.py).
#   ./mac-app/make-dmg.sh            -> build + Contrail.dmg in ./dist (nothing installed)
#   ./mac-app/make-dmg.sh --install  -> also back up and replace /Applications/Contrail.app, then check it launches
set -euo pipefail
cd "$(dirname "$0")/.."; ROOT=$PWD
[ "$(uname -m)" = "arm64" ] || { echo "Needs an Apple Silicon Mac."; exit 1; }
command -v swiftc >/dev/null || { echo "Install Xcode command line tools: xcode-select --install"; exit 1; }
[ -f web-ocean/ocean.min.html ] || { echo "Missing web-ocean/ocean.min.html"; exit 1; }
[ -f web/airports/index.json ] || echo "WARNING: web/airports/index.json missing - no 3D airports will load (run tools/airports/build_all.sh)."
[ -d web/models ] || echo "WARNING: web/models missing - aircraft/ground-crew models won't load."
node build.mjs                                   # writes web/index.html
cp serve.py web/serve.py
B=$ROOT/mac-app/build/Contrail.app; rm -rf "$ROOT/mac-app/build"; mkdir -p "$B/Contents/MacOS" "$B/Contents/Resources/web"
swiftc -O -target arm64-apple-macos13.0 -framework Cocoa -framework WebKit mac-app/main.swift -o "$B/Contents/MacOS/Contrail"
cp mac-app/Info.plist "$B/Contents/"; cp mac-app/AppIcon.icns "$B/Contents/Resources/"; cp -R web/. "$B/Contents/Resources/web/"
# the Cesium token is read at runtime from ~/Contrail-src/cesium-token.txt or ~/Library/Application Support/Contrail/ - never bundled
rm -f "$B/Contents/Resources/web/cesium-token.txt"
codesign --force --deep -s - "$B"
mkdir -p dist; S=$(mktemp -d); cp -R "$B" "$S/"; ln -s /Applications "$S/Applications"
rm -f dist/Contrail.dmg; hdiutil create -volname Contrail -srcfolder "$S" -ov -format UDZO dist/Contrail.dmg >/dev/null; rm -rf "$S"
echo "DMG: $ROOT/dist/Contrail.dmg ($(du -h dist/Contrail.dmg | cut -f1))"
if [ "${1:-}" = "--install" ]; then
  if [ -d /Applications/Contrail.app ]; then BK="$HOME/Contrail-backups/Contrail-$(date +%Y%m%d-%H%M%S).app"; mkdir -p "$HOME/Contrail-backups"; pkill -x Contrail 2>/dev/null || true; sleep 0.5; cp -R /Applications/Contrail.app "$BK"; echo "Backed up old app -> $BK"; fi
  rm -rf /Applications/Contrail.app; cp -R "$B" /Applications/Contrail.app
  open /Applications/Contrail.app; sleep 6
  pgrep -x Contrail >/dev/null && echo "INSTALL_OK: Contrail is running" || { echo "LAUNCH_FAILED - see ~/Library/Logs/Contrail/app.log; backup is in ~/Contrail-backups"; exit 1; }
  echo "Airport status per second is in ~/Library/Logs/Contrail/perf.log (field 'ap': ORD:dem -> ORD:tiles)"
fi
