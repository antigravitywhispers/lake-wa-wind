# Lake WA Wind

A mobile-first, installable PWA one-stop shop for checking Lake Washington wind conditions near Seattle, tuned for **wingfoiling & windsurfing** (185 lb rider, 8 mph foiling baseline, powered-up sail/wing bias, default **mph** with one-tap **kt** toggle).

## What's Integrated

- **At-a-Glance Foiling Verdict & Sail/Wing Recommender** (`public/js/wind-engine.js`):
  - Computes effective wind (sustained + gust energy) anchored to an **8 mph foiling baseline**.
  - Recommends **Windfoil Sail (m²)**, **Wingfoil Wing (m²)**, and **Windsurf Fin (m²)** sizes calibrated for 185 lbs with a powered-up bias.
  - Suggests Lake Washington launch spots by fetch direction (e.g., Magnuson South Point / Newcastle for Southerlies vs. Sail Sand Point / Waverly / Kirkland for Northerlies) and wetsuit thickness from the King County buoy surface water temperature.
- **Live North → South Wind Gradient**:
  - **King County Lake Washington Buoy** (`/api/buoy` proxy parsing `DataScrape.aspx` + `Meteorology.aspx?Buoy=Washington` + surface water temp profile + 24h wind history chart)
  - **Sail Sand Point** (`/api/ssp` proxy scraping live Temp / Wind / Gusts + auto-discovering the live webcam embed URL)
  - **WSDOT Floating Bridge Sensors** (`/api/wsdot` querying WSDOT ArcGIS FeatureServer Layer 1 for SR-520 & I-90 bridge weather stations)
  - **NOAA / NWS & CO-OPS Area Stations** (`/api/stations` aggregating `KPAE`, `KRNT`, `KBFI`, `KSEA`, and Seattle Waterfront `9447130`)
- **All 7 Lake Washington Webcams**:
  - WSDOT cameras `#1192`, `#1489`, `#1090`, `#9584`, `#9990` (resolved live via WSDOT ArcGIS FeatureServer Layer 0)
  - **Kirkland Marina Park Dock Camera** (`marinacam.kirklandwa.gov/jpg/image.jpg`)
  - **Sail Sand Point Live Cam**
  - Includes cache-busting refresh, 2-minute auto-refresh toggle, and fullscreen lightbox navigation.
- **Multi-Model Forecast & Epinomo UW-WRF 4km**:
  - `/api/forecast` aggregates **HRRR 3km**, **ECMWF IFS 9km**, **GFS Global**, and **CMC HRDPS 2.5km** via Open-Meteo for North (Magnuson/SSP), Central (520/Kirkland), and South (I-90/Renton) Lake Washington.
  - Highlights upcoming **8+ mph foiling windows**, renders an interactive 36-hour SVG chart + Windy-style comparison matrix, and includes an **Epinomo UW-WRF 4km** hour picker + inline embed toggle.

## Local Development

```bash
# Run zero-dependency local dev server (serves public/ and executes functions/api/*)
npm run dev
# Open http://localhost:8788 (append ?demo=1 to test sample wind scenarios)

# Run unit tests for wind conversions, 8 mph baseline & sail/wing sizing
npm test

# Or run with Cloudflare Wrangler locally
npm run dev:wrangler
```

## Deploying to Cloudflare Pages (`wind.thomasmanning.dev`)

### Option 1: GitHub Integration (Recommended — auto-deploys on push)
1. Push this directory (`lake-wa-wind`) to a GitHub repository (e.g., `github.com/antigravitywhispers/lake-wa-wind`).
2. In the **Cloudflare Dashboard** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**:
   - **Framework preset**: `None`
   - **Build command**: *(leave empty)*
   - **Build output directory**: `public`
   - Cloudflare automatically detects and deploys every file in `functions/api/*.js` as serverless Edge Functions.
3. Attach your custom subdomain:
   - Open your Pages project → **Custom domains** → **Set up a custom domain** → enter `wind.thomasmanning.dev`.
   - If `thomasmanning.dev` DNS is managed in Cloudflare, the `CNAME` record (`wind` → `lake-wa-wind.pages.dev`) is created automatically.
   - If your DNS is elsewhere (e.g., Google Domains / Squarespace / Route53 / Namecheap), add a `CNAME` record for `wind` pointing to `lake-wa-wind.pages.dev`.

### Option 2: Direct CLI Deploy via Wrangler
```bash
npx wrangler login
npm run deploy
```

## Installing on Your Phone (Home Screen App)

- **iOS (Safari)**: Open `https://wind.thomasmanning.dev`, tap **Share** → **Add to Home Screen**.
- **Android (Chrome)**: Open `https://wind.thomasmanning.dev`, tap the menu (`⋮`) → **Add to Home screen** / **Install app**.

## Data Attribution
- Traffic cameras & bridge weather sensors courtesy of **WSDOT** (`data.wsdot.wa.gov`).
- Marina webcam courtesy of **City of Kirkland**.
- Lake Washington profiling buoy telemetry courtesy of **King County** (`green2.kingcounty.gov/lake-buoy`).
- Shoreline conditions & webcam courtesy of **Sail Sand Point**.
- Weather observations from **NOAA / National Weather Service**.
- Multi-model numerical weather forecasts by **Open-Meteo.com** (CC BY 4.0) and **Epinomo UW-WRF 4km**.
