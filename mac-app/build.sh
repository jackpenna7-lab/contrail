#!/bin/bash
# Build, sign and install Contrail.app. Run from ~/Contrail-src.
set -e
cd "$(dirname "$0")"
APP="$HOME/Applications/Contrail.app"
B=build/Contrail.app
rm -rf build && mkdir -p "$B/Contents/MacOS" "$B/Contents/Resources/web"
swiftc -O -target arm64-apple-macos13.0 -framework Cocoa -framework WebKit main.swift -o "$B/Contents/MacOS/Contrail"
cp Info.plist "$B/Contents/"
cp AppIcon.icns "$B/Contents/Resources/"
cp -R web/. "$B/Contents/Resources/web/"
codesign --force --deep -s - "$B"
mkdir -p "$HOME/Applications"
pkill -x Contrail 2>/dev/null || true; sleep 0.5
rm -rf "$APP" && cp -R "$B" "$APP"
codesign -dv "$APP" 2>&1 | head -3
file "$APP/Contents/MacOS/Contrail"
echo BUILD_OK
