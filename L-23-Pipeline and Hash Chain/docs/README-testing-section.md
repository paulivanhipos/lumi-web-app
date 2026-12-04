## Running the tests

Requires Node.js 20 or newer (we use the built-in test runner, so there is nothing extra to install).

```
npm test
```

This single command runs every test in `tests/`:

| File | What it tests |
|---|---|
| `tests/pipeline.test.js` | The entry pipeline: `validateEntry`, `normalizeEntry`, `buildEntry`, `processEntry` (normal and edge cases) |
| `tests/hashChain.test.js` | The hash chain, including 9 kinds of tampering (edited content, forged hash, deleted / reordered / inserted blocks, changed hash or index, deleted last block, malformed blocks) |

To run one file only: `node --test tests/hashChain.test.js`

If a test fails, log it as a bug in Kaneo (see `docs/bug-report-template.md`) and assign it to the owner of that code.
