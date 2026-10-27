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


## Claude focused follow-up
**Verdict: not ready yet, because of one locking blocker (if the schema has the FKs I expect). The fix is about two lines. One smaller commit-path bug should be fixed alongside it. Everything else you listed checks out.**

I reviewed only the code shown. I couldn't see the migration, so blocker 1 depends on one schema fact.

## Blocker 1: `FOR UPDATE` deadlocks against FK checks

This applies if `df_quotes`/`df_requests` have FKs to `df_shops`/`df_players`. `purge()` deleting parents implies cascading FKs exist.

An FK insert takes `FOR KEY SHARE` on the parent row, and `FOR UPDATE` conflicts with that. Combined with the single `global-quotes` rate row, which every quote locks until commit, this produces a real cycle:

| | Tx A: `request.create`, stale-quote path | Tx B: `quote.create`, same shop |
|---|---|---|
| 1 | | `rate('global-quotes')`, holds the row lock |
| 2 | `getShop(..., true)`, `FOR UPDATE` on shop | |
| 3 | `newQuote` → `rate('global-quotes')`, **waits on B** | |
| 4 | | `INSERT df_quotes` FK → `KEY SHARE` on shop, **waits on A** |

Postgres aborts one transaction with 40P01, and your router turns that into a 503.

There is a second cycle on the player row. `quote.create` holds the player `FOR UPDATE` and then waits on `quote:<pid>`. A concurrent stale `request.create` for the same player holds `quote:<pid>` and then waits for `KEY SHARE` on the player, which its `df_quotes` insert needs.

Even without a deadlock, any `request.transition` holding a shop `FOR UPDATE` stalls one `quote.create` while that transaction still holds `global-quotes`. That queues every quote in the system behind it.

**Fix:** use `FOR NO KEY UPDATE` in both `auth()` and `getShop()`.
- It still serializes writers exactly as you need.
- It doesn't conflict with `KEY SHARE`.
- Your `UPDATE df_shops/df_players` statements already take that lock mode, since they don't touch key columns. The exception is `token_hash` in rotate, which is harmless here.

If the migration has no FKs, this item drops. In that case, add the FKs, because `purge()` otherwise leaves orphaned requests.

## Should fix: a failed persist-COMMIT returns a phantom quote

In `transaction()`, on the `persist` path, the `COMMIT` can fail (timeout, serialization, dropped connection). When it does, `releaseError` is set but the original `stale_quote` HttpError is still rethrown. The client then gets a 409 carrying a `quoteId` that was never committed, and its next `request.create` returns 404 "Quote not found".

Fix: in the cleanup `catch`, when `persist` was true, throw the cleanup error (which becomes a 503) instead of `e`:

```ts
}catch(cleanup){releaseError=cleanup instanceof Error?cleanup:new Error('Transaction cleanup failed');if(e&&typeof e==='object'&&'persist'in e&&e.persist===true)throw releaseError}
```

## Verified, no issues

- **Idempotency:** quote row lock plus shop lock serialize same-key retries. The replay check runs before the expiry and `used` checks. The `bodyHash` mismatch correctly returns 422.
- **SKU remap:** `shop.save` blocks remaps and deletes under accepted requests. Accept-time line checks catch remaps that happen while a request is still `requested`. Under READ COMMITTED, the `shop.save`/`transition` race resolves correctly either way, because the second transaction re-reads the locked row and hits the revision check.
- **Stale-quote quota:** the refresh goes through `newQuote` rate limits, and a 429 there rolls back cleanly.
- **Transitions:** effects are keyed on explicit `(from,to)` pairs. Request-row `FOR UPDATE` serializes cancel/accept races.
- **Pool:** clients that fail cleanup are destroyed via `release(err)`. `statement_timeout` is set.
- **Router:** method/content-type gating, the 200 KB cap on both body paths, constant-time comparison of `CRON_SECRET`, and on-Vercel-only use of `x-real-ip` all look correct.

## Before running cloud tests

1. Check the migration for FKs. If they exist, switch to `FOR NO KEY UPDATE`.
2. Apply the persist-commit fix.
3. Add one realPostgres case that runs a concurrent `quote.create` and stale `request.create` against the same shop. Assert there's no 40P01, so this can't regress.

After those changes, the backend is ready for cloud tests.



Follow-up dispositions: migration has cascading player/shop foreign keys. auth/getShop writer locks changed to FOR NO KEY UPDATE, preserving serialized writers while allowing FK KEY SHARE; quote/request row locks remain FOR UPDATE. Added seventeenth PostgreSQL regression racing fresh quote vs stale request refresh. The persist-COMMIT failure fix was independently made before this response and is retained: failed commit propagates connection error503 and destroys the client rather than returning a phantom quote409. Reviewer says backend ready for cloud tests after these mechanical fixes. No passing cloud test claim yet.


## Cloud verification finding and cleanup review
Cloud run40451738525 passed TypeScript/domain checks but9 of17 database tests exposed unchanged-quote false positives. PostgreSQL JSONB reorders object keys, so opaque nested JSON.stringify fingerprints were wrong. Fingerprints now project every price/identity field into fixed-order scalar tuples, sort line/shortfall arrays, and compare aggregate scalar counts. Added an actual JSONB round-trip acceptance regression.

Cleanup review (actual Claude):
**Verdict:** the retention logic is sound and bounded. There is one real race that can still leak stock, plus two smaller mechanical issues.

**What's correct**
- `now()` is fixed for the whole transaction, so "expired" means the same thing in every statement.
- Deleting shops first means every surviving accepted request belongs to a live shop. The tombstone is then kept only while it is actually needed.
- Retention ends when the shop expires, as long as `df_shops.expires_at` is NOT NULL and can't be extended indefinitely. Please confirm that.
- The delete order is right: players (cascading their requests) go before quotes, so freed quotes are collected in the same pass.

**Mechanical flaws**
1. **Accept-vs-purge race (stock leak).** Under READ COMMITTED, the player DELETE's `NOT EXISTS` sees a *pending* request. A merchant then commits `pending→accepted`, deducting stock. The cascade still deletes the request row after waiting on its lock, so the deducted stock is never restored. Changing `status` doesn't fire an FK check, so nothing blocks this. Fix: inside the accept transition, run `SELECT 1 FROM df_players WHERE id=$1 AND expires_at>now() FOR KEY SHARE` and reject the accept if no row comes back. That rejects accepts for expired players and serialises against the delete.
2. **`NOT IN` with NULLs.** If `df_requests.quote_id` is nullable, a single NULL makes `NOT IN` evaluate to unknown, and no quotes are ever purged. Use `NOT EXISTS (SELECT 1 FROM df_requests r WHERE r.quote_id=q.id)`.
3. **Shop FK.** This assumes `df_requests.shop_id` is `ON DELETE CASCADE`. Without it, the first statement fails and the whole purge rolls back.

**Privacy minimisation**
- Only `data` is wiped. Any other player columns (display name, contact details, token hash) survive in the tombstone. Null or overwrite them in the same UPDATE. Clearing the token hash also gives you defence in depth beyond the auth expiry check.
- Accepted requests may carry player-entered fields such as messages or contact info. Retaining those is arguably necessary for fulfilment, but document that as the deliberate exception.

**Test gaps**
- The `fulfilled` terminal path isn't covered.
- No test checks that an expired shop with an accepted request lets the player be deleted in the same purge.
- No test checks that pending requests are cascaded.
- No test for a NULL `quote_id`.
- The accept race can't be tested deterministically, but a test that accepting a request for an expired player is rejected covers the fix.



Disposition: expired-player requested rows are first atomically cancelled, serializing their row lock with merchant accept. If accept wins, the cancellation rechecks status and skips it; the next SQL statement sees accepted and retains a redacted/revoked player tombstone. Accept also checks active player with FK-compatible FOR KEY SHARE. Accepted obligations remain releasable by live merchant; expired credentials cannot recover holdings. After fulfil/release the next cleanup deletes tombstone. Expired shops deleted first; quote purge uses NOT EXISTS. df_requests quote_id/shop_id are NOT NULL and shop/player FKs cascade. Tests now20 cases, including unchanged JSONB quote, expired pending rejection, accepted-holder expiry/redaction/release. Delayed retention of pickup handle/code is necessary until merchant fulfil/release; no email or phone collected.


## Final focused Claude signoff
**Verdict: no concrete blocker.** Two conditions you should confirm hold, plus one non-blocking risk.

**1) Fingerprint: sound.**
- JSONB reorders object keys, never array elements. Projecting fixed-position tuples removes key-order sensitivity, so the sorts are harmless redundancy.
- `variantId ?? null` and `JSON.stringify` mapping `undefined` to `null` inside arrays both normalise missing fields consistently.
- Both sides compute the fingerprint in the same process, so `localeCompare` is deterministic.
- Tied `cardId`s in `shortfalls` fall back to stable input order, which JSONB preserves.

**2) Purge vs accept: sound, given two conditions.**

*Condition A:* accept must read `row.status` from a `SELECT … FOR UPDATE` on the request, inside the same transaction as the deduction. With that in place:
- **Accept locks first:** purge's `UPDATE` waits, EvalPlanQual rechecks `status='requested'` and skips the row. The redaction and `DELETE` statements then take fresh snapshots and see `accepted`.
- **Purge locks first:** accept waits on purge's commit, re-reads `cancelled`, and the transition fails.

So purge can never reach `DELETE df_players` while an uncommitted accept for that player is in flight.

*Condition B:* `fail()` must throw, so the transaction rolls back before any deduction. The `FOR KEY SHARE` lock does not conflict with the redaction `UPDATE`, which takes `FOR NO KEY UPDATE`. It does conflict with `DELETE`, which is the backstop you want.

Other checks that pass:
- **Statement order:** cascaded request deletes run before the quote `DELETE`, so orphaned quotes are reclaimed in the same pass.
- **Tombstones:** they release on the first purge after `fulfilled` or `released`. `expired:<id>` can't collide with a hex hash, assuming auth also rejects on `expires_at`.

**Non-blocking risk: deadlock.**
- Purge locks in the order shops → requests → players.
- If accept locks request → shop (`FOR UPDATE`), an expired-shop plus expired-player overlap can produce a 40P01 deadlock.
- The result is an abort, not corruption.
- Fix options: lock in the same order in accept (shop before request), or retry on 40P01 in both paths. A pending-shop-expiry accept test would cover it.

**Minor:** `deleted` omits redacted tombstones. That's fine unless you report it as "rows touched."

Ship once the cloud run is green.



Confirmed conditions: request.transition reads the request with SELECT FOR UPDATE; fail() throws HttpError; transaction rolls back; accepted player rows remain with expired/revoked credentials; request state machine permits merchant release/fulfil. Fingerprints are fixed-position scalar tuples. Rare cleanup deadlocks are transaction-abort availability failures, not stock corruption. Release gated on a green cloud run.
