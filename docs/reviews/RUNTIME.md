# Native Node ESM runtime correction

Production failed with ERR_MODULE_NOT_FOUND for the extensionless api/index.js → server/router import. The previous cloud suite used Vite/Vitest/tsx resolution, which hid native Node ESM behavior.

Changed thirteen relative import/re-export specifiers throughout the deployed API transitive chain to explicit .js, including shared domain and seed dependencies. TypeScript resolves these specifiers to .ts sources; emitted Node ESM resolves actual .js files. Business logic is unchanged.

Added tsconfig.server.json to emit the server chain with NodeNext module/resolution into ignored .server-check/. Added scripts/check-server-runtime.mjs, executed with plain node, to import the compiled API and assert a default handler. This exercises the real transitive ESM graph without invoking database operations.

Cloud regression commands:

```sh
npx tsc -p tsconfig.server.json
node scripts/check-server-runtime.mjs
```

No local checkout, dependencies or build used. No browser or deployed UI access attempted. Actual narrow Claude review is running; its result will be retained here in a follow-up docs commit. Root wires the cloud check and verifies production through authorized API diagnostics.


## Actual Claude runtime review
**Verdict: the fix is correct, and I see no concrete blocker in the diff shown.**

**Fix**
- Every relative hop on the chain now carries an explicit `.js` extension: `api → router → service/db/errors → types/seed/domain`.
- Under NodeNext, TS maps `.js` to `.ts` and emits the specifier unchanged. Vite resolves `.js` to `.ts` too, so the frontend is unaffected.
- `import type` lines are erased at emit, so their extensions don't matter at runtime. They are harmless and consistent.
- No logic changes are visible. The `domain.ts` comment line is context only.

**Regression approach**
- `tsc -p tsconfig.server.json` is the real guard. NodeNext rejects extensionless relative imports at compile time (TS2835), so any future regression fails the typecheck before runtime.
- The native `node` import adds proof that the full ESM graph resolves, including third-party packages. tsx and Vitest can't give that.
- `include` only lists roots. tsc follows imports, so a new server dependency outside the list is still checked.

**Conditions to verify (not blockers in the shown diff)**
1. **CI wiring isn't shown.** It must run `tsc -p tsconfig.server.json && node scripts/check-server-runtime.mjs` as a failing step. Add `.server-check/` to `.gitignore` and `.vercelignore`.
2. **`import {Pool} from 'pg'`**: if pg is older than 8.15 (no ESM wrapper), native Node throws "Named export 'Pool' not found" even though TS accepts it. Your node check will catch this. If it fires, fix it with a default import and destructuring.
3. **Top-level side effects in `db.ts`**: if it throws on a missing `DATABASE_URL` at import time, the check fails in CI. Set a dummy URL there.
4. **Vercel bundles with its own tracer, not tsc.** After deploy, hit one API route in production to confirm.



Disposition: CI commands handed to root for mandatory cloud wiring; .server-check ignored in Git and Vercel. pg8.23.1 provides native ESM support. db.ts performs no top-level connection-string lookup or connection, so native import does not require a dummy URL. Production API smoke remains required after Vercel redeploy. No deployed UI/browser access attempted.
