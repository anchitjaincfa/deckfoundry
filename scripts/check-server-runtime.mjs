import assert from 'node:assert/strict';
// This must run with native Node, not tsx or Vitest: production preserves ESM
// specifiers and cannot resolve an extensionless relative import.
const entry=await import(new URL('../.server-check/api/index.js',import.meta.url));
assert.equal(typeof entry.default,'function','The compiled Vercel API must export a handler');
console.log('Native Node ESM API import passed');
