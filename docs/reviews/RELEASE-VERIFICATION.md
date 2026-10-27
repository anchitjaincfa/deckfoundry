# Claude release verification review

# Review: proposed fixes

**Verdict:** Both fixes are valid and neither weakens a test. Two items block release; the rest can wait.

## (a) Accessibility: valid

- **Contrast.** I computed both ratios against white. `#58684d` is about 6.0:1 and white on `#b74b22` is about 5.2:1, so both clear 4.5:1. If `.eyebrow` also sits on a tinted or dark panel, axe checks it when the page renders. It does not check `:hover`/`:focus` CTA colours, so confirm those by hand.
- **Brand link.** Removing the `aria-label` is the right fix for label-content-name-mismatch. The accessible name becomes "DeckFoundry", which matches the visible text. Hiding the decorative "D" mark and the tagline is acceptable.

## (b) Lifecycle filter: valid, not weakening

The default Open filter is intended to hide released rows, so switching to `all` before asserting tests the real behaviour. You also kept the player-side `.status-released` count and the cloud-save checks, which hold the test to the same standard.

## Blockers

1. **No green re-run is shown.** The last real result is 4 of 8 passing. Release needs 8 of 8 on both Chromium and WebKit after these edits, including the axe pass.

2. **The released assertion can pass falsely.** `getByText('released',{exact:true}).first()` matches any released row, seeded or old. Scope it to this request:
   ```ts
   const code = (await page.locator('.pickup-code').textContent())!.trim();
   // ...after selectOption('all'):
   await expect(page.getByRole('row').filter({hasText: code})).toContainText('released');
   ```
   Optionally, also assert the row is gone from the Open view before you switch filters. That proves the default filter works as intended.

## Not blockers, but the test titles overclaim

- **"stock-safe":** no assertion checks that stock comes back after Release. Read the Dragapult quantity in the shop before Accept and after Release.
- **"never auto-adds":** the OCR test never checks that the collection quantity stays the same after the photo is read.
- **Axe coverage:** axe runs only on the collection view. Shop console, the request dialog and `/embed` are not scanned.
- **Deck import fixture:** the input comes from `exportDeck`, so this is a round-trip through the app's own serializer. A shared bug in export and parse would still pass. A literal decklist string would catch format drift.
  - The dynamic `import(...).cards` is redundant. Add `cards` to the static import.

Fix blocker 2, re-run on both browsers, and attach the 8/8 report. Then this is shippable.


## Disposition and cloud evidence
Contrast fixes retained; axe now passes. Status control targeted explicitly within merchant request section; history assertion scoped to the exact created pickup code, and player activity uses the same code. OCR test also asserts collection completion remains unchanged before confirmation. All earlier clinical claims limited to synthetic pipeline (not real-photo accuracy).

Cloud verification [40452981844](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40452981844) is GREEN at source commit0cd7ae4519b0f358515caf85eb1c71397983e2ad: strict TypeScript,35 domain/scanner tests,20 real-Postgres tests, actual restricted-role DDL denial, production build,8 desktopChromium/mobileWebKit browser tests. Production migration and daily cleanup smoke passed. Live deployment smoke remains a separate required gate, recorded in RELEASE.md when complete.
