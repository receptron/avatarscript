# CLAUDE.md — avatarscript

Working notes for AI coding agents in this repo. What the project is and how to use it are in
**README.md**; the design and milestones are in **PLAN.md**.

## TypeScript

- **Package manager: yarn** (yarn.lock; no package-lock.json). Add dependencies with `yarn add` /
  `yarn add --dev`; don't hand-edit the dependency lists in package.json.
- Run after changes: `yarn format`, `yarn lint`, `yarn typecheck`, `yarn test`, and — when packaging, the engine bundle or
  rendering is affected — `yarn test:render` (headless Chrome; kept out of `yarn test`) and `scripts/smoke.sh avatars/ani`, the same
  pack-install-render check CI runs (`.github/workflows/ci.yml`).
- **Type-checking covers the whole repo only if the tsconfig says so.** `tsconfig.json` includes
  `src`, `tests`, `scripts` and `examples`. A new top-level folder of `.ts` files must be added there, or
  nothing type-checks it and nothing tells you.
- **Tests must run without API keys.** Mock external services (the TTS adapters have
  `mockTts()`); a test that calls a real API is not a unit test here.
- **Import modules at module scope in tests, never inside a test.** An `await import(...)` inside
  an `it` (or a helper it awaits) loads the module's whole graph during that test, and the first
  test to reach it is billed that time against the test timeout — it looks slow, and on a loaded
  runner it times out, though the test itself was never the slow part. Collection has no
  per-test budget. The exception is a module that must be evaluated after a non-hoisted mock
  (`vi.doMock`, `vi.resetModules`); `vi.mock` is hoisted and needs no such thing.
- **Share a type or value that two places decide from; never mirror it.** When two parts of the
  code (or the library and the CLI) depend on the same shape, constant or enum, it lives in one
  module both import — not in two copies with a "keep these in sync" comment. When the two
  genuinely differ, share the common core and keep each side's extras local, with a test that
  pins the difference.
- **Validate untyped data with zod; never cast it.** JSON files, provider responses and cache
  entries go through a zod schema (`parseJson` / `check` in `src/json.ts`) where they enter, and
  their TypeScript type is `z.infer` of that schema, so the check and the type cannot drift apart.
  `as` casts and `!` are lint errors (tests excepted); narrow instead.
- **Lint warnings do not exist here.** `eslint.config.js` raises every preset rule to error, as in
  mulmoterminal. A rule that must not fail the build is turned off by name, for the files it
  concerns, with the reason; inline `eslint-disable` comments are not used.
- **Make a missing case a type error.** Write per-member tables as `Record<Union, …>` (as
  `MESH_MOUTH: Record<Viseme, MeshMouth>` does) and type a name that must refer to something real
  with that union, so adding a member without handling it fails `typecheck` instead of being
  silently skipped.

## Process

- **Releasing:** both packages get the same version in a PR (`package.json`, `gui-plugin/package.json`
  and its peer `^<version>`), with the entry in `docs/ChangeLog.md`. Once it is merged, the user
  runs `yarn release` on a clean, up-to-date main: it publishes whichever package npm does not
  have at that version (the library first, then the plugin) and tags `avatarscript@<version>`.
  `yarn release --dry-run` checks and packs without publishing. Publishing is the user's to do.
