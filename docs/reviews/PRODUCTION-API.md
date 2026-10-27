# Claude production API smoke review

**Verdict: not yet a valid production gate.** It can pass vacuously, and the final log claims more than the script checks. No tokens leak.

**Blockers**

1. **Stock check can pass vacuously.** If `q.quote.lines` is empty, the deduction loop asserts nothing. Before `request.create`, assert:
   - `lines.length>0`
   - the sum of line quantities `===1`
   - every line matches `item.cardId`
   - the quote has no gaps

   Also sum quantities per SKU before comparing, in case two lines share a SKU. After accept, assert that every SKU not in the quote is unchanged. Right now an over-deduction elsewhere would pass.

2. **Any 409 counts as success.** The stale-editor save, double-release and stale-quote checks should assert `data.error.code`, for example `revision_conflict` and `invalid_transition`. A 409 from an unrelated cause, such as a validation bug, currently passes.

3. **The privacy check can crash.** `'gaps' in r.quote` throws a TypeError if `quote` is absent. It is also a denylist. Use an allowlist of permitted keys per request, and recurse to reject any `token`, `access`, `playerId` or `collection` key.

4. **"Tenant isolation" is overclaimed.** Only one cross-player read is tested. Add negatives for:
   - Player `a` trying to transition to `accepted` or `released` (expect 403/404). Self-accept is the highest-risk gap.
   - Player `b` calling `request.create` on `a`'s quote.
   - Player `b` cancelling `a`'s request.
   - A player token calling `request.list`.

   Also run `player.get` with `a`'s own token first, so the 404 for `b` is shown to be an auth denial rather than a broken endpoint.

5. **Stale-price reconfirmation isn't verified.** Assert that `diff` contains the price change and that the refreshed quote's total equals the old total plus 1¢ × quantity. Otherwise a 409 carrying an unchanged quote would pass.

6. **Responses go unchecked.** Assert:
   - `freshRequest` is pending and its cancel returns `status==='cancelled'`.
   - Cancelling did not change stock.
   - `player.save` returns an incremented revision.
   - Saving again with the old revision returns 409.
   - The old token after rotation fails the way the contract says (401 or 404), and the expected code is asserted.

7. **Redirects.** Add `redirect:'error'` to `fetch`. HTTPS is enforced on `BASE_URL` but not on redirect targets. Recent undici strips `Authorization` on cross-origin redirects, but failing closed also catches misrouted deployments.

**Correct as written**

- Idempotent replay compares IDs. Also assert `request.list` holds exactly one request for that key.
- Release restores every SKU exactly, compared against the full snapshot.
- The stale-editor save uses the creation-time revision, and the price edit uses the current revision.
- Errors expose only the action, status and error code. Tokens never reach logs or URLs.
- Requests are not retried, which keeps idempotency semantics clean.

**Minor**

- `inventory.find(...).quantity` throws a TypeError on a missing SKU. Make it a named assertion.
- `data.error?.code` throws if the body is JSON `null`. Use `data?.error?.code`.
- The run leaves a sandbox shop and two players in production. Confirm they expire under a sandbox TTL or are excluded from metrics.
- Top-level await needs the script saved as `.mjs` or under `"type":"module"`, and Node 18 or later. Run it only after the NodeNext/`.js` specifier fix is deployed and `health` responds.

The final log line should list only what is actually asserted.


## Disposition
Adopted non-vacuous quote/stock assertions (fixed tuples aggregated by SKU and all other stock conserved), explicit contract error codes, exact created-request scoping, allowlisted merchant projection + recursive sensitive-key rejection, positive own-read and cross-player quote/cancel checks, correct refreshed one-cent price delta, cancellation/save-revision assertions, redirect:error. Reviewer example error-code names and suggested player request.list denial were inconsistent with the frozen API; actual shared codes used and players explicitly see only their own requests. Fixtures are synthetic API QA in an isolated 7-day sandbox; player fixtures expire90days. No tokens logged. Production UI browser access was declined by browser permission system; no retry or alternate browser attempted. Live smoke uses backend API only, which does not inspect/render the declined UI.
