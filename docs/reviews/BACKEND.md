# Backend implementation review
Date: 2026-10-26. Reviewer: actual Claude Code CLI, no tools, no session persistence. Reviewed complete service, router, database schema, migration/dev scripts and integrity tests. All project files written through GitHub API; no local checkout/build.

## Initial Claude review
# DeckFoundry backend: implementation review

**Verdict: not ready to merge.** Two stock-integrity bugs must be fixed first (#1 and #2). The rest are quota, robustness or compile risks.

## Invariants that hold

- **Tenant isolation:** capability auth is hash lookup, expiry check and resource-id match. Role is enforced by prefix (403), and a wrong owner gets 404.
- **Lock ordering:** request → shop, quote → shop, and shop.save locks only the shop. I found no deadlock cycle.
- **Last copy:** two concurrent accepts are serialized by the shop `FOR UPDATE`. Read Committed re-reads the row, so exactly one deduction happens.
- **Release once:** the request row is locked and the status is checked against `TRANSITIONS`.
- **Old editor CAS:** the transition bumps `revision`, so a stale `shop.save` gets 409.
- **Stale quote:** the `persist` flag commits the fresh quote and returns 409 with a diff. Replay with the same body works, and a different body gets 422. Quotes are owned by one player, expire after 15 minutes and are single-use.
- **Merchant view:** `requestView` drops `player_id`, and the player's collection is never read server-side.
- **Same connection:** every query in `transaction` runs on one connection.

## Ranked fixes

**1. Accept deducts stock by SKU alone (blocker).**
`request.transition` matches items with `inventory.find(i=>i.sku===sku)` and never checks the item's identity. A merchant can remap SKU `X` from card A to card B while a request is still `requested`. Accept then deducts card B for a quote on card A. The `shop.save` guard only protects requests that are already `accepted`.

This is also reachable through a race. shop.save locks the shop and sees no accepted requests. A concurrent accept is waiting for the shop lock, then reads the remapped inventory and deducts the wrong card.

*Fix:* on accept, require that the item's `cardId`, `condition` and `language` match the quote line. If the quote line doesn't carry those fields, store them at quote time. On mismatch, return 409 `insufficient_stock` or stale.

**2. Stock effects depend only on the target status (blocker if the contract allows these transitions).**
The code deducts on `to==='accepted'` and restores on `to==='released'`, without looking at the starting status.
- If `TRANSITIONS` allows `accepted→cancelled` or `accepted→rejected`, stock is permanently lost.
- If it allows `requested→released`, stock is created from nothing.

*Fix:* key the effect on the pair. Deduct only when `row.status==='requested' && to==='accepted'`. Restore when `row.status==='accepted'` and `to` is `released`, `cancelled` or `rejected`. Assert this against the `TRANSITIONS` table.

**3. The stale-quote path bypasses quote quotas.**
Each `request.create` call with a stale quote inserts a fresh `df_quotes` row and commits it. This runs before any rate check, and the `quote:` limit is never applied. A client can loop on one stale quote for 15 minutes and insert rows without limit.

*Fix:* call `this.rate(c,'quote:'+player.id,120)` before `newQuote` in the stale branch; the persist commit makes the increment stick. Also mark the old quote `used=true` in the same commit.

**4. Pool robustness (`db.ts`).**
- No `pool.on('error')` handler. If a hosted pooler drops an idle client, `pg` emits an unhandled `'error'` and the process crashes. Add `cached.on('error',()=>{})`.
- If `ROLLBACK` throws, the original error is lost and a possibly broken client goes back to the pool. Use `c.release(rollbackErr)` and rethrow the original error.

**5. An idempotency race returns 503 instead of 422.**
Take the same key with two *different* quotes on the same shop. Both requests pass the `existing` lookup (they lock different quote rows), then serialize on the shop lock. The second insert hits a `23505` unique violation and returns a generic 503.

*Fix:* move the key lookup after `getShop(...,true)`, or catch `23505` on the insert and re-resolve to replay or 422. Also confirm the contract scope. The current scope is `(player, shop, key)`, so reusing a key across shops is not detected.

**6. TypeScript: `parse<T>(schema: z.ZodType<T>, …)` breaks on zod v3.**
In zod 3, `ZodType<T>` has Input = Output. Schemas with `.default()` (such as `displayHandle`), and possibly `ShopSaveSchema` or `QuoteOptionsSchema`, have different input types and fail to compile.

*Fix:* `function parse<S extends z.ZodTypeAny>(s:S,d:unknown):z.output<S>`. This also works on zod 4.

**7. TypeScript: parameter properties in `HttpError`.**
Vite's current templates set `erasableSyntaxOnly`, and Node's type-stripping rejects `constructor(public …)`. Either one blocks the build if `server/` falls under that tsconfig or scripts run on bare `node`. Use explicit field declarations.

**8. Database role grants.**
`runtimeRestricted` implies the app connects as a separate role from the migrator. The migration has no `GRANT SELECT,INSERT,UPDATE,DELETE` (or `ALTER DEFAULT PRIVILEGES`) for that role, so every call fails with 503 in production.

**9. Router and minor issues.**
- **Invalid JSON:** on Vercel, `req.body` is a getter that throws on invalid JSON. That escapes as a non-`HttpError` and returns 503 instead of 400. Wrap the access.
- **IPv4-mapped addresses:** `normalizeIp('::ffff:1.2.3.4')` collapses every such address to `0:0:0:0/64`. This is harmless on Vercel's `x-real-ip`, but it means one shared creation bucket locally and behind other proxies. Pass IPv4-mapped addresses through as IPv4.
- **`cleanup` length check:** it compares string length, not byte length. A multibyte token makes `timingSafeEqual` throw and return 503. Compare `Buffer` lengths.
- **Duplicate SKUs:** if `ShopSaveSchema` doesn't enforce unique SKUs, `next` (a Map, last entry wins) and `inventory.find` (first entry wins) disagree. Verify the schema.
- **`pg` named import:** native ESM needs `pg` ≥ 8.14 for `import {Pool}`. Pin it, or use the default import.

## Test bugs

1. **Demo save test:** it expects 404, but `ShopSaveSchema` probably rejects `id:'demo'` (non-UUID) or a missing `revision` with 400. The test then fails for the wrong reason. Assert a 400 or 404 rejection, then re-fetch the demo and assert it is unchanged.
2. **Shopify/sandbox test:** it doesn't isolate the sandbox rule. Both cases fail anyway, sandbox first and then the missing `variantId`. Add a `sandbox:false` shop with `variantId`s, expect success, and keep the sandbox one at 400.
3. **Rate-limit test:** it is flaky across an hour-bucket boundary (`Date.now()`-derived bucket). Use fake timers or pin the clock.
4. **`beforeEach` fixture shape:** `domain:null` and inventory with no `variantId` must match `ShopSaveSchema` (nullable/optional). If not, every test fails in setup. Verify against the frozen contract.
5. **Missing coverage for the bugs above:**
   - remap SKU while `requested`, then accept
   - `accepted→cancelled` stock outcome, if allowed
   - concurrent same-key requests with different quotes
   - stale-quote retry loop hitting 429
   - router 405, 413, 415 and invalid JSON
6. **The `not.toContain('owned')` check is brittle.** It depends on `Quote` field names; a field like `ownedSkipped` would cause a false failure. Assert on explicit keys instead.

**Fix order:** 1, 2, 3, 6, 7, 8, 4, 5, then 9 and the test fixes.



## Fix disposition
1. Fixed accept-time SKU identity: exact quoted cardId and condition plus EN checked under locked shop row before deduction. Added requested-remap regression.
2. Frozen TRANSITIONS never allows accepted→cancelled/rejected or requested→released; nonetheless effects now explicitly key requested→accepted and accepted→released pairs.
3. Quote rate limits centralized inside newQuote (including stale path), global daily quote quota added, superseded stale quote marked used. Regression tests forced quota at boundary.
4. Added idle pool error listener, statement timeout, broken client removal and preserved original rollback error.
5. Idempotency lookup now occurs after shop lock, so same-key/different-quote races deterministically return422; concurrency regression added.
6. Generic parsing uses z.output<S> for schema output inference; project uses pinned zod4.
7. Explicit class fields replace parameter properties, removing erasure/toolchain risk.
8. Root owns isolated Neon DML role/default grants and owner-env removal. This remains a release gate; no unsupported assertion that migration alone provisions roles.
9. Wrapped Vercel body getter errors as400, fixed IPv4-mapped address buckets and timingSafeEqual byte lengths, kept unique-SKU shared schema validation. pg pinned8.23.1 supports ESM named exports.

Also blocked switching checkout mode while any pull request remains open; error details follow ApiErrorBody.error.details; ETags include expiry; pool uses15s statement timeout.
Tests now16 real-PostgreSQL/router cases, including valid real-shop mapped Shopify flow and HTTP400/405/413/415. Test clock pinned per case for rate-window stability. Tests are authored but must execute in GitHub Actions after domain integration; no local test claim.

## Review outcome
Initial concrete findings addressed. Focused follow-up review requested on amended code. Production readiness still requires cloud typecheck/test/build and runtime DML-only privilege proof.
