# Runtime strict TypeScript migration

Harborline keeps `tsconfig.runtime.json` on `strict: false` while tests and tooling use strict checking. Issue [#342](https://github.com/brentpabst/lovelace-harborline/issues/342) tracks incremental strict coverage for production runtime modules.

## Measured debt (main `fc620b50`)

On the pinned TypeScript 5.9.3 compiler:

```bash
node node_modules/typescript/bin/tsc -p tsconfig.runtime.json --noEmit --pretty false --strict
```

That reports **668** strict diagnostics across **20** files. The fixture records per-file and per-code buckets derived from the pinned compiler on main `fc620b50` (includes TS2783, TS7017, TS2488, TS7034, TS7005, TS7019). Tranche 1 removes **0** of that debt; it only adds boundary helpers and a strict slice.

`scripts/runtime-strict-debt.ts` parses `src/` diagnostics only, rejects unparsed compiler output, and powers the fail-closed ratchet in tests.

## Tranche 1 — HA data boundary helpers

`tsconfig.runtime.strict-tranche1.json` compiles these modules with `strict: true`:

- `entity-id.mts`, `ha-attributes.mts`, `weather-reading.mts`, `recorder-history.mts`
- `device-entities.mts` and its locale/editor dependencies
- `types.d.ts` (structural HA contracts; entity `attributes` remain `Record<string, any>` until a later tranche)

Local and CI checks (add the tranche step beside `typecheck:runtime` in `.github/workflows/ci.yaml` when workflow edits are permitted):

```bash
npm run typecheck:runtime:strict-tranche1
```

`npm run check` already runs `tests/strict-runtime-typescript.test.ts`, which enforces tranche 1 and the strict-debt ceiling.

`ha-attributes.mts` centralizes `unknown`-safe reads for integration-defined attributes. `EntityState.attributes` stays loosely typed globally so non-strict runtime typecheck is unchanged; migrated modules narrow at the boundary.

## Suggested later tranches

| Tranche | Scope                                                                           | Approx. strict errors (baseline) |
| ------- | ------------------------------------------------------------------------------- | -------------------------------- |
| 2       | `localization/*`, `ui/markup.mts`, `ui/heading-status.mts`, small `ui/*` shells | measure after tranche 1          |
| 3       | Weather stack (`current-weather`, `station-weather`, ambient asset)             | ~230+                            |
| 4       | Security (`security-entry-base`, cameras, activity)                             | ~160+                            |
| 5       | Appliances, climate, hockey, team tracker                                       | remainder                        |

Do not toggle global `strict: true` on `tsconfig.runtime.json` until the full runtime tree passes `npm run typecheck:runtime:strict-debt` with zero diagnostics.

## Regression guard

`tests/strict-runtime-typescript.test.ts` asserts:

1. Tranche 1 strict typecheck passes.
2. Full-runtime strict debt does not introduce new files or TS codes, and does not increase any per-file or per-code bucket (decreases allowed).
