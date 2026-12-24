# Contributing

```sh
npm install
npm test               # tsc -b, then vitest
npm run check:examples
```

- Packages live in `packages/*`, are ESM (except `@test-strategy-guard/runtime`, which is CommonJS so Jest can load it)
  and build with TypeScript project references (`tsc -b`).
- Tests live in `packages/<name>/test/*.test.ts` and run against the built packages, so `npm test` builds first.
- Core stays framework-free. Framework, workspace and runner knowledge goes in adapters.
- New checks ship as `warn` first and become `error` in the next major release.
- Every rule needs a message that says what to do, not just what is wrong.
