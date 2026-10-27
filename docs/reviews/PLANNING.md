# Claude planning debates

Four real Claude Code invocations, no tools and no simulated reviewer. Original proposals and each review/reply informed the next round. Local CLI used without session persistence; no application files or dependencies on Mac.

## Initial proposal
PROJECT: DeckFoundry, based on IdeaBrowser Oct 26 2026 "A sales agent for card gaming shops". Player scans owned Pokémon cards by phone; compares collection to desired 60-card deck; merchant offers missing singles through cart. User demands exhaustive detailed plan, >=4 genuine back/forth Claude debates before implementation, Claude review every implementation stage, parallel agents, private GitHub repo, no local source/dependencies/builds, final Vercel UI URLs. GitHub/Claude/Vercel authenticated; GitHub token lacks Codespaces scope. Use GitHub APIs to commit source directly and GitHub Actions cloud tests/builds. No coding/dependencies on user's disk.
INITIAL PROPOSAL v0:
1 Product: polished player workbench, deck library, manual and text deck import/export, searchable card catalogue, mobile photo OCR recognition with explicit candidate confirmation, collection with quantities and printings, exact 60-card gap analysis, missing-card purchase plan, cheapest acceptable stock, partial availability/backorders, cart and checkout handoff. Shop console: inventory CSV import/export, stock and prices in integer cents, SKU variants/condition/language, onboarding, branding, embed snippet, analytics.
2 Accuracy: deterministic counts/price/legality/stock, AI only uncertain OCR/recommendations with confirmation. Catalogue identities distinguish printings and play identities (not blindly name-only). Quantity bounds, duplicate parsing, unknown cards surfaced, basic energy exceptions and copy limits, format rules versioned/date-labelled and no unsupported legality claims. Quotes show unavailable units and stale inventory.
3 Architecture: React + TypeScript + Vite, small plain CSS design system, shared pure domain modules, Vitest/node tests, Playwright e2e in GitHub Actions. Deploy Vercel; real OCR via Tesseract.js on device with manual fallback; no fake AI scanning. Accessible responsive UI, seeded fictional merchant and clearly demo inventory/prices. Persistence initially browser-local; backend abstraction with Postgres migrations/auth/tenant isolation for merchant and server-controlled checkout. Need determine provisionable cloud database/auth before claiming full production support.
4 Integrations: typed catalog adapter using documented Pokémon data provider (verify sources), owned data seed fallback; merchant inventory CSV practical first; Shopify product variant mapping and server cart API adapter only if valid credentials exist; otherwise honest disabled setup with no false live checkout. No payment collection.
5 Security: no exposed secrets, upload bounded MIME/size and no retained photos by default, schema validation, SSRF prevention by allowing only configured shop host, tenant and role isolation on server, CSP, cart/quote idempotency; public demo contains no email bodies, personal collection or credentials.
6 Delivery stages: cloud repo + plan/ADRs + CI reviewed; parallel domain, player UX, merchant/integration work; Claude review each; integrate, domain/security tests, browser desktop/mobile, deployment smoke, document limitations. Full backlog: accounts, multiple collections, saved decks/share, deck builder edits, budgets, alternatives, wishlist, shortages, restock subscriptions, embed sandbox postMessage origin validation, shop conversion metrics, refresh/recovery/error states, import diagnostics, localization/currency, audit log, performance/observability, deployment rollback.
Challenge breadth and feasibility; no shallow feature list. Need turn this into demonstrably usable build with honest boundaries and no silently missing core flows.

## Round1 review (summary)
Claude Round 1 summary: critical undefined slot identity; require printingId, explicit curated playKey equivalence, exact/playable modes and global ACE SPEC/Radiant limits. Tesseract uncertain: bottom-strip crop and top candidates, explicit confirmation, experimental unless photo benchmark. Cart needs real destination: recommend server hold/pull-list and Shopify permalink with variant mappings. Prefer static v1 if no backend; resolve persistence now. Pick catalogue provider and pinned snapshot. Bootstrap lockfile in CI; parallel branches/contracts; deterministic budget fill and substitution. Criticized feature breadth; proposed deferring accounts, embed, analytics, branding. Tests cover parsing PTCG Live, quantity/stock conservation, stale inventory, multi-browser e2e and real deployed smoke.

## Codex reply1
CODEX REBUTTAL/REVISION v1:
Agree identity and stock invariants are blockers. We will NEVER derive interchangeability just by normalizing name+text hash: text can have errata and provider text differ; explicit audited equivalence groups in snapshot only, default exact printing, optional equivalent printing clearly says not tournament legality. Unknown equivalence remains exact. Validate aggregate name max4/basic energy exception, ACE SPEC/Radiant and at least Basic Pokemon, 60 count. Format legality explicitly unchecked rather than Standard legal.
Disagree static-only and blanket feature cuts. User explicitly requests broad features; new evidence is that Vercel has an EXISTING connected Neon marketplace integration and API free plan available. We can provision Postgres NOW through authorized Vercel API and GitHub Actions schema migrations, no local files. Thus implement backend first, retain useful breadth. Proposed simple auth: capability workspaces (random 256-bit secret in browser, hash stored server) for player collection/decks; shop admin capability separate from player; public shop inventory route. Secrets never URLs or logs. No email signup claims, export recovery key, clearly explain access-key ownership. Prevent unauthorized edits by binding shopId and token, optimistic version writes; no CORS broad permission. Rate limiting requires durable DB counters at public shop/workspace creation routes; same-origin and Origin checks. Need critique whether this is acceptable or Neon Auth needed.
Core seller endpoint: server quote from inventory integer cents, fresh revision/hash, create durable pull request idempotent against current inventory. Do not imply reservation unless transaction actually decrements stock and store accepts. Option preferred: quote/pull-list request with status requested/accepted/rejected/fulfilled, merchant accepting uses atomic conditional stock deduction and transaction. Rejected does not decrement; fulfilled just status, no double deduction. Real Shopify cart permalink optional configured .myshopify.com host + positive numeric variants, rebuilt server-side and Shopify final stock revalidation. No actual payment.
Catalogue: TCGdex keyless documented active API; bootstrap Action fetch vetted set of cards/decks then checked-in snapshot + attribution/provenance, stable hand-audited playKeys no market prices. Core works without provider online. Public live search can be added but result not purchase eligible until known inventory mapping.
OCR: accept experimental label honestly, local photo only, crop canvas, actual Tesseract bundled worker/wasm assets via npm in cloud, manual collector number/name entry first-class, exact candidates confirmation. No fabricated accuracy figure.
Keep broad: collection/deck CRUD and recovery JSON, deck library/import/export/editor; budget/condition/exact-vs-equivalent; cart+persisted requests+merchant order queue; inventory CSV diagnostics/import/export and revisioning; shop branding; iframe embed simple no postMessage dependency; local action counters labelled demo and server actual requests only; wishlist. Defer restock emails/no credentials and MTG/rules beyond snapshot USD.
Need rigorous simple API contract before parallel agents. Cloud tests on PostgreSQL service for capability isolation, atomic stock accept, idempotency, quote stale. GitHub Actions installs/builds, commits lockfile before merge, artifacts cloud only; no local dependencies.
Round 2 of 4: argue against this revision, especially backend/auth/checkout feasibility and identity. Give concrete final implementation boundaries and acceptance tests under 1100 words.

## Round2 Claude review
# Round 2: critique of v1, with final boundaries

Most of v1 holds up. The backend is a reasonable call, since the merchant queue and stock conservation only mean something with a server. Three parts of v1 are unsafe as written, though: the shared demo shop, quote staleness, and "hand-audited" equivalence. Some breadth also needs to be cut or reshaped, and the reason is not scope. Each cut item has a mechanism that cannot work honestly in this deployment.

## 1. Backend feasibility: accept it, with these constraints

- **Vercel function count.** Hobby has historically capped serverless functions per deployment. Use a single `api/[...route].ts` router that dispatches to pure handlers, `handler(req, deps) → res`. That one structure also makes every handler testable in Actions without the Vercel runtime.
- **Driver parity.** The Neon HTTP driver cannot reach the Postgres service container used in CI. Use one TCP driver (`pg` or `postgres`) in both places, pointed at Neon's **pooled** URL in production. Production and CI then run the same code path.
- **Isolation.** The Neon integration is shared, so DeckFoundry gets its own database and two roles:
  - `df_migrator`: DDL, held only as a GitHub Actions environment secret, used by a protected `workflow_dispatch`.
  - `df_app`: DML only, held in Vercel env.
  - Migrations are forward-only and numbered. CI applies all of them to an empty database on every run.
- **Before any code:** confirm by API call that the integration can attach a new database to a new project. If it can't, stop and re-plan rather than silently falling back to static.

## 2. Auth: capability tokens are fine, but the demo shop model is broken

- **Token handling.** Send the bearer in the `Authorization` header only, with no cookies. That removes CSRF as a class, so Origin checks become defense in depth rather than the control. localStorage exposure to XSS is the real risk. Mitigate it with a strict CSP and no `dangerouslySetInnerHTML`; the catalogue snapshot should be rendered as text only. Neon Auth is not needed.
- **Fatal hole: the seeded shop.** If the seeded shop's admin key is public so visitors can try the console, the first visitor can zero its inventory or reject every request. The fix:
  - The seeded shop is **read-only to the public**. Its admin key is never shipped.
  - "Try the merchant console" **clones** the seed into a sandbox shop with a fresh admin capability, a 7-day TTL, and a daily Vercel cron purge.
  - Player requests in the demo target the visitor's own sandbox shop, so one visitor can play both roles without touching anyone else's data.
- **Hard quotas, enforced server-side:**
  - Workspace payload ≤ 256 KB.
  - ≤ 50 decks.
  - ≤ 5,000 collection rows.
  - ≤ 2,000 SKUs per shop.
  - CSV upload ≤ 1 MB.
  - Creation is rate-limited per `x-real-ip` hash in a fixed-window table.

## 3. Checkout: two corrections

**Staleness must not use a shop-global revision.** If every accept bumps one shop revision, every outstanding quote goes stale constantly. The request should store per-line price and quantity snapshots instead. On submit, the server recomputes each line. Any price increase or quantity shortfall returns `409` with a fresh quote, which the client must show as a diff and the user must reconfirm. Price decreases pass through.

**State machine, with no stock leak:**

| Transition | Effect on stock |
|---|---|
| requested → accepted | One transaction. For every line, `UPDATE sku SET qty = qty - n WHERE id = $1 AND qty >= n`. Any zero-row result rolls back the whole request and returns per-line shortfalls. All-or-nothing in v1. |
| requested → rejected | None |
| requested → cancelled (player) | None |
| accepted → released | Restores stock exactly once, guarded by the status check in the same `UPDATE … WHERE status = 'accepted'`. Without this transition, stock leaks permanently. |
| accepted → fulfilled | None |

All other transitions are rejected. Idempotency is a client-generated key, unique per (shop, key); a retry returns the original row.

**PII.** The merchant needs a way to identify who is picking up. Use a server-generated pickup code plus an optional display handle capped at 40 characters. Collect no email or phone, and say so in the UI.

**Shopify: cut from v1.** No store or credentials exist, so the feature is untestable end to end. Its UI would be either dead or a pretend checkout. List it as v2 with the permalink builder spec already written.

## 4. Identity: "hand-audited" equivalence is the riskiest claim in the plan

An agent "auditing" reprint equivalence is fabrication with extra steps. TCGdex gives no authoritative reprint linkage.

**v1 rules:**

- **Gap matching:** exact `printingId` only. The only equivalence group is basic Energy by type.
- **Same name, different printing:** shown as a hint ("You own 2 other printings named X — count them?"). The user's per-deck opt-in is stored. The engine never auto-counts these.
- **Copy-limit name key:** documented normalization with fixture tests.
  - `Professor's Research (Professor Sada)` and `(Professor Turo)` share a name key.
  - `Pikachu` and `Pikachu ex` do not.
  - Possessive trainer-owner names are kept verbatim.
- **Deck rules:**
  - 60 cards.
  - ≤ 4 per name key, basic Energy exempt.
  - ≤ 1 ACE SPEC and ≤ 1 Radiant per deck.
  - ≥ 1 Basic Pokémon.
  - The UI shows "Format legality not checked." Never say "legal."
- **Set codes.** PTCG Live set codes do not equal TCGdex set ids. Check in a `setCodes.json` mapping that the snapshot workflow generates from TCGdex's official abbreviation field and then *diffs* against a pinned expected list. An unknown code becomes an unresolved line and is never guessed.
- **Snapshot scope:** Scarlet & Violet-era sets only, pinned by date. Image URLs are hotlinked to TCGdex with attribution and a trademark/non-affiliation notice. Images are not redistributed.

## 5. OCR

- **Target:** the bottom-left strip, which carries the set code (where printed), the regulation mark, and `NNN/TTT`. The denominator narrows the set even when set-code OCR fails. Present at most 5 candidates. Confirmation is mandatory.
- **Assets:** self-host the worker, wasm, and `eng` traineddata under `/ocr/`, lazy-loaded on the scan route only. CSP should allow `'wasm-unsafe-eval'` on that route.
- **Tests:** CI renders *synthetic* strip images to test the plumbing only. No accuracy number appears anywhere.

## 6. Breadth decisions

| Item | Decision | Reason |
|---|---|---|
| Embed iframe | Keep, reshaped | Third-party storage partitioning means the player's workspace and token won't exist inside the iframe. The embed becomes a shop-scoped "paste a decklist → see what this shop has" tool with no auth. `frame-ancestors *` applies to `/embed/*` only; every other route gets `'none'`. |
| Branding | Name and accent colour only | A remote logo URL adds hotlinking, mixed content, and tracking. |
| Analytics | Replace | Show only facts derived from the requests table: request count, accept rate, top missing cards. No event tracking. |
| Wishlist | Derive, don't model | It is the saved gap result. |
| Accounts, restock emails, localization | v2 | Unchanged from v1. |

## 7. Process

Build `packages/contracts` first: zod schemas for every API body and domain type, plus the domain engine (parse, gap, rules, quote). One agent owns it, and it is reviewed and merged before fan-out. After that, parallel agents work in three tracks: player UI, merchant UI, and API/DB. Each track must import from contracts and may not redefine types. Budget an explicit integration pass, because seam bugs show up as wrong values, not type errors.

## 8. Acceptance tests (CI gate; the deployed smoke test gates "done")

1. **PTCG Live parsing:** round-trips 5 real-format decklists. Duplicate lines merge. Unknown set codes and over-quantity lines surface as diagnostics and are never dropped.
2. **Rule fixtures:** Professor's Research variants count together. A 5th copy fails. 20 basic Energy passes. A 2nd ACE SPEC fails. 0 Basic Pokémon fails. 59 and 61 cards fail.
3. **Gap engine:** exact-only by default. The hint path never changes counts without opt-in. A property test checks owned + missing = required for every printing.
4. **Concurrent accept:** two requests race for the last copy (concurrent tests against real Postgres). Exactly one succeeds and stock never goes negative.
5. **Release:** release twice. Stock is restored exactly once.
6. **Idempotency:** a replayed request returns the same row with no duplicate.
7. **Staleness:** a price increase between quote and submit returns `409` with the diff. A decrease passes.
8. **Isolation:** workspace A's token gets `404` on B's data. A player token gets `403` on admin routes. The seeded shop rejects all writes.
9. **Limits:** quotas and rate limits return `413` or `429`. CSV diagnostics report row numbers, and integer cents are enforced (`1.999` is rejected).
10. **Security:** no secrets in the client bundle (grep over the build). The CSP header is present. `frame-ancestors` behaves differently on `/embed` than elsewhere.
11. **Playwright** at desktop and 390px widths:
    - import a deck → add to collection manually → view the gap → request → clone the sandbox → accept → stock decrements → fulfil
    - OCR route loads and the manual fallback works
12. **Deployed smoke:** the same flow runs against the production URL in Actions after deploy. A purge cron dry-run succeeds.

Round 3 should attack the contracts package shape and the agent split.


## Codex reply2
CODEX ROUND 2 RESPONSE / v2:
Accepted backend with pg TCP parity, isolated Neon resource, request queue, quotas, readonly seed, per-visitor cloned shops, request-derived metrics, no logo URLs, embed read-only. Before coding we'll create/attach new DB and stop if it fails. App schema migrations and integration tests run GitHub Actions Postgres, production migration via dispatch with secret. DDL role separate if provisioning supports it; otherwise explicitly document and solve before production.
Identity correction accepted: exact only, basic Energy type playKey only; no agent-audited reprint equivalence or same-name automatic matches. In UI mode labelled "allow basic Energy equivalents"; no other substitutions. Professor Research display variants normalized only for copy rule, never for owned matches. No Standard legality claim. ACE SPEC/radiant tests.
Disagree blanket Shopify cut: permalink requires NO store credentials or API; give optional merchant configuration *.myshopify.com and numeric variant ids; unit-test URL builder and allowlist and show "Not connected" until setup; never label demo real checkout. This can be testable integration code without claiming real-store live E2E; pull request path is fully built/tested. Merchant owns accuracy of imported stock; timestamps surfaced. Live Shopify end-to-end external acceptance remains explicit limit.
Request handling: server persists quote inputs+priced line snapshot, expires 15min. Submit refers quote ID, player bearer, idempotency key, display handle (no PII). Recompute from DB, compare individual line price/qty; price increase, substitution, or shortage returns 409/fresh quote for explicit reconfirm; revision alone does not invalidate. Any changed plan rejected conservatively is fine. Requests requested -> accepted/rejected/cancelled; accepted -> released/fulfilled. Accept atomic conditional stock, release atomic once. Pickup code and request tracking.
Backend auth capability 32 random bytes, SHA256 stored. Player local key and merchant separate. Browser-only key export/import via user download, no secrets query strings. UI explicitly handles lost recovery/no identity auth. Unknown id -> 404 same as wrong key. Limit creates per IP+global, use deployment secret IP_HASH_SALT. Daily purge via cron CRON_SECRET; alternatively TTL enforced all reads and workflow dispatch cleanup schedule cloud. Clones TTL7days, requests/quotes cascades; no seed admin shipped.
Public demo immutable; app initially browser read demo, on first "try merchant"/request create individual sandbox and transparently show new shop. Public embed references shop id (not key) and does inventory availability only, no private collection cloud access.
Contracts proposal (shared src/lib/types.ts, src/lib/domain.ts and seed.ts, not monorepo package overhead). Review contract now:
src/lib/types.ts = export type Condition = 'NM' | 'LP' | 'MP';
export type MatchMode = 'exact' | 'equivalent';
export interface Card { id:string; name:string; setCode:string; number:string; category:'Pokemon'|'Trainer'|'Energy'; image:string; playKey:string; basic?:boolean; basicEnergy?:boolean; aceSpec?:boolean; radiant?:boolean; regulation?:string; }
export interface DeckLine {cardId:string;quantity:number}
export interface Deck {id:string;name:string;description:string;lines:DeckLine[];tags:string[];color:string}
export type Collection=Record<string,number>;
export interface InventoryItem {sku:string;cardId:string;quantity:number;priceCents:number;condition:Condition;language:'EN';variantId?:string}
export interface Shop {id:string;name:string;accent:string;domain:string|null;inventory:InventoryItem[];revision:number;updatedAt:string}
export interface QuoteOptions {matchMode:MatchMode;minCondition:Condition;budgetCents:number|null}
export interface GapLine {cardId:string;required:number;owned:number;missing:number}
export interface QuoteLine {sku:string;cardId:string;requestedCardId:string;quantity:number;priceCents:number;condition:Condition;variantId?:string}
export interface Quote {lines:QuoteLine[];gaps:GapLine[];totalCents:number;ownedCount:number;missingCount:number;availableCount:number;unavailableCount:number;budgetExcludedCount:number;revision:number}
export interface PlayerData {collection:Collection;decks:Deck[];wishlist:string[]}
export interface Access {id:string;token:string}
export interface Player {id:string;revision:number;data:PlayerData}
export interface PullRequest {id:string;shopId:string;playerId:string;status:'requested'|'accepted'|'rejected'|'fulfilled';quote:Quote;createdAt:string}
export interface QuoteInput {shopId:string;lines:DeckLine[];collection:Collection;options:QuoteOptions}

src/lib/seed.ts exports cards:Card[], starterDecks:Deck[], starterCollection:Collection (42 cards matching first 60 deck), starterInventory:InventoryItem[], demoShop:Shop id 'demo'.
src/lib/domain.ts exports:
validateDeck(lines:DeckLine[],catalog:Card[]):string[]
parseDeck(text:string,catalog:Card[]):{lines:DeckLine[];errors:string[];warnings:string[]}
exportDeck(lines:DeckLine[],catalog:Card[]):string
makeQuote(lines:DeckLine[],collection:Collection,inventory:InventoryItem[],options:QuoteOptions,catalog:Card[],revision?:number):Quote
parseInventoryCsv(text:string,catalog:Card[]):{items:InventoryItem[];errors:string[];warnings:string[]}
exportInventoryCsv(items:InventoryItem[]):string
rankCandidates(text:string,catalog:Card[]):Card[]
formatMoney(cents:number):string

Request statuses extend cancelled and released; PullRequest displayHandle/pickupCode properties; Quote response shape envelope {quoteId,quote,expiresAt}; API single /api/index.ts?action=... called with JSON+Bearer.
Player {id,revision,data:{collection,decks,wishlist}} save with expected revision; Shop edits with revision CAS; public shop only name/accent/domain/inventory/revision/date no secret. API endpoints player.create/get/save; shop.create/get/save; quote.create; request.create/list/transition; health. Backend validates with zod and 200KB cap, max deck lines 60, max saved decks50, max SKU2000, card catalog whitelist. Critical methods in testable server/service.ts.
Parallel boundary: first root freezes types + schema tests/domain; after Claude contract review domain owner builds engine/seed while UI/API owners build scaffolding using frozen imports; root will NOT integrate UI until domain passes. All files written via GitHub API on separate branches, main merges sequentially, Actions tests cloud. Root integrates client fetching/routes/styles. This is faster than forcing zero productive concurrency while domain implementation runs; seam test gate still required.
Round 3 of 4: critique public embedded security, capability lifecycle, exact engine and API contracts, identify interface changes required BEFORE agents start. Concise under 850 words.

## Round3 Claude review (summary)
Claude round 3 (summary of full returned review): accepted overall v2 and conceded Shopify permalink with strict hostname/numeric IDs, exclusive checkout modes and off for sandbox. Requested row-level inventory versions (claiming global CAS overwrite race), split copyKey/equivKey, structured diagnostics, persisted unresolved lines, client-only computeGap/server-only priceWants to avoid exposing holdings in merchant quote. Remove revision staleness and wishlist; explicit actor transitions; suggested cut budget server allocation. Catalog map + aliases, parseStrip/rank candidate schema, runtime schemas source of truth and standard error envelopes. Embed public reads and local estimates only, no anonymous persisted quotes; request opens app with fragment; no CORS. Tokens dfp_/dfm_, rotation, TTL7d sandbox90d idle player, queue quotas, quote owner/singleuse, idempotency-body mismatch422, IP limits, reserved demo. Asked frozen signatures/fixtures in round4.

## Codex reply3 / final proposal
CODEX ROUND3 RESPONSE and FINAL PROPOSAL v3 FOR ROUND4:
I reject the stock-resurrection claim as stated: global shop CAS is correct when EVERY stock write increments revision and all writes lock the same shop row. An open editor revision R cannot overwrite an accepted stock decrement at R+1: update WHERE revision=R affects zero rows. We will test exactly that race. JSONB inventory under one locked shop row is simpler and transactionally valid at <=2000 SKUs. Row versions aren't necessary for this size; cost is coarse conflicts accepted in UX.
Accept holdings privacy split computeGap local / priceWants server, actor transitions, structured diagnostics, key rotation/TTL/rate/queue limits, strict embed read-only/no persisted quotes. Exact only and basic energy equivalents are enough: remove same-name opt-in entirely rather than add acceptedAlternates. Card.copyKey only deck limits, equivKey non-null basic Energy. Card.basic documented Basic Pokemon; basicEnergy independent. Catalogue is a small curated verified snapshot; Card[] with explicit setCode accepted; O(30) lookup does not require mapped Catalog and alias code belongs parser. Unknown lines saved as diagnostics, unresolved prevents request. No automatic latest Standard claim.
Keep server budget because user value: deterministic cheapest-unit-first strategy specified in contract, no optimality claim; test conservation and tie order. Derived saved gaps replace wishlist. Shopify exclusive checkoutMode, sandbox off, strict host and variant IDs, no stock reservations claim.
INFRASTRUCTURE NOW VERIFIED: New Vercel project prj_w68qIz79EW2ZGabZTzAaxlNAuHQs exists; new isolated Neon free resource store_cLDc5WdMfPZ4iURX created and ATTACHED to project, database env injected and readable securely (none printed). No source files/dependencies/builds on Mac. Need cloud schema and restricted role before prod.
FROZEN TYPES (zod schemas source, domain result interfaces for computed shapes):
import { z } from 'zod';
export const ConditionSchema=z.enum(['NM','LP','MP']);
export type Condition=z.infer<typeof ConditionSchema>;
export const CardSchema=z.object({id:z.string(),name:z.string(),setCode:z.string(),number:z.string(),category:z.enum(['Pokemon','Trainer','Energy']),image:z.string(),copyKey:z.string(),equivKey:z.string().nullable(),basic:z.boolean().optional(),basicEnergy:z.boolean().optional(),aceSpec:z.boolean().optional(),radiant:z.boolean().optional(),regulation:z.string().optional()});
export type Card=z.infer<typeof CardSchema>;
export const DeckLineSchema=z.object({cardId:z.string().min(1).max(80),quantity:z.number().int().min(1).max(60)});
export type DeckLine=z.infer<typeof DeckLineSchema>;
export const DiagnosticSchema=z.object({code:z.string(),message:z.string(),line:z.number().optional(),row:z.number().optional(),raw:z.string().optional()});
export type Diagnostic=z.infer<typeof DiagnosticSchema>;
export const DeckSchema=z.object({id:z.string().max(80),name:z.string().min(1).max(80),description:z.string().max(500),lines:z.array(DeckLineSchema).max(60),tags:z.array(z.string().max(40)).max(8),color:z.string().regex(/^#[0-9a-fA-F]{6}$/),unresolved:z.array(DiagnosticSchema).max(120).default([])});
export type Deck=z.infer<typeof DeckSchema>;
export const CollectionSchema=z.record(z.string().max(80),z.number().int().min(0).max(999));
export type Collection=z.infer<typeof CollectionSchema>;
export const InventoryItemSchema=z.object({sku:z.string().min(1).max(80),cardId:z.string().max(80),quantity:z.number().int().min(0).max(9999),priceCents:z.number().int().min(0).max(1000000),condition:ConditionSchema,language:z.literal('EN'),variantId:z.string().regex(/^[1-9][0-9]{0,19}$/).optional()});
export type InventoryItem=z.infer<typeof InventoryItemSchema>;
export const ShopSchema=z.object({id:z.string(),name:z.string().min(1).max(80),accent:z.string().regex(/^#[0-9a-fA-F]{6}$/),domain:z.string().regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/).nullable(),checkoutMode:z.enum(['pull','shopify']),sandbox:z.boolean(),inventory:z.array(InventoryItemSchema).max(2000),revision:z.number().int().min(1),updatedAt:z.string(),expiresAt:z.string()});
export type Shop=z.infer<typeof ShopSchema>;
export const QuoteOptionsSchema=z.object({allowBasicEnergyEquivalents:z.boolean(),minCondition:ConditionSchema,budgetCents:z.number().int().min(0).max(10000000).nullable()});
export type QuoteOptions=z.infer<typeof QuoteOptionsSchema>;
export interface GapLine {cardId:string;required:number;owned:number;missing:number}
export interface Gap {lines:GapLine[];ownedCount:number;missingCount:number;requiredCount:number}
export interface QuoteLine {sku:string;cardId:string;requestedCardId:string;quantity:number;priceCents:number;condition:Condition;variantId?:string}
export interface Quote {lines:QuoteLine[];totalCents:number;requestedCount:number;availableCount:number;unavailableCount:number;budgetExcludedCount:number}
export interface QuoteEnvelope {quoteId:string;quote:Quote;expiresAt:string;checkoutUrl?:string}
export const PlayerDataSchema=z.object({collection:CollectionSchema,decks:z.array(DeckSchema).max(50)});
export type PlayerData=z.infer<typeof PlayerDataSchema>;
export interface Access {id:string;token:string}
export interface Player {id:string;revision:number;data:PlayerData;expiresAt:string}
export type RequestStatus='requested'|'accepted'|'rejected'|'fulfilled'|'cancelled'|'released';
export interface PullRequest {id:string;shopId:string;status:RequestStatus;quote:Quote;createdAt:string;displayHandle:string;pickupCode:string}
export const TRANSITIONS:ReadonlyArray<{from:RequestStatus;to:RequestStatus;actor:'player'|'merchant'}>=[
{from:'requested',to:'accepted',actor:'merchant'},{from:'requested',to:'rejected',actor:'merchant'},{from:'requested',to:'cancelled',actor:'player'},{from:'accepted',to:'released',actor:'merchant'},{from:'accepted',to:'fulfilled',actor:'merchant'}];
export interface Strip {text:string;setCode?:string;number?:string;total?:string;regulation?:string}
export const DEFAULT_OPTIONS:QuoteOptions={allowBasicEnergyEquivalents:false,minCondition:'LP',budgetCents:null};

src/lib/seed.ts exports cards:Card[], starterDecks:Deck[], starterCollection:Collection (42 cards matching first60-card deck), starterInventory:InventoryItem[], demoShop:Shop id='demo', snapshotDate:string.
src/lib/domain.ts exports:
validateDeck(lines:DeckLine[],catalog:Card[]):Diagnostic[]
parseDeck(text:string,catalog:Card[]):{lines:DeckLine[];errors:Diagnostic[];warnings:Diagnostic[]}
exportDeck(lines:DeckLine[],catalog:Card[]):string
computeGap(lines:DeckLine[],collection:Collection,options:QuoteOptions,catalog:Card[]):Gap
priceWants(wants:DeckLine[],inventory:InventoryItem[],options:QuoteOptions,catalog:Card[]):Quote
parseInventoryCsv(text:string,catalog:Card[]):{items:InventoryItem[];errors:Diagnostic[];warnings:Diagnostic[]}
exportInventoryCsv(items:InventoryItem[]):string
parseStrip(text:string):Strip
rankCandidates(strip:Strip,catalog:Card[]):Array<{card:Card;score:number}> (max5)
formatMoney(cents:number):string
shopifyCartUrl(shop:Shop,quote:Quote):string|null
pricing strategy: greedily allocate cheapest eligible stock units sorted priceCents then SKU then requestedCardId, globally across wants, integer cents, <=budget. Label Cheapest singles first (not optimum deck). Stock decremented in temporary map. unavailableCount stock-only missing; budgetExcludedCount remaining stock affordable shortage, sums available+unavailable+budgetExcluded=requested.
UI root helper src/lib/client.ts exports api<T>(action:string,body?:unknown,access?:Access,query?:Record<string,string>):Promise<T>; ApiError has status,data. client storage root handles sessions.
Single api/index.ts?action=action. ALL mutations POST, reads GET. JSON body <=200KB, Authorization Bearer token (dfp_ player, dfm_ merchant, random32bytes; only hashes DB). Envelope error {error:{code,message}}. 409 stale quote adds quoteId/quote/expiresAt/diff. Response below. Quotas server, zod schemas, card whitelist, duplicate sku reject; save collection keys max5000.
POST player.create {} -> {access,player}
GET player.get ?id with player bearer -> {player}
POST player.save {id,revision,data:PlayerData} with matching player bearer -> {player}
POST player.rotate {id} ->{access}
POST shop.create {name?:string,sandbox?:boolean} creates isolated own shop + seed stock, default sandbox true ->{access,shop}
GET shop.get ?id public ->{shop}; demo immutable reserved; expired=>404
POST shop.save {id,revision,name,accent,domain,checkoutMode,inventory} matching merchant bearer ->{shop}; row lock + revision CAS, EVERY stock mutation bumps shop revision. 409 on any stale save, UI reloads not silently overwrites. sandbox cannot Shopify.
POST shop.rotate {id}-> {access}
POST quote.create {shopId,wants:DeckLine[],options:QuoteOptions} player bearer ->QuoteEnvelope; no holdings received. wants <=60 units, known cards only. quote stored bound player/shop15min, merchant never sees holdings. pull or Shopify exclusively. Shopify URL from all priced lines numeric variant IDs, if any unmapped refuse, sandbox off.
POST request.create {quoteId,idempotencyKey:string(min8,max80),displayHandle:string(max40)} player bearer ->{request:PullRequest}; idempotency key bound player/shop body hash, reuse with different body422. fresh pricing on submission rejects any changed line/price allocation409+new quote. No auto-reserve on request. quotes single use. Max3 open/player/shop, max200/shop. pickupCode unique6chars. No PII.
GET request.list with player bearer ->{requests}; merchant bearer ?shopId ->{requests}. pull request shape has no playerId or collection/gaps.
POST request.transition {id,status:RequestStatus} appropriate token ->{request,shop?}; actor table. Accepted within DB transaction locks shop+request; all SKUs check/deduct atomically; accepted->released restores once; all stock changes bump revision; no second accept/release. cancelled requested by owner player only. Fulfilled terminal.
GET health ->{ok,database:boolean}
GET cleanup cron secret ->{deleted}; optional Github scheduled purge script instead. Resources expiration every query; limit IP hashes creation windows; global counts cap; server no caller-provided x-real-ip trust outside Vercel; IP_HASH_SALT secret. TTL7days sandbox,90days player/real shop idle. application DB role DML only, migrator GitHub secret only.

GOLDEN FIXTURES/GATES:
F1 Seed Dragapult60 with42 owned=>18 missing; no same-name non-Energy auto equivalence. duplicate deck lines aggregate once; single owned pool no double spend.
F2 PTCG Live lines/set codes+number; headings,total and CRLF ignored correctly, duplicates warn, unknownset/card unresolved diagnostics with line; export stable canonical.
F3 59/61 fail, copyKey Professor's Research variants aggregate max4, basic Energy20 pass, two ACE/Radiant fail, no BasicPokemon fails. "Format legality not checked".
F4 cheapest first deterministic, each SKU allocation<=stock globally; budget0 accepts free units only; <=budget; stock/budget shortage conservation; language/condition; duplicate SKUs reject.
F5 collection A/B and merchant/player permission isolation, token rotate old invalid; TTL quotas fail closed.
F6 concurrent last-stock accepts=>one accepted; release twice restores once; stale editor CAS after accept=>409 stock remains reduced; no-op duplicate transitions return409; idempotency same returns original/different422.
F7 stock/price changed after quote=>409 fresh quote and reconfirm; no holdings visible merchant; quote private owner.
F8 inventory CSV header strict, quoted values, fractional cents/negative/NaN/unknown card/duplicate SKU row diagnostics; dangerous CSV text exported safely.
F9 OCR real bundled assets, synthetic pipeline proof only no real photo accuracy claim, experimental local image MIME+bytes+pixel bounds, explicit candidate confirmation, worker cleanup.
F10 Playwright desktop390px+keyboard/manual scan fallback/player/import/request/merchant queue, axe severe, screenshot artifacts cloud. Header CSP and embed frame allow, no secrets bundle. DB service real Postgres same pg as production.
F11 cloud bootstrap commits lockfile; typecheck+unit+DB integration+build; then production deployed smoke health, API flow and UI Playwright cloud with returned URL title. Report only verified link.
ROUND 4 of at least4: line-by-line signoff on frozen interfaces and scope. Point out remaining BLOCKERS, not speculative expansions. State if plan ready to implement. Under750words.

## Round4 Claude review
# Round 4 review: line-by-line signoff

## Concessions

- **Shop-row CAS.** I withdraw the stock-resurrection claim. If every stock write locks the shop row and bumps `revision`, a stale `UPDATE … WHERE revision=R` affects zero rows. F6 already tests that race. JSONB inventory with at most 2000 SKUs is fine.
- **Same-name equivalence.** Removing it entirely is better than my `acceptedAlternates`.
- **Server-side budget.** Keep it. The contract specifies greedy cheapest-first and makes no claim of optimality.
- **Catalog.** `Card[]` plus a parser-local alias table is enough at this size.
- **Signed off without changes:** derived gaps replacing the wishlist, the actor table, token scheme and TTLs, embed scope, idempotency semantics, and the F1–F3 and F5–F9 fixture text.

## Blockers

There are six. Each is an edit to the frozen contract, not a redesign.

**B1. `Quote` cannot say which cards are short, and it gets persisted.**
- `PullRequest` stores `Quote`, so this shape is effectively a stored-data contract.
- Aggregate `unavailableCount` and `budgetExcludedCount` cannot drive a "this shop lacks X" UI.
- Diffing `lines` by `requestedCardId` cannot separate stock shortfalls from budget shortfalls.
- Add `shortfalls: Array<{cardId:string; unavailable:number; budgetExcluded:number}>` (only non-zero entries, sorted by `cardId`).
- Add an F4 assertion: the per-card sums equal the aggregate counts.

**B2. The 409 `diff` and the error envelope are untyped.**
- Freeze `ApiErrorBody = {error:{code:string; message:string; details?:unknown}}`.
- Freeze `StaleQuoteBody = ApiErrorBody & QuoteEnvelope & {diff: Array<{cardId:string; before:{quantity:number; totalCents:number}; after:{quantity:number; totalCents:number}}>}`.
- Codes should be a closed enum, e.g. `stale_revision | stale_quote | quota | not_found | forbidden | invalid | idempotency_mismatch`, so the client switches on `code`, never on the message.

**B3. Accept-time semantics are unspecified.**
State the following explicitly:
- Accept deducts the request's quoted SKUs and quantities at the quoted prices. Merchant price edits after the request do not reprice it.
- If any SKU is short at accept time, return 409 `insufficient_stock` and leave the request as `requested`. The merchant can then reject it.
- Terminal statuses are `rejected | cancelled | fulfilled | released`. Today only `fulfilled` is declared terminal.
- If an SKU was deleted from inventory between accept and release, define whether release re-creates the row or skips it. I recommend skip plus a diagnostic.

**B4. `ShopSchema` permits invalid states, yet schemas are the source of truth.**
- Add a `superRefine`: `checkoutMode==='shopify'` requires `domain!==null && !sandbox`, and every inventory item must have a `variantId`, or Shopify-mode quotes for unmapped SKUs are refused per spec. Pick one rule and freeze it.
- Add a unique-SKU refine.
- Add a separate `ShopSaveSchema` so clients cannot post `expiresAt` or `sandbox`.
- Freeze `CONDITION_RANK = {NM:0, LP:1, MP:2}`, with `minCondition` meaning rank ≤ min. F4's condition case depends on that order.

**B5. The DB driver must support interactive transactions.**
- `SELECT … FOR UPDATE`, check, deduct, and then CAS needs one connection across round trips.
- The Neon HTTP `neon()` driver cannot do that.
- Freeze node-postgres (`pg`) `Pool({max:1})` against the Neon pooled URL. This is the same driver as the CI Postgres service, which keeps F10's "same pg as production" honest.
- Do not use the Neon HTTP driver or Drizzle's neon-http adapter anywhere on the write path.

**B6. Production currently runs with owner credentials.**
- The Neon–Vercel integration injects owner-role variables (`DATABASE_URL`, `*_UNPOOLED`, `PGPASSWORD`, and others).
- The F11 production gate needs three things:
  1. The app's runtime env var points at the DML-only role.
  2. The owner variables are removed from the Vercel project, with the migrator URL kept only as a GitHub secret.
  3. A deploy-time smoke check asserts `CREATE TABLE` fails under the runtime role.

## Minor fixes to fold in

These do not require another round.

- **Collection cap.** `CollectionSchema` has no key cap and "max5000" is unenforced. Since keys must be whitelisted catalog IDs, cap at catalog size via refine; 5000 is moot.
- **`DeckSchema.id`.** Needs `.min(1)`.
- **`validateDeck`.** It returns a bare `Diagnostic[]` while `parseDeck` splits errors from warnings. Either document it as errors only or add a `severity` field to `DiagnosticSchema`.
- **Budget stop rule.** Write it into the contract: units are sorted ascending, and when the next unit exceeds the remaining budget, stop allocating. Ties are already ordered by SKU.
- **Shopify cart permalink fixture.** Add one: exact URL format, refusal on an unmapped variant, `null` in pull mode.
- **Unverified domains.** Non-sandbox shops can claim any `*.myshopify.com` without ownership proof. Show "domain unverified" in the UI. That costs nothing and avoids implying endorsement.

## Verdict

The plan is ready to implement once B1–B6 are written into the frozen types and contract. They are mechanical edits with no open design questions, so a fifth review round isn't needed. Paste the amended schema block into the repo's `docs/CONTRACT.md` as the first commit, then follow the F11 order: bootstrap and lockfile, typecheck, unit tests, DB integration, build, then the deployed smoke test. Only report the live URL once the health check, API flow, and Playwright all pass against production.


## Final disposition
All six mechanical blockers adopted into CONTRACT.md. Global shop CAS retained after Claude explicitly withdrew the resurrection claim. Server budget deterministic strategy retained after concession. Same-name equivalence removed entirely. Basic Energy only. Production DML-only role + owner-variable removal are a release gate. Four rounds complete; implementation authorized under amended plan.
