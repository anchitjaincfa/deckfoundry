# Release — October26,2026
## Deployed application
- UI: https://deckfoundry-virid.vercel.app
- Read-only embed route: https://deckfoundry-virid.vercel.app/embed
- Private GitHub repository: https://github.com/anchitjaincfa/deckfoundry
- Tested/deployed application source:9a5e1dd959c49f4bcceae0c511973ea9fc9bccff
- Vercel READY deployment:dpl_7gDsFnpXJVDpphdbwSQ2jbUNR8HJ
- Subsequent documentation commits do not alter application code.

## Recorded evidence
[Cloud verification40453853943](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40453853943) succeeded:35 domain/OCR safety tests,20 real-PostgreSQL cases,8 e2e cases total across desktop Chromium and390px mobile WebKit. Separate passing gates: strict TypeScript, nativeNodeNext compile, nativeNode ESM API import, restricted-role CREATE TABLE denial and Vite build.
[Production migration40451640358](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40451640358) and [cleanup40452091140](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40452091140) succeeded.
[Live API smoke40454388311](https://github.com/anchitjaincfa/deckfoundry/actions/runs/40454388311) succeeded using the canonical public alias, with no Vercel bypass header: role restriction, health, positive own-read/cross-player denials, quote ownership, idempotency, exact stock deduction/restoration, stale saves, request history/privacy, changed-price reconfirmation, cancellation, key rotation and workspace saves.
Anonymous native health response: `{"ok":true,"database":true,"runtimeRestricted":true}`.

Production API smoke uses newly generated QA players and an isolated7-day sandbox; the immutable public example shop and other visitors’ stores are not mutated. Synthetic player fixtures expire90days idle. No bearer keys or database passwords are logged.

## Known boundaries
34-card curated catalogue,3 example decks; sample holdings, inventory and USD prices. Experimental on-device OCR with no real-photo accuracy benchmark. Format legality unchecked. Shopify adapter requires real merchant setup and has no live-store E2E evidence. No actual payments, identity account recovery or restock emails. Lost keys without backup cannot be recovered.

The browser permission system declined live-site navigation. No retry or workaround was attempted. Manual production visual inspection, live UI/browser behavior, embed headers and production-origin OCR loading remain unverified in a live browser. Cloud UI tests passed; live checks are API-only.

## Claude final evidence review
# Release review: DeckFoundry @ 9a5e1dd

**Verdict:** I see no concrete release blocker in the evidence. With the wording fixes below, the handoff is accurate.

## Handoff wording fixes

1. **"63 cloud tests."** 35 + 20 + 8 = 63, so the count holds. The DDL-denial check, TypeScript, NodeNext compile, ESM import and Vite build are separate gates. Call them "build/compile gates" so nobody reads them as tests or double-counts them.
2. **"8 Chromium/WebKit e2e."** Say whether that is 8 cases total or 8 per engine. "8 e2e cases across Chromium and WebKit at 390px" is unambiguous.
3. **UI link.** Present it as "deployed UI (not visually verified in production)." The API smoke proves the API, the database and the role boundaries. It does not prove the production page renders. Production-only failures would go uncaught:
   - asset paths or SPA rewrites
   - CSP or embed headers
   - Tesseract worker/WASM loading from the production origin
   - client env vars

   Don't let any summary line say "verified live" without the "API-only" qualifier.
4. **"Real local OCR."** Clarify that "local" means on-device in the CI browser, not production. Keep "experimental, no real-photo accuracy benchmark" next to every OCR mention.
5. **Format legality.** Confirm the handoff and UI copy never say "legal deck" or "tournament-ready."
6. **Key backups.** State plainly that a lost private key cannot be recovered, not just that "backups are user-managed."

## Things to confirm before sending (evidence gaps, not blockers)

- **Alias.** Check that the canonical alias resolves to `dpl_7gDsFnpXJVDpphdbwSQ2jbUNR8HJ`, not just that the deployment is READY. Check that the health call and smoke run 40454388311 hit that alias without a Vercel protection-bypass header. If they used a bypass, the public may not be able to reach the link.
- **Smoke data.** The production smoke created players, quotes and holds in the production database. Confirm they were cleaned up or are isolated, so demo users don't see test artifacts.
- **Debate log.** Confirm the plan and the four-debate log are committed at 9a5e1dd, since the handoff points to them.
- **Repo visibility.** Confirm the repo is private via the API (`private: true`), not by assumption.

**Optional:** an HTTP-only check (index.html plus asset 200s, OCR worker URL reachable) would narrow the production-UI gap. Label it as HTTP-level, not a browser test, and get the user's OK first given the earlier browser denial.

Nothing in the evidence contradicts the boundary claims: curated 34-card catalogue, fictional data, no payments, Shopify unproven, DML-only runtime credentials.


## Disposition
Count is63 tests total (35+20+8); compile/build/privilege gates are additional. Source/debate logs are committed. Repository privacy was confirmed through GitHub API. Anonymous health and API smoke used the canonical alias without authentication bypass. QA data is isolated. No optional HTTP page/asset inspection was performed after the browser denial. Handoff must state the production UI verification limit and prototype data scope.
