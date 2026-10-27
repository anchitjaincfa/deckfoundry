# Player UI Claude implementation review

# Stage player UI/client: implementation review

## Blockers

**1. `createShop` overwrites an existing merchant key, so the shop can be lost permanently.**
`prepareQuote` calls `createShop(true)` whenever `shop.id==='demo'`. That is still the case if the mount `shop.get` is in flight, failed, or returned 404. `setMerchantAccess(r.access)` then replaces the stored `dfm_` token. The only copy of that token lives in localStorage, so the real shop becomes unrecoverable. `MerchantPanel.onCreate` has the same problem.
*Fix:* In `prepareQuote`, if `merchantAccess` exists, quote against `merchantAccess.id` and never create a shop. `createShop` should throw, or require explicit confirmation, when `merchantAccess` is set. On a mount 404 for your own shop, clear `merchantAccess` with a notice rather than leaving it stale.

**2. `restoreBackup` deletes the current keys when the backup has none.**
`setPlayerAccess(safeAccess(raw.playerAccess))` writes `null` if the backup has no key or a malformed one, and the merchant key behaves the same way.
*Fix:* Use `safeAccess(raw.x) ?? current`. If a key in the backup differs from the current one, confirm before replacing it. After restoring merchant access, call `refreshMerchant`.

**3. The `player.save` revision check never detects a conflict.**
`ensurePlayer` uses the revision from `player.get` at mount or at click time. It does not use the revision the local draft was based on. A stale draft on device B therefore silently overwrites newer cloud data from device A. A real 409 also leaves the user stuck: every retry sends the same revision and gets another 409.
*Fixes:*
- Persist `baseRevision` alongside `df.data.v1`, and also persist `dirty`, which currently resets to false on reload.
- Set `baseRevision` on load and on successful save, and send it in `player.save`.
- On 409, show "Cloud changed: Load cloud / Keep local and overwrite." Overwrite should re-GET and resend only after explicit consent.
- Clear `dirty` only if `data` is unchanged since the save started (compare a snapshot ref).

**4. A 409 from shop save or a transition does not reload, which the contract requires.**
`saveShop` throws without refetching. `transition` skips `refreshMerchant` on `insufficient_stock` or any stale-state 409, so the panel keeps showing stale stock and revision.
*Fix:* Use `try { … } catch (e) { if (e.status===409) await refreshMerchant(); throw e; }` in both. For `insufficient_stock`, also refresh activity.

**5. The budget input is broken.**
The `type=number` input is controlled from cents.
- Typing `1.` sanitizes to `""` and resets the budget to null, so decimals cannot be entered.
- Invalid input yields `Math.max(0,NaN)=NaN`, which then reaches `priceWants` and is rejected by zod.

*Fix:* Keep a raw string state. Parse on change with `Number.isFinite`, and only commit valid values.

**6. Stale-quote detection relies on an undocumented string.**
The contract only guarantees a 409 that includes `quoteId/quote/expiresAt/diff`. `code==='stale_quote'` is the frontend agent's guess.
*Fix:* Use `e.status===409 && e.data?.quoteId && e.data?.quote`. Then:
- Build the cart explicitly as `{quoteId, quote, expiresAt, checkoutUrl}` rather than spreading the error envelope.
- Render `diff`, because the user is reconfirming changed prices without seeing what changed.
- Handle expired or used quotes (404/410/422 on `request.create`) by closing the cart and prompting a re-quote. Otherwise the retry button can never succeed.

**7. Opening the shop console changes which shop the player is quoting.**
With `?shop=X` and a stored merchant key, opening the merchant page runs `refreshMerchant` → `setShop(ownShop)`. The workbench and the next quote then silently target the user's own shop.
*Fix:* Keep separate `viewShop` and `merchantShop` state. Pass `merchantShop` to `MerchantPanel`.

**8. The cart reads shop-dependent fields from the live shop instead of the quote.**
`checkoutMode`, `domain` and `name` come from current `shop` state, not from the shop the quote was made against. `checkoutUrl` is rendered without any validation.
*Fix:* Take these fields from the quote envelope, or capture them alongside it. Only render the checkout link if `new URL(url).protocol==='https:'` and its hostname matches the domain.

## Seam checks (value-level, verify against shared types)

- **Shortfall field names.** The round-4 amendment uses the names `stockShort`/`budgetShort`. The UI reads `s.unavailable`/`s.budgetExcluded`. If `types.ts` follows the amendment, the shortfall lists render empty.
  - Also filter out entries where both shortfall counts are 0, since per-card shortfalls can include fully available cards.
- **Workbench line matching.** The workbench matches quote lines on `requestedCardId`, while the cart and activity views use `cardId`. Confirm that the domain `priceWants` populates `requestedCardId` for basic Energy equivalents.
- **Catalogue whitelist on load.** `initialPlayerData` validates the schema but skips the catalogue whitelist that `restoreBackup` applies. After a snapshot bump, stale ids cause every save to 422. Apply the same `byId` check, or drop unknown ids with a notice.
- **Payload size.** There is no client-side check against the 200KB limit before `player.save`. Add one with a clear message.

## Accessibility

- **`Modal` has no accessible name.** Add `aria-labelledby` pointing to an id on the `h2`. Backdrop close uses `e.target===ref.current`, which also fires on clicks in the dialog's own padding. Wrap the content in an inner element and check against that.
- **Nav.** Add `aria-current="page"` to the active nav button.
- **Progress bar.** Add `role="progressbar"` with `aria-valuenow/min/max`, or mark it `aria-hidden` because the percentage is already shown as text.
- **Auto-dismissing errors.** Errors disappear after 9s (WCAG 2.2.1). Don't auto-dismiss error notices, and use `role="alert"` for errors.
- **Busy guard gaps in the keys modal.**
  - The Load cloud and Rotate buttons ignore `busy`. Rotating during a save causes a 401 mid-flight.
  - Load cloud while `dirty` replaces local data immediately. It needs a confirmation step, not just the label suffix.

## Security and hygiene

- **Clickjacking.** The main app holds keys and offers rotate and save actions. Send `frame-ancestors 'none'` for `/` and allow framing only on `/embed`, set per route in `vercel.json`.
- **Re-import on reload.** After importing from `#deck=`, call `history.replaceState` to strip the hash. Otherwise every reload reopens the editor.
- **Deck deletion.** The delete-deck button has no confirmation or undo, and the change persists to localStorage immediately.

## Fine as written

- The `api()` helper: method selection, bearer header, non-JSON fallback, `no-store`.
- Idempotency key per quote, regenerated on re-quote.
- Size check before parsing a restored backup.
- `safeAccess` token shape check.
- `rel=noopener` on external links.
- React escaping of server strings.


## Disposition
Implemented: merchant key vault with recoverable prior shops; separate public shop and merchant shop; quote captures shop metadata and validates Shopify link protocol/host/path; persistent baseRevision+dirty and explicit cloud-conflict choices; snapshot comparison when saving; reload after merchant409; decimal budget raw string; stale quote explicit per-card diff and quote renewal; named native dialogs/progress/nav; no auto-dismiss notices; busy guards/key recovery; strip imported fragment; restore preserves missing keys and asks before replacing different player workspace.
Pricing shortfall names were checked against frozen actual types (unavailable/budgetExcluded) and already correct. stale_quote was documented in shared ERROR_CODES; response structure is now checked too. Tests run in cloud. Domain/merchant/scanner independent reviews are in their files.
