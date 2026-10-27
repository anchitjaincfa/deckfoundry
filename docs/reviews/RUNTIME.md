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
