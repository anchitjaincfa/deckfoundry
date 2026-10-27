# Operations and recovery
## Cloud-only workflow
The canonical private source is [anchitjaincfa/deckfoundry](https://github.com/anchitjaincfa/deckfoundry). No checkout, app dependency install, test browser install or build was done on the Mac. Source edits use GitHub APIs. GitHub Actions runs Node24, a disposable PostgreSQL16 service, tests, browser tests and builds. Vercel builds and serves production. Claude CLI review used no-session-persistence and tool-disabled prompts.

Cloud workflows (verification runs automatically on main source pushes and pull requests):
- Cloud bootstrap: resolves exact package pins into package-lock.json remotely. Run only when dependency inputs change.
- Cloud verification: npm ci → strict TypeScript → domain/OCR tests → real PostgreSQL integration tests → migration → production build → Chromium desktop and WebKit390px browser flows. Browser artifacts remain in Actions for7days.
- Production migration: explicit dispatch; owner connection only as MIGRATION_DATABASE_URL repository secret. Applies numbered idempotent forward migrations with advisory lock. Never put owner DSNs in runtime.
- Production API smoke: exact HTTPS base_url input. Proves actual DML connection and denied public CREATE TABLE, checks health, and exercises live quotes/requests/stock/keys through the native API. It does not inspect or render the live UI.
- Expired workspace cleanup: daily10:23UTC and manual dispatch, using the DML runtime secret.

## Runtime and credentials
Vercel project ID: prj_w68qIz79EW2ZGabZTzAaxlNAuHQs. Separate Neon free resource: store_cLDc5WdMfPZ4iURX. The deployed app uses APP_DATABASE_URL for deckfoundry_app, with DML-only public schema grants. Database owner credentials injected by the marketplace integration were removed from the Vercel project. IP_HASH_SALT and CRON_SECRET are encrypted Vercel variables. RUNTIME_DATABASE_URL is a GitHub secret used only for least-privilege smoke/cleanup. Secrets were passed through stdin/process memory and never printed or committed.
If the Neon integration is reconnected or resynchronizes credentials, audit Vercel env and remove injected owner DATABASE_URL/PGPASSWORD/POSTGRES_URL and related values again before deployment. The production smoke must still deny DDL.

## User recovery
Player/merchant access is a random256-bit capability; only SHA256 hashes are stored in the database. The browser keeps the bearer key. Export private backups through Backup & keys; they contain collection/decks and access keys, so keep them private. A lost key with no backup cannot be recovered by email, because identity accounts are not implemented. Rotate keys to revoke previous copies. Saved shop keys are retained in a browser vault so creating another shop does not discard prior access.
Local drafts explicitly show unsaved status. Cloud saves use the draft's persisted base revision; conflicts require Load cloud or explicit Keep local and replace cloud. Export a backup before replacing drafts.

## Inventory integrity
Every inventory-changing write locks the same shop row and bumps revision. CSV import is all-or-nothing and previews a diff. A stale merchant editor gets409 and must reload/discard explicitly. Accepting a request deducts exact quoted SKUs and quantities once. Releasing restores once; accepted SKUs cannot be deleted/remapped. Quotes expire15minutes and are server-repriced on submission; changed quotes require reconfirmation. Requested is not a reservation. Fulfilled, released, cancelled and rejected are terminal.
Sandbox shops expire7days; real shops/player workspaces expire90days idle. Cleanup retains only a redacted expired-player tombstone while accepted requests remain, so a live merchant can release/fulfil without losing stock accounting. Expired credentials stay invalid. Cleanup deletes the tombstone after accepted requests are terminal.

## Deploy and rollback
Deploy only a Git commit with green Cloud verification. Use Vercel deployment API with this project and exact private GitHub repo ID1435248967/commit, or upload that exact Git tree from memory if provider access is unavailable. No local build is needed. Capture returned deployment ID and URL, wait for READY, then Production API smoke against the actual production alias. Do not invent a URL.
Rollback by promoting the prior READY deployment in the Vercel dashboard/API. Database migrations are forward-only: write an explicit corrective migration, never drop production data as a rollback shortcut.
Production health: /api/index?action=health returns ok/database/runtimeRestricted booleans and no credentials.

## Dependencies and limits
Card data snapshot/provenance: data/provenance.json, TCGdex API. Exact-printing catalogue is intentionally curated. Images hotlink TCGdex with no-referrer and fall back to placeholders. No market-price claims. OCR bundles worker/core/English traineddata under versioned /ocr/<version>/ and loads lazily on-device. Synthetic browser test proves plumbing, not real-photo accuracy. No photos leave the browser.
Shopify domains are unverified and strict *.myshopify.com only; numeric variant mapping required. Real external-store stock/payment/shipping behavior is not asserted without a configured merchant pilot. Pull workflow works independently.
No analytics trackers, card uploads, mandatory phone/email, payment collection or notification delivery. Metrics are derived from actual requests. USD only. Format legality is not checked.

## Live UI verification limit
The browser permission system explicitly declined navigation to the deployed UI. No browser retry, alternate browser or workaround was attempted. Desktop/mobile browser evidence is from cloud CI against the app in the runner, before deployment; live verification is API-only. Do not claim production visuals, live embed behavior or production-origin OCR workers were browser-verified.
