# CI feedback architecture

Issue #209: benchmark before optimizing. This first change splits the primary
PR check into independent quality and browser lanes. It intentionally leaves
the native HA, optional dependency, historical proof, Wiki publication and
release workflows intact while their overlapping assertions are inventoried.
No release gate or protected branch policy changes.

## Current graph

    static-unit-wiki (format, types, unit, Wiki, source guard) ----+
                                                                  |
    build-artifacts -> browser matrix-----------------------------+-> build-and-tests (24)
                       portable (Chromium + selected WebKit)      |
                       standalone (Chromium)                     |
                       webkit (first paint, generic controls) ---+

Native HA and demo jobs run independently as before. On a source change that
requires new Wiki images, the Wiki check can fail while browser jobs still
give functional feedback on the same exact commit. All three primary lanes
must succeed before the existing required check becomes green. A skipped,
canceled, failed, or missing lane is not success.

The build job produces the validated Marketplace and standalone archives in
one job. The existing two package entry points each compile; their exact
build manifests are compared before combining their output. Downstream jobs
receive the same immutable per-run artifact, verify checkout revision and
all file checksums, and refuse extra or missing files. The package and
standalone entry points do not yet share a single compilation; extracting
that common build remains a later improvement. No cross-run cache of passed
tests is used.

## Measured baseline

Source pass on PR #217 (corrected source and stale Wiki): 22 jobs, 10m22s
critical runner path, 51.0 summed runner minutes. Its docs-only gallery
commit, unchanged runtime, repeated 22 jobs for 10m10s critical runner path
and approximately 56.1 runner minutes. The real WebKit regression surfaced
only in the second pass because the Wiki check stopped the first package
job. These are log timestamp durations, excluding queues and billing
rounding. See #209 for exact runs and the complete workflow inventory.

## Follow-up

- Measure each lane and critical path against this baseline on real hosted
  runs; record comparable source and documentation-only cases.
- Profile native HA component, editor, and gallery cases separately; preserve
  state isolation and all fixture/engine/viewport coverage when sharding.
- Reconcile redundant demo/standalone setup and build work; reuse exact
  artifacts wherever safe. Prefer focused unit and mocked component tests
  for logic and UI behavior; retain real HA for actual integration contracts.
- Establish fail-closed provenance before reusing results from a docs-only
  commit. Relevant changes in source, tests, fixtures, workflow, tooling,
  theme, or HA must invalidate reuse.
- Rollback: revert this isolated workflow and regression-test change, restoring
  the existing serial job with no changes to publish controls or runtime.

Reference: [Home Assistant frontend testing](https://contributors.home-assistant.io/frontend/development/testing/),
[Playwright parallelism](https://playwright.dev/docs/test-parallel),
and [Mushroom workflows](https://github.com/piitaya/lovelace-mushroom/tree/main/.github/workflows).
