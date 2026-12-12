# Contrail d21c: no Google over airports, Google re-based onto own terrain, landmarks cut in, plane position fixes
Cumulative over d18b (includes all of d19, d20 and d21). Replaces d21 and d21b.

Install on the Mac (from ~/Contrail-src):
  cat d21c.part* > d21c.txz && shasum -a 256 d21c.txz     # compare with d21c.sha256
  tar -xJf d21c.txz -C ~/Contrail-src/web
  # optional (Claude Code's scripts, source level; NOT part of the install and not run by build.sh):
  mkdir -p ~/Contrail-src/mac-app && mv ~/Contrail-src/web/_src/mac-app/make-dmg.sh ~/Contrail-src/mac-app/
  mv ~/Contrail-src/web/_src/build.mjs ~/Contrail-src/build.mjs
  rm -rf ~/Contrail-src/web/_src
  cd ~/Contrail-src && ./build.sh

serve.py: UNCHANGED. The Cesium token is not in this archive.

Contents:
  - index.html (prebuilt, d21c code)
  - README.md
  - assets/LICENSES.md
  - airports/*/layout.json (20)
  - models/aircraft/<28 types>_lod0-2.glb
  - models/aircraft/liv/*.ktx2 + index.json

To get the old hybrid ground back, open the page with #gtold.
