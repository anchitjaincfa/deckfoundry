# DeckFoundry — implementation plan
Date: 2026-10-26. Source: latest IdeaBrowser email, “A sales agent for card gaming shops”, received 13:54 UTC. [IdeaBrowser source](https://www.ideabrowser.com/emails/2026-10-26).

## Product and outcome
A player identifies owned Pokémon cards, selects/imports a 60-card deck, sees exactly what is missing, and obtains the missing singles from a shop. A shop embeds availability on its website, imports stock, receives actionable pull requests and manages stock safely. The primary proof is the complete player → shop request → acceptance → stock deduction → fulfil/release loop. The first edition is a working full-stack product with fictional starter prices, not a claim of connected real merchant stock.

## Audiences and journeys
Player: explore curated example decks; open a workbench; select exact printing requirements; search owned cards or scan a photo; confirm every recognition; adjust quantities; paste a PTCG Live deck; resolve unknown lines; edit, save and export decks; view owned/missing counts; filter acceptable condition; set a budget; receive a per-card shortage report; submit a pull request; track/cancel it and recover the private workspace with an exported key.
Merchant: create an isolated shop (sandbox by default); set name/accent; browse/edit inventory; validate/import/export CSV; review requests with pickup code and optional handle; accept/reject; fulfil/release; see real counts derived from requests; copy a public storefront URL and read-only iframe embed. Real-shop configuration may select Shopify cart permalinks using explicit variant mappings; Shopify and pull requests are exclusive modes.
Visitor: browse public inventory/embedded deck availability without authentication; no private holdings or keys in URLs.

## Scope delivered
- Responsive player dashboard with chosen deck, 42/60 starter ownership illustration, progress, inventory-aware plan, stock and budget shortages, exact card imagery and accessible controls.
- Collection quantities by exact printing, manual catalogue and collector-number search, experimental on-device OCR with image preview and explicit confirmation, rejected-file handling and worker cleanup.
- Curated deck library, player deck CRUD, import diagnostics with line numbers, editing, canonical text export, unresolved lines retained, JSON data/key backup and restore.
- Pure gap calculation on the client. Exact printing by default; optional basic Energy equivalents only. Same-name cards never silently substitute.
- Deck construction checks: exactly60, four per copy-name key except basic Energy, Basic Pokémon present, one ACE SPEC and one Radiant. Format legality remains unchecked and explicitly labelled.
- Deterministic cheapest-unit-first stock selection, integer cents, condition floor (NM/LP/MP), EN inventory, budget cap, stable ties, no duplicate stock spending, per-card shortages.
- Database-backed capability workspaces and shops; optimistic versioned saves; server-controlled quotes and requests; merchant queue; atomic stock acceptance and release; pickup codes and request history.
- Inventory CSV validation, per-row errors, duplicate/unknown SKU diagnostics and valid export. No partial bad import. Merchant branding and stock timestamps.
- Read-only public embed; no private state dependence in third-party storage. No messaging/auth integration required.
- Request-derived metrics. No invented revenue, customers, conversion rates or OCR accuracy.
- Recovery key export and rotation; server-enforced expiry, quotas/rate limits; personal holding data excluded from merchant requests.
- Cloud repository, lockfile, CI, real PostgreSQL tests, browser tests/artifacts, production deployment, operational documentation and rollback route.

## Explicit boundaries
No actual payments are collected. Starter inventory/prices are fictional and merchant demo shops expire after7days. Pull requests do not reserve stock until a merchant accepts. Shopify integration is a strict, optional cart-permalink adapter; real-store end-to-end verification requires an actual configured store and is not implied by URL-builder tests. Domain ownership is unverified. OCR uses actual Tesseract inference but is experimental, without a real photo benchmark; collector-number/manual search remains first-class. No LLM card substitutions or tournament-legality claims. No email/restock notification delivery, identity accounts, currency conversion, or other TCG support in this edition. Those are expansion milestones below.

## Architecture and contracts
React/TypeScript/Vite frontend; plain CSS visual system; shared zod contracts and pure domain engine; one Vercel Node API router; pg Pool(max1) for interactive transactions; separate Neon PostgreSQL resource. See CONTRACT.md for exact types/signatures/actions. Prices are integer cents, quantities integers. Catalog card identity, deck copy-name rules and basic-Energy equivalence are distinct. TCGdex provides a curated snapshot with provenance and externally hosted images; all seed references verified, no live dependency for calculations.
Client computeGap sees collection; server priceWants receives only missing-card demands. Merchant request views contain no playerId or holdings/gaps. Token hashes, not bearer values, are persisted. Player and merchant credentials have separate prefixes and scopes. Keys remain out of query strings and server logs.
Single shop-row locking plus revision CAS protects JSONB inventory. EVERY inventory-changing transaction increments revision. Old editor saves fail409 after acceptance; they cannot resurrect sold stock. Quotes expire15minutes and store their input and quoted SKU prices. Submission recomputes and rejects changed plans with a typed diff. Acceptance deducts original quoted SKUs and quantities at quoted prices atomically; any shortfall rolls back. Release restores once; accepted SKUs cannot be deleted.

## Detailed state and integrity rules
Player and real shops expire90days idle; sandboxes7days. Expired resources fail reads and writes; scheduled cleanup removes expired rows. Quote creation and workspace creation have hard payload/resource caps and durable rate counters. At most3 open requests per player/shop and200 per shop. Idempotency keys are bound to actor/shop/body; same retry returns original, different body422. Request state machine: player requested→cancelled; merchant requested→accepted/rejected and accepted→fulfilled/released. Other transitions fail. Terminal states never deduct/restore twice. Quote creation requires player capability; embeds calculate transient estimates locally.
No payment or credit card data, no mandatory email/phone. Optional handle max40characters with pickup code. Photos stay in the browser and are not uploaded or persisted. Bound MIME, size and decoded pixels. Strict CSP/no HTML injection/no CORS. Only public embed routes allow framing; embed has no authenticated mutating actions. Shopify host and numeric variant mappings validated; no arbitrary server URL fetching. Data exports escape spreadsheet formula values.

## Work stages and Claude review gates
0. Discover exact email and available credentials. Four actual Claude debate rounds, retain rationale and amendments. Feasibility proof: provision/attach isolated Neon database and query it, before coding.
1. Freeze schemas/contracts, test fixtures, architecture decisions, cloud-only scaffold and pinned packages. Initial GitHub Actions bootstrap creates lockfile remotely. Claude reviews the foundation.
2. Parallel tracks after contract freeze: domain/catalog/parser/rules/quote engine; API/database/stock/security; merchant console and actual scanner; root owns player UI, styling, client persistence and integration. Separate branches; cloud Git API commits; no local checkout or dependencies. Every track obtains actual Claude review, fixes findings, records evidence.
3. Integrate sequentially; run typecheck, pure tests, real Postgres service tests, build and browser desktop/mobile flows. Resolve schema/value seams, refresh/stale conflicts, empty/error/recovery states.
4. Production migration using owner/migrator only in GitHub secret. Runtime DML-only database role; remove owner DSNs/passwords from Vercel env. Smoke assert runtime cannot CREATE TABLE.
5. Deploy exact tested Git commit to Vercel. Cloud production health/API/UI smoke and screenshots. Claude final diff and evidence review. Deliver real returned URLs and private repository, precise limitations, and operational guide.

## Acceptance matrix
F1: first curated60-card deck with42owned→18missing; duplicate line ownership conserved; no same-name auto substitutions.
F2: PTCG Live canonical round-trip; CRLF/headers/alias mapping; duplicate warning; unknown set/card diagnostic line; unresolved cannot purchase.
F3:59/61, fifth copy, twoACE/radiant, zero Basic fail;20basicEnergy passes; Professor Research copy-key variants combine.
F4: deterministic cents allocation and condition rank; budget0/free units; tie order; SKU capacity conserved across wants; per-card shortfalls sum to aggregates; total=sum(qty×cents).
F5: A/B and role isolation, wrong/rotated key invalid, expiry and quotas.
F6: concurrent last-copy accepts→one; release twice→one restore; stale shop editor after accept409; idempotency replay same, changed body422.
F7: quote stale stock/price409, explicit fresh quote; merchant sees no holdings; quote owner verified.
F8: CSV diagnostics for malformed headers/quoted/fractional/negative/unknown/duplicate; no partial invalid import; safe export.
F9: bundled OCR worker/WASM/language; real pipeline synthetic proof only; image bounds; mandatory confirmation; manual path.
F10: cloud typecheck/unit/realDB/build and desktop/mobile Playwright; accessibility severe issues fixed; screenshots retained cloud; CSP and embed headers; no client secrets.
F11: production migration/least-privilege, health check, real API lifecycle and UI browser smoke against literal returned Vercel URL.
No passing claim without recorded command/run evidence.

## Expansion roadmap
A. Real merchant pilot: validate Shopify mapping and live cart end-to-end, inventory sync/webhooks with provider auth, inventory reconciliation, taxes/shipping delegated to shop, multi-store operations, staff roles and account sign-in.
B. Catalogue scale: full snapshot refresh pipeline with explicit provenance/alias diff, maintained legalities and reprint mappings from authoritative sources, card-photo corpus and measured OCR accuracy/latency, multi-photo batch scan.
C. Player features: collection condition/language variants, multiple named binders, shared public decks opt-in, substitution explanations from verified equivalence, restock subscriptions with confirmed email.
D. Business: subscription billing, verified storefront domains, conversion attribution with consent, audit trails/retention tools, custom branding, geographic currency/tax formats.
E. Other games: game-specific rule engines for Magic/Yu-Gi-Oh, independently verified.
Each expansion requires its own contract, external credential readiness, and acceptance tests; none silently appears as a working integration.
