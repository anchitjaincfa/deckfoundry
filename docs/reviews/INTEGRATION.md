# Integrated player/release follow-up Claude review

# Integration review: amended player code and release workflows

This is a static review of the pasted code. I ran nothing. Items are ordered by severity.

## Blockers

**1. The first save after an in-session player creation always returns 409. The lifecycle e2e test will fail.**
`prepareQuote` calls `ensurePlayer()`, which runs `player.create` and sets `playerAccess` and `player`, but never sets `baseRevision`. On the later "Save workspace" click, `playerAccess` is non-null and `baseRevision` is `null`, so `revision = 0`. The server returns 409, the conflict UI appears, and the `/Workspace saved/` assertion fails. Real first-time users would also see a false conflict.

```ts
const r=await api<{access:Access;player:Player}>('player.create',{});
setPlayerAccess(r.access);setPlayer(r.player);setBaseRevision(r.player.revision);return r;
```

Keep the existing `!playerAccess?c.player.revision:0` fallback. It still covers the case where creation happens inside the same `saveWorkspace` call, where the closure holds the stale value.

**2. `restoreBackup` can leave a half-applied restore that later gets silently overwritten.**
The function calls `setData(restored)` and `setPlayerAccess`, then `await shop.get`. If that call fails (for example, an expired 7-day sandbox), `setBaseRevision`, `setDirty(true)` and `setCloudState` never run. The restored data is then persisted with `dirty=false`. On the next reload, the mount effect replaces it with the cloud copy without asking.

Fix: commit all local state synchronously first, then do the network call last and make it non-fatal:

```ts
setData(restored);dataRef.current=restored;setBaseRevision(...);setDirty(true);setPlayer(null);
setCloudState('Restored local draft');if(nextPlayer)setPlayerAccess(nextPlayer);
/* vault merge */
if(nextMerchant){setMerchantAccess(nextMerchant);try{setOwnShop((await api<{shop:Shop}>('shop.get',undefined,null,{id:nextMerchant.id})).shop)}catch{setNotice('Backup restored; saved shop could not be opened (it may have expired).');return;}}
setNotice('Backup restored. …');
```

**3. Switching shops in the vault shows the previous shop's requests and points actions at the wrong shop.**
The `<select>` handler sets `merchantAccess` but keeps the old `merchantRequests`. The `[page]` effect does not re-run, so Accept and Release send the new key against the old shop's request IDs, and the server returns forbidden. If `shop.get` fails, `merchantAccess` stays on the dead key.

```ts
onChange={e=>{const access=…;if(!access)return;task('Opening shop',async()=>{
 const r=await api<{shop:Shop}>('shop.get',undefined,null,{id:access.id});
 const q=await api<{requests:PullRequest[]}>('request.list',undefined,access,{shopId:access.id});
 setMerchantAccess(access);setOwnShop(r.shop);setMerchantRequests(q.requests);})}}
```

## Should fix before release

**4. An invalid budget silently keeps the previous cap.**
Typing `50x` or `200000` leaves `budgetCents` at its old value while the field shows something else. The quote and the "Review" button then use a cap the user can't see. Fix: `const budgetInvalid=budgetText!==''&&!(/^\d+(\.\d{0,2})?$/.test(budgetText)&&Number(budgetText)<=100000);`. Add `aria-invalid={budgetInvalid}` to the input and `||budgetInvalid` to the Review button's `disabled`. Also drop the redundant `aria-label` on the input, since it overrides the visible `<label>`.

**5. Restoring a backup can bring back revoked shop keys.**
`new Map(all.map(...))` lets the last entry win, and the backup entries come last. A backup taken before a rotation therefore replaces the current, valid token with a revoked one. Reverse the order so current keys win: `const all=[...incoming,...v]`.

**6. The public shop data used as merchant edit state needs checking against the contract.**
`refreshMerchant` and the vault path fill `ownShop` from the unauthenticated `shop.get`, and `saveShop` posts `ownShop.inventory` back. If the public projection omits `variantId`, zero-quantity SKUs, or anything else, every merchant save will strip it. In Shopify mode, the `ShopSaveSchema` refine would then reject the save. Either confirm the public `shop.get` returns the full `InventoryItem` shape, or call it with `merchantAccess` for the console.

## Workflows

**Production smoke**
- **Scope the database secret.** `APP_DATABASE_URL` is set at job level, so it is visible to `npm ci` lifecycle scripts, Playwright and every other step. Move it to the env of the `check-runtime-role` step only.
- **Make the module mode explicit.** The health check uses top-level `await` in `node -e`, which works only through Node 24's automatic ESM detection. Use `node --input-type=module -e "…"`. Also call `r.text()` before parsing, so a Vercel-protection or HTML 401 response gives a clear error instead of a JSON parse failure.
- **The e2e suite writes to production.** It creates a player, a sandbox shop and a request on every run. Accept that explicitly in the workflow description. Also confirm the per-IP `quota` limit won't trip on shared GitHub runner IPs; otherwise smoke runs will fail intermittently.
- **Health covers reads, not writes.** You've verified reads and the `CREATE` denial. Writes (INSERT/UPDATE grants and sequence `USAGE`) are exercised only implicitly by the e2e lifecycle test. That test failing because of blocker 1 would hide a grant failure, so fix blocker 1 first.

**Cloud verification**
- **Step order.** `npm run test:db` runs before `npm run migrate`. If `test:db` doesn't apply its own schema, it will fail on a fresh service container. Move `migrate` before `test:db`, or confirm `test:db` handles its own migrations.
- **Runtime role coverage gap.** CI runs everything as the `postgres` superuser, so a missing runtime grant passes CI and fails only in production. Add a step after `migrate` that creates the restricted role the way production does, then run `check-runtime-role` and `test:e2e` with `APP_DATABASE_URL` set to that role.

## String-replacement check

I found no wrong references besides the embed one already fixed:
- `cart.shop` is used consistently in the 409 requote and in the Shopify branch.
- The purchase panel and sidebar read the public `shop`, and `MerchantPanel` reads `ownShop`. That split is consistent.
- `safeCheckout`'s `\u002f` escapes are valid regex.
- The ARIA names in the e2e tests match the markup: "Main navigation", "Deck completion", "Add one Dreepy", "Confirm pull request →" and "Release stock". "Shop console sections" and "Accept hold" live in `MerchantPanel`, which I haven't seen.

Fix the first three blockers before re-running the cloud verification.


## Disposition
All three blockers fixed: ensurePlayer persists initial cloud baseRevision; restore commits local draft/dirty/revision before nonfatal merchant fetch; vault switching fetches shop AND request queue before atomic state replacement. Budget invalid disables review and exposes aria-invalid; existing valid keys win backup vault merge; production runtime secret scoped only to DDL proof step; explicit node module mode; DB test self-migration confirmed and CI now migrates before tests; CI e2e now uses restricted DML role. Production smoke creates only synthetic QA sandboxes, subject to normal TTL and quotas. Public shop.get full InventoryItem projection confirmed from actual service.ts. No full identity accounts or email claims added.
