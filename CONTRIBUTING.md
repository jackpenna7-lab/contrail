# Contributing to Contrail

Thanks for helping. Bug reports, small fixes, docs and new ideas are all welcome.

## Setup

You need Node.js 18 or newer, Python 3 and a browser with WebGL.

```sh
git clone https://github.com/<you>/contrail.git
cd contrail
npm install
```

Optional: set `CESIUM_ION_TOKEN` to your own Cesium ion token to get Google Photorealistic 3D Tiles in the 3D view. Never commit a token. `cesium-token.txt` is already in `.gitignore`.

## Dev loop

1. Edit the source in `src/`:
   - `main.js`: 2D map, flight list, flight card and HUD (MapLibre)
   - `view3d.js`: 3D view (three.js and 3d-tiles-renderer)
   - `data.js`, `acars.js`: live traffic and ACARS feeds
   - `app.css`, `body.html`: styles and markup
2. Rebuild: `npm run build`. This writes the bundled app to `docs/` (GitHub Pages) and `mac-app/web/` (the Mac app).
3. Serve and test: `cd docs && python3 serve.py`, then open <http://localhost:8787>.
4. Check the browser console for errors, and try both 2D and 3D if you touched shared code.

Commit the rebuilt `docs/` and `mac-app/web/` files together with your `src/` change so the hosted site stays in sync.

Useful URL options while testing: `#sel=auto` selects a cruising flight, and `#sel=auto&3d=1` also opens it in 3D.

## Sending a pull request

1. Look for an open issue, or open one first for anything large, so we can agree on the approach.
2. Fork the repo and create a branch: `git checkout -b fix/short-name`.
3. Keep the change focused: one fix or feature per pull request.
4. Rebuild with `npm run build` and test locally.
5. Open the pull request and fill in the template: what changed, why, and how you tested it. Screenshots help for anything visual.

## Ground rules

- Real data only. Contrail shows live traffic, and anything that is not real (demo traffic, cinematic ocean, weather presets) must stay clearly labeled.
- Never commit tokens, keys or cached Google tiles.
- Third-party models and assets need a compatible license, with the notice kept next to the file.
- Be kind in issues and reviews.

## Good first issues

Issues labeled [good first issue](https://github.com/jackpenna7-lab/contrail/labels/good%20first%20issue) are scoped for newcomers. Comment on one to claim it.
