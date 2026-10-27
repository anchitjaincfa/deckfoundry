# Domain implementation — Claude review

Actual Claude Code invocation reviewed engine, complete seed and tests. No local application files, dependency install or build was used. Tests are committed for cloud CI; no local passing claim.

## Reviewer response
**Verdict: request changes.** Three must-fix items, each a small change. The rest of the contract holds up on inspection.

## Must fix

**1. `priceWants` lets equivalent demand take exact stock (contract violation, wrong per-card shortage).**
The sort is price, then SKU, then `requestedCardId`. At equal price and SKU, `sve-005` sorts before `sve-013`, so it takes the `sve-013` printing first. Your own test shows this: wants `sve-005:3, sve-013:3` against stock `sve-013:4`.
- Current result: `sve-005` gets 3 and `sve-013` gets 1.
- The shortfall then reports *sve-013 unavailable 2* while 4 sve-013 copies are in stock.
- This also contradicts `computeGap`'s "exact first" rule.

Fix: put exact matches first within each price tier.
```ts
const inexact=(e:{item:InventoryItem;requestedCardId:string})=>e.item.cardId===e.requestedCardId?0:1;
edges.sort((a,b)=>a.item.priceCents-b.item.priceCents||inexact(a)-inexact(b)||compare(a.item.sku,b.item.sku)||compare(a.requestedCardId,b.requestedCardId));
```
Global cheapest-first is unchanged; only the order within a tier moves. Update the documented tie-break, and add `expect(q.lines.find(l=>l.requestedCardId==='sve-013')?.quantity).toBe(3)`.

**2. ReDoS in `parseDeck`'s `full` regex.**
`(.+?)\s+([a-z0-9-]+)\s+…$` overlaps on runs of whitespace. A line like `"1 a" + " ".repeat(99000) + "b"` fits under the 100 KB cap and costs O(m²) backtracking, about 5e9 steps. If parsing runs on a server route, that is a DoS; client-side, it freezes the tab. Fix:
```ts
const line=raw.trim().replace(/\s+/g,' '),loc={line:idx+1,raw};
if(line.length>200){errors.push(error('unresolved_line','Line is too long.',loc));continue;}
```
With single spaces, `\s+` can't backtrack and the match is linear.

**3. CSV formula escaping changes SKUs on round trip.**
Export writes `'=X`. Import trims but never strips the `'`, so the SKU becomes `'=X`. That breaks SKU identity, and re-importing a file that contains both `=X` and `'=X` produces a spurious `duplicate_sku`. Pick one fix:
- (preferred) Constrain the SKU schema to `^[A-Za-z0-9][A-Za-z0-9._:\/ -]{0,63}$`. Formula-leading SKUs can then never enter the system.
- Or, on import, strip one leading `'` when the next character is in `[=+\-@]`.

Add a round-trip test with `sku:'-A1'`.

## Should fix

- **Test depends on `DEFAULT_OPTIONS.minCondition`.** The 18→16 quote expects `sv01-196` unavailable 1, which only holds if LP stock (`sv01-196-lp`) is eligible. If the default is `NM`, CI fails with unavailable 3. Confirm `types.ts`, or pass `minCondition:'LP'` explicitly in that test.
- **Lines silently dropped in `parseDeck`.** `/^\*+/` skips any line starting with `*`, so `* 4 Dreepy TWM 128` disappears without a diagnostic. Narrow it to `/^\*+\s*$/` or to known section markers.
- **NFD "Pokémon" header.** `pok[eé]mon` misses a decomposed `é`, so that header line raises `unresolved_line`. Apply `.normalize('NFC')` to `line` before matching.
- **Unbounded diagnostics in `parseInventoryCsv`.** A 1 MB file of bad rows yields ~20k diagnostics, each carrying `raw` JSON. Cap at the first ~100 errors and add a `csv_truncated` summary. Also enforce the 2000-row limit on `rows.length - 1` before the loop, not on valid `items`.
- **Integer bounds (verify in `types.ts`).** `/^\d+$/` lets `99999999999999999999` reach the schema. Make sure `InventoryItemSchema` has `.int().max(...)` on `quantity` and `priceCents`, and `QuoteOptionsSchema.budgetCents` is `.int().nonnegative()`. Without that, `totalCents` (summed over 2000 rows) can exceed safe-integer range and `formatMoney` throws late.
- **`Object.hasOwn` needs `lib` ≥ ES2022.** Confirm `tsconfig`, or CI typecheck fails.

## Minor

- **Empty energy image.** Energy cards have `image:""`. An `<img src="">` requests the current page. Use `null` (if the type allows) or have the UI render a placeholder.
- **Case-sensitive short form.** `4 SV06-128` fails lookup. Lowercase `short[2]`, or document that ids are case-sensitive.
- **Inconsistent `parseDeck` output on error.** It returns `lines` alongside `errors`, while CSV import returns nothing on error. Callers must gate on `errors.length`. Consider returning `lines:[]` when errors exist, but the "excessive merged quantity" test expects `lines[0].quantity===70`, so change both together or document the asymmetry.

## Verified OK

- **Gap conservation:** exact owned copies are spent first, and equivalents only behind the flag, gated on `basicEnergy && equivKey`. The property test is sound.
- **No double allocation:** shared `stock` and `need` maps prevent it, and the budget greedy maximizes card count since units are sorted cheapest-first, including the zero budget and free items.
- **Condition floor:** `rank <= floor` matches NM0/LP1/MP2.
- **Copy limits:** they key on `copyKey` and exempt basic Energy. Professor's Research 189 and 190 aggregate for limits but not ownership.
- **Construction checks:** 60 cards, Basic Pokémon (category-gated), ACE SPEC, and Radiant are all summed by quantity. No legality claim is made (comment and copy agree).
- **CSV parsing:** the parser is linear; quoted, unclosed, and after-quote errors carry row numbers. Header checks cover unknown, duplicate, and missing columns, and keys are whitelisted, so there is no `__proto__` pollution via `Object.fromEntries`. Any error returns `items:[]`. Row numbers survive blank-row filtering.
- **Shopify cart URL:** the domain regex is anchored, so the attacker-suffix case returns null. `variantId` must be numeric, and sandbox and pull modes are excluded.
- **Seed arithmetic:** the collection sums to 42, and every owned count is ≤ required. Missing totals 18, and all three decks sum to 60 with a Basic.
- **Printings:** spot-checked against known set lists. Numbers, regulation marks (PAL/SVI/OBF/PAR = G, TEF/TWM = H), ACE SPEC flags (Prime Catcher, Scoop Up Cyclone), SVE numbering (002 Fire, 003 Water, 004 Lightning, 005/013 Psychic) and `TOTALS` are consistent. Image paths follow `assets.tcgdex.net/en/sv/<set>/<num>/low.webp`. I can't verify the fetch itself without `provenance.json`.



## Disposition
- Adopted exact-printing-first within equal-price tiers after root approved frozen-contract amendment. Primary price order remains cheapest first; tie is exact, SKU, requestedCardId. Added explicit exact-stock adversarial assertion.
- Normalized NFC and whitespace, bounded deck line length before regex, limited header skip to real markers, short ids case-insensitive. Added pathological99KB whitespace fixture.
- Made spreadsheet-safe SKU escaping reversible, including leading apostrophes and spaces; added round-trip fixture with =X, '=X, -A1 and spacedSKU.
- Capped CSV rows2000 and first100diagnostics plus summary; added tests. Invalid imports remain all-or-nothing.
- Confirmed shared defaults LP, ES2022 lib, integer/max schemas. Explicit LP test option.
- Empty Energy image placeholders coordinated with UI owners; all29 nonempty image URLs HEAD verified200.
- Deck parser intentionally retains valid parsed lines alongside diagnostics to support unresolved-line editing. Callers must gate purchase on parse errors/unresolved; CSV import returns no rows if any row is invalid.

Follow-up signoff received: ready for cloud CI. Root cloud integration executes 27 tests (including property tests), typecheck and build before any release claim.

## Follow-up Claude review
# Verdict: ready for cloud CI

I found no remaining must-fix defects in the code shown. One item below becomes must-fix only if your shared schema allows it.

## The three requested fixes

**1. Exact-stock tie priority: correct.** The sort is price, then exact-printing-first, then SKU, then requestedCardId. That matches the approved contract.
- Equivalence is identity, or same `equivKey` among basic Energy. Inside each class every request can use every stock item, so the class is complete-bipartite.
- In that structure, cheapest-first greedy is optimal for both units and cost.
- The tie-break stops an alternate printing from taking exact stock at equal price. A cheaper alternate still wins, as approved.
- The budget loop's `break` is valid because `stockPlan` comes out in ascending price order.
- No two edges can tie on all four keys: SKUs are unique and `aggregate` dedupes requestedCardId.

**2. Parser ReDoS: correct.**
- The whole-text size cap comes first. Each line then gets linear `trim`, `normalize` and `\s+` collapse before any backtracking regex runs.
- The `full` regex and the starred-header regex (nested `.*`) both run on 240 characters or fewer. Worst case is about 240² steps, which is fine.
- Set and number cannot contain spaces and the pattern is anchored at `# Domain implementation — Claude review

Actual Claude Code invocation reviewed engine, complete seed and tests. No local application files, dependency install or build was used. Tests are committed for cloud CI; no local passing claim.

## Reviewer response
**Verdict: request changes.** Three must-fix items, each a small change. The rest of the contract holds up on inspection.

## Must fix

**1. `priceWants` lets equivalent demand take exact stock (contract violation, wrong per-card shortage).**
The sort is price, then SKU, then `requestedCardId`. At equal price and SKU, `sve-005` sorts before `sve-013`, so it takes the `sve-013` printing first. Your own test shows this: wants `sve-005:3, sve-013:3` against stock `sve-013:4`.
- Current result: `sve-005` gets 3 and `sve-013` gets 1.
- The shortfall then reports *sve-013 unavailable 2* while 4 sve-013 copies are in stock.
- This also contradicts `computeGap`'s "exact first" rule.

Fix: put exact matches first within each price tier.
```ts
const inexact=(e:{item:InventoryItem;requestedCardId:string})=>e.item.cardId===e.requestedCardId?0:1;
edges.sort((a,b)=>a.item.priceCents-b.item.priceCents||inexact(a)-inexact(b)||compare(a.item.sku,b.item.sku)||compare(a.requestedCardId,b.requestedCardId));
```
Global cheapest-first is unchanged; only the order within a tier moves. Update the documented tie-break, and add `expect(q.lines.find(l=>l.requestedCardId==='sve-013')?.quantity).toBe(3)`.

**2. ReDoS in `parseDeck`'s `full` regex.**
`(.+?)\s+([a-z0-9-]+)\s+…$` overlaps on runs of whitespace. A line like `"1 a" + " ".repeat(99000) + "b"` fits under the 100 KB cap and costs O(m²) backtracking, about 5e9 steps. If parsing runs on a server route, that is a DoS; client-side, it freezes the tab. Fix:
```ts
const line=raw.trim().replace(/\s+/g,' '),loc={line:idx+1,raw};
if(line.length>200){errors.push(error('unresolved_line','Line is too long.',loc));continue;}
```
With single spaces, `\s+` can't backtrack and the match is linear.

**3. CSV formula escaping changes SKUs on round trip.**
Export writes `'=X`. Import trims but never strips the `'`, so the SKU becomes `'=X`. That breaks SKU identity, and re-importing a file that contains both `=X` and `'=X` produces a spurious `duplicate_sku`. Pick one fix:
- (preferred) Constrain the SKU schema to `^[A-Za-z0-9][A-Za-z0-9._:\/ -]{0,63}$`. Formula-leading SKUs can then never enter the system.
- Or, on import, strip one leading `'` when the next character is in `[=+\-@]`.

Add a round-trip test with `sku:'-A1'`.

## Should fix

- **Test depends on `DEFAULT_OPTIONS.minCondition`.** The 18→16 quote expects `sv01-196` unavailable 1, which only holds if LP stock (`sv01-196-lp`) is eligible. If the default is `NM`, CI fails with unavailable 3. Confirm `types.ts`, or pass `minCondition:'LP'` explicitly in that test.
- **Lines silently dropped in `parseDeck`.** `/^\*+/` skips any line starting with `*`, so `* 4 Dreepy TWM 128` disappears without a diagnostic. Narrow it to `/^\*+\s*$/` or to known section markers.
- **NFD "Pokémon" header.** `pok[eé]mon` misses a decomposed `é`, so that header line raises `unresolved_line`. Apply `.normalize('NFC')` to `line` before matching.
- **Unbounded diagnostics in `parseInventoryCsv`.** A 1 MB file of bad rows yields ~20k diagnostics, each carrying `raw` JSON. Cap at the first ~100 errors and add a `csv_truncated` summary. Also enforce the 2000-row limit on `rows.length - 1` before the loop, not on valid `items`.
- **Integer bounds (verify in `types.ts`).** `/^\d+$/` lets `99999999999999999999` reach the schema. Make sure `InventoryItemSchema` has `.int().max(...)` on `quantity` and `priceCents`, and `QuoteOptionsSchema.budgetCents` is `.int().nonnegative()`. Without that, `totalCents` (summed over 2000 rows) can exceed safe-integer range and `formatMoney` throws late.
- **`Object.hasOwn` needs `lib` ≥ ES2022.** Confirm `tsconfig`, or CI typecheck fails.

## Minor

- **Empty energy image.** Energy cards have `image:""`. An `<img src="">` requests the current page. Use `null` (if the type allows) or have the UI render a placeholder.
- **Case-sensitive short form.** `4 SV06-128` fails lookup. Lowercase `short[2]`, or document that ids are case-sensitive.
- **Inconsistent `parseDeck` output on error.** It returns `lines` alongside `errors`, while CSV import returns nothing on error. Callers must gate on `errors.length`. Consider returning `lines:[]` when errors exist, but the "excessive merged quantity" test expects `lines[0].quantity===70`, so change both together or document the asymmetry.

## Verified OK

- **Gap conservation:** exact owned copies are spent first, and equivalents only behind the flag, gated on `basicEnergy && equivKey`. The property test is sound.
- **No double allocation:** shared `stock` and `need` maps prevent it, and the budget greedy maximizes card count since units are sorted cheapest-first, including the zero budget and free items.
- **Condition floor:** `rank <= floor` matches NM0/LP1/MP2.
- **Copy limits:** they key on `copyKey` and exempt basic Energy. Professor's Research 189 and 190 aggregate for limits but not ownership.
- **Construction checks:** 60 cards, Basic Pokémon (category-gated), ACE SPEC, and Radiant are all summed by quantity. No legality claim is made (comment and copy agree).
- **CSV parsing:** the parser is linear; quoted, unclosed, and after-quote errors carry row numbers. Header checks cover unknown, duplicate, and missing columns, and keys are whitelisted, so there is no `__proto__` pollution via `Object.fromEntries`. Any error returns `items:[]`. Row numbers survive blank-row filtering.
- **Shopify cart URL:** the domain regex is anchored, so the attacker-suffix case returns null. `variantId` must be numeric, and sandbox and pull modes are excluded.
- **Seed arithmetic:** the collection sums to 42, and every owned count is ≤ required. Missing totals 18, and all three decks sum to 60 with a Basic.
- **Printings:** spot-checked against known set lists. Numbers, regulation marks (PAL/SVI/OBF/PAR = G, TEF/TWM = H), ACE SPEC flags (Prime Catcher, Scoop Up Cyclone), SVE numbering (002 Fire, 003 Water, 004 Lightning, 005/013 Psychic) and `TOTALS` are consistent. Image paths follow `assets.tcgdex.net/en/sv/<set>/<num>/low.webp`. I can't verify the fetch itself without `provenance.json`.



## Disposition
- Adopted exact-printing-first within equal-price tiers after root approved frozen-contract amendment. Primary price order remains cheapest first; tie is exact, SKU, requestedCardId. Added explicit exact-stock adversarial assertion.
- Normalized NFC and whitespace, bounded deck line length before regex, limited header skip to real markers, short ids case-insensitive. Added pathological99KB whitespace fixture.
- Made spreadsheet-safe SKU escaping reversible, including leading apostrophes and spaces; added round-trip fixture with =X, '=X, -A1 and spacedSKU.
- Capped CSV rows2000 and first100diagnostics plus summary; added tests. Invalid imports remain all-or-nothing.
- Confirmed shared defaults LP, ES2022 lib, integer/max schemas. Explicit LP test option.
- Empty Energy image placeholders coordinated with UI owners; all29 nonempty image URLs HEAD verified200.
- Deck parser intentionally retains valid parsed lines alongside diagnostics to support unresolved-line editing. Callers must gate purchase on parse errors/unresolved; CSV import returns no rows if any row is invalid.

. So the lazy name capture still resolves names like "Iron Hands ex PAR 70" correctly.

**3. SKU formula-escape identity: correct for SKU.**
- Export adds `'` exactly when the value matches `^[=+\-@\t\r']|^\s+[=+\-@]`.
- Import removes it exactly when the value matches `^'` followed by the same class.
- `'` is in the export class, so an unprefixed export never starts with `'`. That makes the inverse unambiguous, and the SKU is never trimmed.
- One known limit: a hand-made CSV with a literal `'=X` SKU imports as `=X`. That follows from the convention, not from a bug.

## Conditional must-fix (check `types.ts`)

**`variantId` escaping is asymmetric.** `exportInventoryCsv` runs `cell()` on `variantId` too, but import only un-escapes `sku`.
- If `InventoryItemSchema.variantId` accepts any string, a value like `-123` exports as `'-123` and comes back changed.
- **Fix:** constrain the schema to `/^[1-9]\d{0,19}$/`, which `shopifyCartUrl` already requires. Or apply the same inverse to `variantId` on import.
- If the schema already constrains it, this is a non-issue.

## Should-fix (not blocking)

- **The whitespace test doesn't hit the 240-character guard.** `'1 a'+' '.repeat(99000)+'b'` collapses to `1 a b` before the length check. Add a case with 241 non-space characters and assert the "exceeds 240" message.
- **Basic Energy name assumption.** `energyNameMatches` strips `Basic ` only from the input, not from `card.name`. If the placeholder Energy names are "Basic Psychic Energy", the `{P}` form will fail with `name_mismatch`. The existing CRLF test will catch this in CI, so it is not blocking.
- **`parseDeck` diagnostics are uncapped.** 100 KB of `x\n` gives about 50k errors. Use the same 100-plus-truncated pattern as the inventory parser.
- **`parseStrip` has no input length cap.** All its regexes are linear, so this is only a UI or performance concern.
- **Nits.**
  - The deck size check counts UTF-16 code units but the message says "100 KB".
  - The short form `[a-z0-9]+-[a-z0-9]+` takes names like `1 Ho-Oh` and reports `unknown_card` rather than a format hint.

## Not verifiable from this paste

I relied on your statements for `CONDITION_RANK` direction (NM = 0), the Zod bounds and optional handling, and the seed data and Energy names. The tests constrain most of these. CI is the real check.



## Follow-up disposition
The conditional variantId concern is already prevented by shared schema `/^[1-9][0-9]{0,19}$/`. No remaining must-fix findings. Bounded diagnostic presentation and richer OCR inputs remain optional hardening, with API quotas enforcing release bounds. No real photo accuracy or live Shopify-store end-to-end verification is claimed.

