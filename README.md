# Mohamed Mady, Portfolio

Static site (Vite, vanilla JS) with a live three.js model, deployed on Vercel.

- `src/church/model.js` builds the procedural St. Bartholomäi model (≈15k parts). The browser
  scene (`src/js/scene.js`) and the Blender renders both read it, so they always match.
- `art/blender/render.py` renders the dusk poster and the exploded drawing headless:
  `./art/blender/render_all.sh` (Blender 5.2, Cycles on Metal; one Blender at a time).
- `art/images/prep.py` turns the portfolio PDF into web images, line drawings and book pages:
  `~/craft-suite/.venv/bin/python -I art/images/prep.py "<Portfolio.pdf>"`.
- `art/logo/` holds the monogram, redrawn in VectorCraft (`calls.json` is the exact session).
- CV and portfolio PDFs in `public/docs/` are written by `../bewerbung/build.py`.

```
npm install
npm run dev        # local
npm run build      # dist/
node scripts/shots.mjs http://localhost:4173/ /tmp/shots 1440 900   # screenshots (CHROME=path optional)
```

Deploy: `vercel deploy --prod --token "$(security find-generic-password -a "$USER" -s vercel-token -w)"`
The token lives in the macOS Keychain, never in this repo.
