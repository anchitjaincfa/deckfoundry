# DeckFoundry
A working Pokémon card-shop deck completion app inspired by IdeaBrowser’s **“A sales agent for card gaming shops”** email of October26,2026.

- [Open the deployed UI](https://deckfoundry-virid.vercel.app)
- [Open the read-only embed](https://deckfoundry-virid.vercel.app/embed)
- [Detailed project plan](docs/PLAN.md)
- [Four-round Claude planning debate](docs/reviews/PLANNING.md)
- [Release evidence and limits](docs/RELEASE.md)
- [Operations and recovery](docs/OPERATIONS.md)

## Try the complete workflow
1. The workbench starts with an **example** 60-card deck and42 owned cards. These are sample holdings, not your actual collection.
2. Open My collection and adjust quantities. Identify cards manually, by collector number, or with the experimental on-device photo reader. Every recognition needs confirmation.
3. Import a PTCG Live list or edit a saved deck. Unknown cards are retained as diagnostics; unresolved/invalid lists cannot request singles.
4. Set an acceptable condition and optional budget. The plan distinguishes stock shortages from budget exclusions and uses cheapest eligible singles first.
5. Review singles and confirm a pull request. From the example shop this creates your own isolated sandbox; other visitors cannot change it.
6. Open Shop console → Pull requests. Accept to deduct stock, then fulfil or release. Closed requests appear under All history. My requests tracks pickup codes and lets a player cancel a pending request.
7. Use Save workspace for cloud persistence. Export a private backup through Backup & keys. A lost access key without a backup cannot be recovered by email.

## Included
- Collection/deck management, import diagnostics and canonical exports.
- Exact-printing matching; optional basic-Energy equivalents only.
- Basic deck construction checks and deterministic budget/condition/stock pricing.
- Persistent server quotes, stale-price reconfirmation, idempotent requests and atomic hold/release accounting.
- Merchant inventory editing, validated CSV imports/exports, branding, request-derived metrics and public embeds.
- Separate player/merchant capability keys, rotation, revision conflicts, expiry/cleanup and DML-only production database access.
- Optional Shopify cart-permalink mode on non-sandbox shops with explicit variant mapping; domains are unverified.

## Scope and verification
The curated catalogue contains34 verified printings and3 example decks. Starter collection, stock and USD prices are fictional. Format legality is not checked. OCR is experimental and has no real-photo accuracy benchmark. The synthetic cloud-browser test verifies inference plumbing and confirmation behavior. No actual payments or notification delivery are implemented; no live Shopify-store end-to-end claim is made.

Source, dependency installation, tests and builds stayed in GitHub/Vercel. No local project checkout, node_modules or build output was created.

[Cloud verification](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40453853943):35 domain/scanner tests,20 PostgreSQL tests,8 browser cases total across desktop Chromium and390px mobile WebKit, plus TypeScript/nativeNodeESM/build/least-privilege gates.

[Production API smoke](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40454388311):actual live request/stock/access-key lifecycle passed without a protection bypass. Manual live UI inspection was blocked by a browser permission denial; production visuals and production-origin OCR loading were not browser-verified.

Card data/images: [TCGdex](https://tcgdex.dev), with provenance in data/provenance.json. Independent project, not affiliated with Pokémon, Nintendo, Creatures or GAME FREAK.
