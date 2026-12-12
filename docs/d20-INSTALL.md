# Contrail d20: airports fixed, Google tiles limited to buildings and roads, own terrain everywhere else
Cumulative over d18b (includes all of d19).

Install on the Mac (from ~/Contrail-src):
  cat d20.part* > d20.txz && shasum -a 256 d20.txz     # compare with d20.sha256
  tar -xJf d20.txz -C ~/Contrail-src/web
  # optional (Claude Code's scripts, source level; NOT part of the install and not run by build.sh):
  mkdir -p ~/Contrail-src/mac-app && mv ~/Contrail-src/web/_src/mac-app/make-dmg.sh ~/Contrail-src/mac-app/
  mv ~/Contrail-src/web/_src/build.mjs ~/Contrail-src/build.mjs
  rm -rf ~/Contrail-src/web/_src
  cd ~/Contrail-src && ./build.sh

serve.py: UNCHANGED. The Cesium token is not in this archive.

Contents:
  - index.html (prebuilt, d20 code)
  - README.md
  - assets/LICENSES.md
  - airports/*/layout.json (20)
  - models/aircraft/<28 types>_lod0-2.glb
  - models/aircraft/liv/*.ktx2 + index.json

To get the old hybrid ground back, open the page with #gtold.
