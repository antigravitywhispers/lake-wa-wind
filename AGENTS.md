# Lake WA Wind — Project Preferences

Project-specific workflow rules for `lake-wa-wind` (scoped to this repository only):

- **Auto-push to Cloudflare Pages after UX/UI tests pass:** Commit verified changes on `initial-app` and push directly to `origin/initial-app` as soon as unit and UX/UI tests pass so Cloudflare Pages (`https://lake-wa-wind.pages.dev/`) deploys immediately. The owner can always rollback/revert if needed.
- **No "windfoil" terminology:** Keep disciplines strictly **Wingfoil** (`5m / 6m / 8m` wings) and **Windsurf** — never add "windfoil" labels, tiles, or recommendations anywhere in the UI.
- **Public repo hygiene:** Never commit private secrets or hardcoded third-party API keys (extract runtime endpoints dynamically where needed).
