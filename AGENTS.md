# Lake WA Wind — Project Preferences

Project-specific workflow rules for `lake-wa-wind` (scoped to this repository only):

- **Auto-push to Cloudflare Pages after UX/UI & performance tests pass:** Commit verified changes on `initial-app` and push directly to `origin/initial-app` as soon as unit, UX/UI, and performance tests pass so Cloudflare Pages (`https://lake-wa-wind.pages.dev/`) deploys immediately. The owner can always rollback/revert if needed.
- **Run performance checks alongside UI/UX tests:** After changes, verify both cold and warm-cache load timings (target: warm FCP `< 250 ms`, warm `loadEvent` `< 1,000 ms`), assert zero duplicate `/api/*` or webcam requests in the resource waterfall, and spot-check live edge API TTFB (`curl -s -w`) post-deploy without compromising data quality or freshness.
- **No "windfoil" terminology:** Keep disciplines strictly **Wingfoil** (`5m / 6m / 8m` wings; `Dragonfly 115L` and `Fanatic Bee 125L` are wingfoil-only boards) and **Windsurf** — never add "windfoil" labels, tiles, or recommendations anywhere in the UI.
- **Public repo hygiene:** Never commit private secrets or hardcoded third-party API keys (use Cloudflare Pages secret env vars like `WU_API_KEY` or runtime discovery with edge caching).
