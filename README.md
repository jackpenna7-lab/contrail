# Contrail

Contrail is a personal flight tracker for macOS, with a local web app, native WebKit wrapper, aircraft and ground-service models, and airport data tools.

## Website and source download

- Website: <https://jackpenna7-lab.github.io/contrail/>
- Source code ZIP: <https://github.com/jackpenna7-lab/contrail/archive/refs/heads/main.zip>
- Repository: <https://github.com/jackpenna7-lab/contrail>

The hosted site uses the bundled web app in `docs/`. GitHub Pages is static hosting, so local API relays are unavailable there. Live flight data depends on the app's configured public data sources, and Cesium photorealistic tiles require your own private Cesium ion token.

## Run the web app

From this folder, start the local server:

```sh
python3 serve.py
```

Then open <http://localhost:8787>. The server relays selected flight-data APIs that browsers block from direct cross-origin requests.

After changing the web source, run `npm run build` to refresh the GitHub Pages site and the macOS app's bundled web runtime. The 3D engine and its artwork load only when 3D is opened.

## Cesium ion setup

Google Photorealistic 3D Tiles need your own Cesium ion access token. Keep the token private. The app reads it from `CESIUM_ION_TOKEN`, `~/Contrail-src/cesium-token.txt`, or `~/Library/Application Support/Contrail/cesium-token.txt`. The `cesium-token.txt` file is ignored by Git.

For a temporary shell session, set the environment variable without adding the token to project files:

```sh
export CESIUM_ION_TOKEN='your-token-here'
```

## macOS app

The native wrapper and build script are in `mac-app/`. Its bundled web runtime is in `mac-app/web/`. Run `cd mac-app && ./build.sh` to build and install the app in `~/Applications/Contrail.app`.

## Project contents

- `src/` — web application source
- `assets/`, `models/`, `mac-app/web/` — bundled 3D and runtime assets
- `tools/` — airport and asset preparation tools
- `mac-app/` — native macOS wrapper

Third-party asset notices are kept alongside the relevant files.
