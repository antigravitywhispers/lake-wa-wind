# Lake WA Wind — Repeatable UX Manual Test Guide

Use this checklist to verify a production deployment (`https://lake-wa-wind.pages.dev` or `https://wind.thomasmanning.dev`) or a local/deterministic preview (`http://localhost:8788/?demo=1`) after any code change, Cloudflare Pages deploy, or upstream data-source change.

---

## Pre-Test Setup

1. **Automated Unit Baseline**
   - Run `npm test` in the repository root.
   - **Expected:** All tests in `tests/wind-engine.test.mjs` pass (unit conversions, 8 mph baseline classification, 16-sail / 10-board quiver sizing, launch fetch logic, and multi-model window detection).
2. **Test Viewports**
   - **Mobile (Primary):** `390×844` (iPhone portrait) — test both Safari/Chrome mobile or DevTools device toolbar.
   - **Desktop:** `1280×800` (laptop/desktop).
3. **Browser DevTools Open**
   - Watch the **Console** tab (must have **0 uncaught JS errors**) and **Network** tab (in production, `/api/buoy`, `/api/ssp`, `/api/wsdot`, `/api/stations`, and `/api/forecast` should return HTTP `200`).

---

## Test Suite 1 — Live Edge API Smoke Check (Production Only)

Open each endpoint directly (or inspect in DevTools Network tab) on `https://lake-wa-wind.pages.dev`:

| Endpoint | Expected Result |
| --- | --- |
| `/api/buoy` | `ok: true`, non-null `latest.windMph` (when buoy is active), `history24h` array, `waterTempF` (if profile cast available). |
| `/api/ssp` | `ok: true`, numeric `windMph`, `gustMph`, `airTempF`, and `webcam.url` populated. |
| `/api/wsdot` | `ok: true`, `cameras` has 5 entries (`1192`, `1489`, `1090`, `9584`, `9990`) with live `images.wsdot.wa.gov` URLs; `weatherStations` lists nearby SR-520 / I-90 sensors. |
| `/api/stations` | `ok: true`, `stations` includes `KPAE`, `KRNT`, `KBFI`, `KSEA`, and `NOAA-9447130` sorted North → South. |
| `/api/forecast?spot=central` | `ok: true`, `models` includes `HRRR 3km`, `ECMWF 9km`, `GFS Global`, and `HRDPS 2.5km` with hourly `windMph`, `gustMph`, `dirDeg`. |

---

## Test Suite 2 — Mobile (`390×844`) Core UX Flows

### Flow 2.1: Initial Load, Hero Verdict & Quiver Sizing (`Now` Tab)
1. Open the app at `390×844` (use `?demo=1` for deterministic baseline values, or live URL for real-time check).
2. **Verify immediately (no extra clicks required):**
   - Header shows green dot `Live · <time>` (production) or amber dot `Preview Mode` (`?demo=1`).
   - Hero verdict badge is populated (never stuck on `Checking…`).
   - Wind speed, gusts, compass bearing (`SSW 192°`, rotated arrow), air temp, lake water temp, and wetsuit hint render cleanly.
   - **3 Quiver Gear Tiles** display exact sail names + rigging specs + board picks:
     - In `?demo=1` (`Southerly 14 mph`): Windfoil `6.3 Goya` (`Luff 457 · Mast 430 RDM · Boom 179`), Windsurf Fin `8.0 Maui` (`Luff 487 · Mast 460 SDM · Boom 208`), Wingfoil `5.5 – 6.0 m²` (`Board: JP Xcite 145L / Shark 130L`).
   - **Launch Advisor** matches fetch direction (`Southerly Fetch` → `Magnuson South Point · Newcastle Beach · Kirkland Marina`).
   - Zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).

### Flow 2.2: Unit Toggle (`mph` ↔ `kt`) & Persistence
1. Tap **`kt`** in the top-right header toggle.
2. **Verify:** Hero speed, gusts, station badges, forecast chart/matrix, buoy stats, and gear calculator all convert (`13.8 mph` → `12.0 kt`).
3. Reload the page (`F5` / pull-to-refresh).
4. **Verify:** `kt` remains active from `localStorage` immediately on boot (including initial hero unit label).
5. Tap **`mph`** to restore default units.

### Flow 2.3: Wind Regime Scenarios (`?demo=1` Deterministic Check)
1. Tap **`Light 5 mph`**:
   - **Verify:** Verdict switches to `Below 8 mph Baseline`, Windfoil shows `Wait (< 8 mph)`, Windsurf Fin shows `Windsurfer LT`, and Launch Advisor switches to `Northerly Fetch` (`Sail Sand Point · Waverly Park · O.O. Denny`).
2. Tap **`Nuking 22 mph`**:
   - **Verify:** Verdict switches to `Nuking / Storm Wind`, Windfoil shows `4.7 Neil Pryde`, Windsurf Fin shows `5.6 Sailworks Syncro`, Wingfoil shows `3.8 – 4.2 m²`, Board shows `Starboard Kode 98L / Dragonfly 115L`.
3. Tap **`Southerly 14 mph`** to return to baseline.

### Flow 2.4: North → South Wind Gradient & Quick Cam CTA
1. Scroll to **Live Wind Gradient (North → South)** on the `Now` tab.
2. **Verify:** Stations are ordered North (`Paine Field`) → South (`Sea-Tac`), on-lake stations show the `ON-LAKE` badge, wind direction arrows point downwind, and no station name or wind badge clips on `390px`.
3. Scroll to **Quick Water Check** and tap **`All 7 Cams →`**.
4. **Verify:** App switches directly to the **Webcams** tab and scrolls to top.

### Flow 2.5: Webcams Tab & Fullscreen Lightbox
1. On **Cams**, verify all **7 cameras** render: Kirkland Marina Park Dock, Sail Sand Point Live Cam, and WSDOT `#1192`, `#1489`, `#1090`, `#9584`, `#9990`.
2. In production, verify live JPEGs load (no broken image icons); when offline/blocked, verify clean dark fallback cards appear with working `Source ↗` links.
3. Tap **`Auto-refresh 2m`** twice to verify active pill toggle state.
4. Tap **`Refresh Frames`** and verify the `Frames stamped <time>` subtitle updates and appends a fresh `?t=` cache-buster.
5. Tap the image area of **Kirkland Marina Park Dock** to open the **Fullscreen Lightbox** (`#camLightbox`):
   - **Verify:** Modal opens full screen with camera title, direction subtitle, and all 4 bottom buttons (`← Prev`, `Refresh`, `Source ↗`, `Next →`) cleanly visible.
   - If the frame fails to load offline, verify a clean fallback box appears instead of a raw broken-image icon.
   - Tap **`Next →`** (advances to WSDOT `#1192`), **`← Prev`** (returns to Kirkland Marina), and **`Refresh`**.
   - Press **`Escape`** (or tap **`Close ✕`**) and verify the modal closes cleanly.

### Flow 2.6: Forecast Tab (Spots, Chart, Matrix & Epinomo)
1. Tap **Forecast** in the bottom navigation bar.
2. Tap **`North (Magnuson / SSP)`** → **`South (I-90 / Renton)`** → **`Central (520 / Kirkland)`**:
   - **Verify:** Pills stay single-line (`nowrap`) in a smooth horizontal strip and (in production) trigger `/api/forecast?spot=<key>`.
3. Inspect the **Foiling Windows** card and **36-Hour Model Comparison** SVG chart:
   - **Verify:** Top-left unit label (`mph`/`kt`) does **not** overlap the highest y-axis tick; dashed `8 mph foil baseline` line is clearly legible; all 4 model curves (`HRRR`, `ECMWF`, `GFS`, `HRDPS`) + gusts appear.
4. Tap a column in the SVG chart, then scroll horizontally and tap a different hour column in the **Hourly Model Matrix**:
   - **Verify:** Active column border highlights and the selected-hour bar updates with consensus wind speed, gusts, direction, and matching quiver sail/wing pick.
5. In the **Epinomo · UW-WRF 4km** card:
   - Tap `10:00`, `14:00`, `18:00` and verify `Open Epinomo UW-WRF (<hour>) ↗` updates both button label and `href` (`?hour=<N>&model=uw-wrf-4km&view=pictures`).
   - Tap **`Toggle Inline Embed`** to verify the iframe panel expands and collapses cleanly.

### Flow 2.7: Buoy & Gear Tab (Buoy Chart, Calculator, Quiver Cheat Sheet & Links)
1. Tap **Buoy & Gear** in the bottom navigation bar.
2. **Verify:** Header `King County ↗` button stays on a single line; 4 buoy stat tiles render in a 2×2 grid; 24-hour buoy SVG chart renders without overlapping unit/tick labels.
3. Test the **Sail & Wing Sizing Calculator**:
   - Drag **Sustained Wind** to **`9` mph** (`+0` gust spread) → verify `8.0 Maui` (foil) & `12.0 Warp / 9.0 Retro` (fin).
   - Drag **Sustained Wind** to **`26` mph** (`+4` gust spread) → verify `4.7 Neil Pryde` (foil), `5.6 Sailworks Syncro` (fin), `Starboard Kode 98L`.
   - Drag **Gust Spread** to **`+10` mph** → verify `Gusty (+10 mph spread)` rigging guidance appears in the note.
4. Inspect **My Quiver & Rigging Specs**:
   - **Verify:** All 16 sails (`3.2 Northwave` → `12.0 Warp Formula`) with Luff / Mast / Boom columns and all 10 boards render cleanly inside the horizontal scroll container with zero page-level overflow.
5. Inspect **Original Source Links**:
   - **Verify:** All 10 upstream resource links render and open in a new tab (`target="_blank"`).

---

## Test Suite 3 — Theme Persistence, Desktop Layout & PWA Check

1. **Dusk / Dark Mode (`#themeBtn`)**
   - Tap the moon icon in the top bar → verify `data-theme="dark"` activates with crisp high contrast across cards, SVG axes, wind badges, and tables.
   - Reload page → verify dark theme persists via `localStorage`. Toggle back to Daylight mode.
2. **Desktop Viewport (`1280×800`)**
   - Resize to `1280×800`.
   - **Verify:** Top segmented desktop nav (`Now`, `Webcams`, `Forecast`, `Buoy & Gear`) is visible; mobile bottom tab bar is hidden; `Webcams` uses a 3-column grid; `Buoy & Gear` uses 4-column stat tiles; zero horizontal overflow.
3. **Mobile Home Screen PWA (On Phone)**
   - iOS Safari → Share → **Add to Home Screen** (or Android Chrome → **Install app**).
   - Launch from Home Screen icon and verify standalone full-screen framing with safe-area bottom padding on the mobile tab bar.
