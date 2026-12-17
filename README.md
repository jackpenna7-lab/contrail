# Contrail

**Every plane in the sky, live, in 3D. Then step into the cockpit.**

Contrail is a personal flight tracker for the web and macOS. It shows live ADS-B traffic on a fast 2D map, opens any flight in a 3D scene over Google Photorealistic 3D Tiles, and lets you ride along from chase, wing, orbit or the 757 flight deck.

<a href="docs/media/contrail-film.mp4"><img src="docs/media/contrail-preview.webp" alt="Contrail: live map, flight card, 3D chase view and cockpit view" width="100%"></a>

<sub>15-second film of the real app, rendered frame by frame. Click it for the full 1080p video.</sub>

**[Try it in your browser](https://jackpenna7-lab.github.io/contrail/)** &nbsp;·&nbsp; [Download the source](https://github.com/jackpenna7-lab/contrail/archive/refs/heads/main.zip) &nbsp;·&nbsp; [Contribute](CONTRIBUTING.md)

## What it does

- **Live map.** Live ADS-B and MLAT positions from adsb.lol, with adsb.fi as a fallback, drawn on a dark or satellite map.
- **Flight card.** Callsign, airline, route, altitude, ground speed, heading, aircraft type and ACARS messages for the selected flight.
- **3D view.** The selected flight in 3D with Chase, Wing, Cockpit, Top, Orbit, Airport and Ground cameras, plus light (live sun, golden, day, night) and weather presets.
- **Cockpit view.** A 3D Boeing 757 flight deck with live-data displays.
- **Mac app.** A native WebKit wrapper that bundles the same web app.

## Install and use

### 1. In the browser (no install)

Open <https://jackpenna7-lab.github.io/contrail/>. GitHub Pages is static hosting, so the local API relay is not available there and some feeds may fall back to public relays. Photorealistic 3D Tiles need the local server and your own Cesium ion token (see below).

### 2. Run it locally (recommended)

You need Python 3 and a modern browser with WebGL.

```sh
git clone https://github.com/jackpenna7-lab/contrail.git
cd contrail/docs
python3 serve.py
```

Then open <http://localhost:8787>. Run `serve.py` from the `docs/` folder: that folder holds the built app. `serve.py` relays the few flight-data APIs that browsers block cross-origin, and only allows those hosts.

On an iPhone on the same Wi-Fi, open `http://<your-mac-ip>:8787`, then use Share, Add to Home Screen.

### 3. Optional: photorealistic 3D tiles

Google Photorealistic 3D Tiles need your own Cesium ion access token. Keep it private. `serve.py` reads it from `CESIUM_ION_TOKEN`, `~/Contrail-src/cesium-token.txt` or `~/Library/Application Support/Contrail/cesium-token.txt`, and never sends the token to the page. `cesium-token.txt` is ignored by Git.

```sh
export CESIUM_ION_TOKEN='your-token-here'
cd docs && python3 serve.py
```

### 4. macOS app (Apple silicon)

Needs the Xcode command line tools (`xcode-select --install`).

```sh
cd mac-app && ./build.sh
```

This builds, ad-hoc signs and installs `~/Applications/Contrail.app`.

## Develop

```sh
npm install
npm run build   # bundles src/ into docs/ and mac-app/web/
cd docs && python3 serve.py
```

Edit files in `src/`, run `npm run build`, and reload. The 3D engine and its artwork load only when 3D is opened. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full dev loop and how to send a pull request.

## Project contents

- `src/`: web application source (`main.js` map, list and HUD; `view3d.js` 3D view; `data.js` and `acars.js` live feeds)
- `docs/`: built web app, served by GitHub Pages and by `serve.py`
- `assets/`, `models/`, `mac-app/web/`: bundled 3D and runtime assets
- `tools/`: airport and asset preparation tools
- `mac-app/`: native macOS wrapper

## Data and credits

Aircraft positions: adsb.lol and adsb.fi (ODbL). Routes and aircraft info: adsbdb and hexdb. ACARS: airframes.io. Map: OpenFreeMap, OpenMapTiles, OpenStreetMap. 3D tiles: Google via Cesium ion. Third-party model and asset notices are kept alongside the relevant files.

If Contrail is useful to you, a star helps other people find it.

## License

The code is released under the [MIT License](LICENSE). Bundled third-party assets, such as 3D models and textures, keep their own licenses.
