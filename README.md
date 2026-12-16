# Lake WA Wind

A mobile-first, installable PWA "one-stop shop" for checking live wind conditions, webcams, and multi-model forecasts on **Lake Washington near Seattle**.

- **Live deployment:** [https://lake-wa-wind.pages.dev/](https://lake-wa-wind.pages.dev/) *(Cloudflare Pages, auto-deployed from branch `initial-app`)*
- **Optional custom domain:** `wind.thomasmanning.dev` *(CNAME → `lake-wa-wind.pages.dev`; main `thomasmanning.dev` site is hosted separately on NearlyFreeSpeech Static)*

---

## 1. User Intent, Preferences & Product Requirements

Distilled from the owner's requirements so any developer or agent can build full context immediately:

### Core Goal
Replace jumping between 6+ separate sites and apps (WSDOT traffic cameras, Kirkland Marina cam, King County buoy pages, Sail Sand Point, Epinomo UW-WRF, and Windy.app models/stations) with a single fast, phone-friendly dashboard that answers **"Is it windy enough to go, what should I rig, and where should I launch?"** in seconds.

### Rider Profile & Personal Quiver
- **Disciplines:** **Wingfoiling** and **Windsurfing** only.
  - **Important:** Do **not** include "windfoil" recommendations, labels, or tiles anywhere in the UI.
- **Calibration:** 185 lb rider, **8 mph** wingfoiling baseline, prefers **slightly larger / powered-up** wings and sails.
- **Wingfoil Quiver (`QUIVER_WINGS`):** `5m`, `6m`, `8m` wings
  - `8m Wing` → light-wind `8–12 mph` baseline lift
  - `6m Wing` → powered daily driver `12–18 mph`
  - `5m Wing` → lit / high-power chop `18+ mph`
- **Windsurfing Quiver (`QUIVER_SAILS` & `QUIVER_BOARDS`):**
  - 16 exact sails (`3.2 Northwave` through `12.0 Warp Formula`) with exact luff, mast (RDM/SDM), and boom specs.
  - 10 exact boards (`Starboard Kode 98L` through `Windsurfer LT`).
  - Defined in [`public/js/wind-engine.js`](public/js/wind-engine.js).

### UX & Feature Requirements
- **Wind speed units:** Default **`mph`** with a one-tap **`mph | kph | kt`** switcher in the top bar (persisted in `localStorage`), converting hero speeds/gusts, map pills & legend, North→South gradient list, forecast charts/tables, buoy stats, and calculator sliders.
- **Now tab:**
  - At-a-glance verdict badge, live sustained wind & **gusts** (falling back to the nearest live on-lake sensor with a source tag if the primary buoy/METAR omits gusts), compass direction arrow, air/water temp, wetsuit guide, 2-column **Wingfoil + Windsurf** gear pick, and **Launch Advisor** by fetch direction.
  - **Lake Washington Wind Map:** Pure-SVG geographic map of Lake Washington, Mercer Island, SR-520, I-90, Lake Union, and Puget Sound showing live station speeds, gusts, color-coded rating tiers, and rotated downwind flow arrows; tapping any marker opens a detail bar with gear pick and source link.
  - **Live Wind Gradient (North → South)** + **Quick Water Check** preview cams.
- **Cams tab:** All 7 live webcams (Kirkland Marina Park Dock, Sail Sand Point Live Cam, and WSDOT `#1192`, `#1489`, `#1090`, `#9584`, `#9990`) with 2-minute auto-refresh, manual cache-busted refresh, and fullscreen lightbox viewer.
- **Forecast tab:**
  - **36-Hour Wind Forecast** time-series chart **at the top**, with shaded horizontal wind-rating bands (`Foilable`, `Prime`, `Lit`, `Nuking`) labeled in a right gutter, vertical `W1`/`W2` window highlight brackets, and **dotted gust curves for all 4 forecast models** (`HRRR`, `ECMWF`, `GFS`, `HRDPS`) alongside solid sustained curves.
  - **Rated Foiling Windows (8+ mph)** directly below the chart with matching `W1`/`W2` badges; tapping a window card jumps the chart cursor to that window's peak hour.
  - **Hourly Model Matrix** (Windy-style color-coded grid), **Sail Sand Point SailFlow Hourly Wind Widget**, and **Epinomo UW-WRF 4km** hour selector + inline embed toggle.
- **Buoy & Gear tab:** King County Buoy stats + 24h chart, interactive **Wing & Windsurf Sizing Calculator**, full **My Quiver & Rigging Specs** reference table (wings, sails, boards), and direct original source links.
- **Themes & Mobile Fit:** Crisp **Daylight** (light) and **Dusk** (dark) themes with zero horizontal overflow on `390×844` mobile viewports.

### Repo & Deployment Workflow
- **Public repo:** `github.com/antigravitywhispers/lake-wa-wind` (no private secrets or hardcoded third-party API keys).
- **Production branch:** `initial-app` (Cloudflare Pages builds and deploys directly on push to `initial-app`).
- **Auto-push after UX/UI tests:** Commit verified work directly on `initial-app` and push to `origin/initial-app` as soon as unit and UX/UI tests pass so Cloudflare Pages updates immediately (rollback/revert can always be done if needed).
- **Commit style:** Direct commits and pushes rather than PRs (unless asked otherwise), committing after every turn that makes changes with a clear description of both *what* changed and *why*.

---

## 2. System Architecture

The app intentionally uses **zero frontend build tools or frameworks** (pure vanilla ES modules, CSS custom properties, and pure SVG charts/maps) paired with **Cloudflare Pages Functions** under `functions/api/` to solve CORS, mixed-content HTTP cameras, and HTML/ArcGIS normalization.

```text
lake-wa-wind/
├── public/                      # Static PWA served by Cloudflare Pages (and dev-server.mjs)
│   ├── index.html               # 4-tab mobile-first shell (Now, Cams, Forecast, Buoy & Gear)
│   ├── ssp-cam.html             # Sandboxed iframe host for Sail Sand Point's webcam.io JS widget
│   ├── manifest.json            # PWA install metadata (Add to Home Screen)
│   ├── icons/icon.svg           # App icon
│   ├── css/styles.css           # Daylight & Dusk themes, responsive grid, map/chart styles
│   └── js/
│       ├── app.js               # State, live/demo fetch orchestration, DOM rendering, events
│       ├── wind-engine.js       # Unit math (mph/kph/kt), wind tiers, 5m/6m/8m wings + 16-sail quiver, primary reading & gust fallback, launch/wetsuit advisors, window finder
│       ├── charts.js            # Pure-SVG multi-model chart (rating bands, W1/W2, all-model dotted gusts), 24h buoy chart, Lake WA geographic wind map
│       └── demo-data.js         # Offline/preview scenarios (?demo=1: southerly, light, nuking)
├── functions/api/               # Cloudflare Pages serverless Edge Functions (/api/*)
│   ├── _lib.js                  # Shared JSON/CORS response helpers, timeout fetch, unit/compass utils
│   ├── buoy.js                  # King County Lake WA buoy (DataScrape.aspx met + water temp profile)
│   ├── ssp.js                   # Sail Sand Point: webcam.io cam + dynamic KWASEATT232 PWS wind + SailFlow forecast embed
│   ├── wsdot.js                 # WSDOT keyless ArcGIS FeatureServer Layer 0 (5 cams) & Layer 1 (SR-520/I-90 wind)
│   ├── stations.js              # NOAA/NWS (KPAE, KRNT, KBFI, KSEA) + NOAA CO-OPS (9447130 Elliott Bay)
│   ├── forecast.js              # Open-Meteo 4-model (HRRR, ECMWF, GFS, HRDPS) wind & gust series
│   └── cam-proxy.js             # Strictly allowlisted HTTPS image proxy (?id=kirkland, ?id=ssp)
├── dev-server.mjs               # Zero-dependency local Node server (port 8788) mirroring Pages Functions
├── tests/wind-engine.test.mjs   # Node built-in test suite (units, quiver, gust fallback, SSP extractor)
├── docs/UX_MANUAL_TEST_GUIDE.md # Repeatable mobile + desktop UX/UI manual test checklist
├── wrangler.toml                # Cloudflare Pages configuration (pages_build_output_dir = "public")
└── package.json                 # npm run dev | npm test | npm run deploy
```

### Upstream Data Flow & Key Technical Details

| Endpoint | Upstream Source | Notes & Known Quirks |
| :--- | :--- | :--- |
| `/api/buoy` | King County `green2.kingcounty.gov/lake-buoy` (`DataScrape.aspx` + `Meteorology.aspx`) | Parses latest wind/gust/temp/24h history + shallowest (`<= 2.5m`) water temp cast. If the buoy omits gusts, `selectPrimaryReading()` falls back to nearby live sensors (`SSP`, `SR-520`, `Elliott Bay`, etc.) and tags the gust source. |
| `/api/ssp` | `sailsandpoint.org/current-conditions/` | SSP embeds **three** distinct widgets: (1) a **SailFlow** forecast table (`spot_id=116695`) routed to `forecastEmbed` on the Forecast tab; (2) a **`webcam.io`** JS widget (`timelapseview_options` + `widget-v1_03.load.js`) probed for `assets1.webcam.io` snapshots (via `/api/cam-proxy?id=ssp`) with fallback to `/ssp-cam.html`; (3) an inline client fetch to Weather.com PWS **`KWASEATT232`**, extracted dynamically at runtime (no key hardcoded in repo) to populate live wind/gust/dir/temp. |
| `/api/wsdot` | Keyless WSDOT ArcGIS `TravelInfoCamerasWeather/FeatureServer` | Queries cameras `1192, 1489, 1090, 9584, 9990` using `objectIds=...&outFields=*` (with MapServer & spatial fallbacks) and bridge weather stations from Layer 1. `CompassDirection === 'B'` is formatted as `"Both Directions"`. |
| `/api/cam-proxy` | Strictly allowlisted `id=kirkland` & `id=ssp` | Proxies Kirkland Marina (`marinacam.kirklandwa.gov/jpg/image.jpg`) and SSP `webcam.io` snapshots server-side with `Referer` headers and HTTPS termination so mobile browsers don't fail on camera TLS/hotlink/cache-buster quirks. Never act as an open proxy. |
| `/api/stations` | NOAA/NWS `api.weather.gov` + NOAA CO-OPS `9447130` | Provides `KPAE`, `KRNT`, `KBFI`, `KSEA`, and Seattle Waterfront (`9447130`) with exact `lat`/`lon` for the Lake WA Wind Map and North→South gradient. |
| `/api/forecast` | Open-Meteo `api.open-meteo.com` | Fetches `wind_speed_10m`, `wind_gusts_10m`, `wind_direction_10m`, temp, precip, and cloud cover for **HRRR 3km** (`gfs_hrrr`), **ECMWF 9km** (`ecmwf_ifs`), **GFS Global** (`gfs_global`), and **HRDPS 2.5km** (`gem_hrdps_continental`) across `north`, `central`, and `south` Lake Washington spots. |

---

## 3. Local Development & Verification

```bash
# 1. Run unit tests (Node 22 built-in test runner)
npm test

# 2. Start local dev server (serves public/ and runs functions/api/* live)
npm run dev
# Open http://localhost:8788 (live feeds) or http://localhost:8788/?demo=1 (offline scenarios)

# 3. Optional: run under Cloudflare Wrangler
npm run dev:wrangler
```

### Quick Context Checklist for Agents Taking Over Locally
When continuing UX/UI verification on a laptop with full outbound network access:
1. Run `npm test` and confirm all tests pass.
2. Verify **live production** (`https://lake-wa-wind.pages.dev/`) or local live `npm run dev` (`http://localhost:8788/`) in a mobile (`390×844`) and desktop (`1280×800`) browser:
   - **Cams tab:** Confirm Kirkland Marina Park Dock, **Sail Sand Point Live Cam** (`webcam.io` snapshot or `/ssp-cam.html` widget), and all 5 WSDOT bridge cams load cleanly.
   - **Now tab:** Confirm live sustained wind & gusts render on the hero card (including SSP `KWASEATT232`), Lake Washington Wind Map pills have zero overlaps with real WSDOT/NOAA stations, and tapping `mph | kph | kt` converts all readings.
   - **Forecast tab:** Confirm the 36-hour chart is at the top with shaded rating bands, `W1`/`W2` window highlights, all-model dotted gust curves, and the embedded Sail Sand Point SailFlow widget below the matrix.
   - **Gear:** Confirm **Wingfoil (`5m / 6m / 8m`)** and **Windsurf** tiles appear with zero "windfoil" text anywhere.
3. See [`docs/UX_MANUAL_TEST_GUIDE.md`](docs/UX_MANUAL_TEST_GUIDE.md) for the full step-by-step manual & visual test guide.

---

## 4. Deploying to Cloudflare Pages

Connected via GitHub (`antigravitywhispers/lake-wa-wind`):
- **Production branch:** `initial-app`
- **Framework preset:** `None`
- **Build command:** *(empty)*
- **Build output directory:** `public`
- Pushing to `initial-app` automatically deploys both `public/` and `functions/api/*.js` to `https://lake-wa-wind.pages.dev/` (~15 seconds).

```bash
# Deploy directly from CLI if needed:
npx wrangler login
npm run deploy
```

### Installing on Your Phone
- **iOS (Safari):** Open `https://lake-wa-wind.pages.dev/` → **Share** → **Add to Home Screen**.
- **Android (Chrome):** Open `https://lake-wa-wind.pages.dev/` → menu (`⋮`) → **Add to Home screen** / **Install app**.

---

## 5. Data Attribution
- Traffic cameras & floating bridge weather sensors courtesy of **WSDOT** (`data.wsdot.wa.gov`).
- Marina webcam courtesy of **City of Kirkland**.
- Lake Washington profiling buoy telemetry courtesy of **King County** (`green2.kingcounty.gov/lake-buoy`).
- Shoreline conditions, SailFlow forecast widget & `webcam.io` camera courtesy of **Sail Sand Point**.
- Area weather observations from **NOAA / National Weather Service** and **NOAA CO-OPS**.
- Multi-model numerical weather forecasts by **Open-Meteo.com** (CC BY 4.0) and **Epinomo UW-WRF 4km**.
