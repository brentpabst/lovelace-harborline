# CI feedback architecture

Issue #209: benchmark before optimizing. The primary PR check separates quality and browser lanes. Native HA is partitioned across six isolated jobs; standalone native cards share one verified build. Optional dependency and historical proof coverage remains intact while overlapping demo tests are evaluated.
No release gate or protected branch policy changes.

## Current graph

    static-unit-wiki (format, types, unit, Wiki, source guard) ----+
                                                                  |
    build-artifacts -> browser matrix-----------------------------+-> Merge gate: code and component tests
                       portable (Chromium)      |
                       standalone (Chromium)                     |
                       webkit (first paint, controls, targeted package checks) ---+

Native HA and demo jobs run independently. The native workflow has six isolated
disposable HA jobs (phone/tablet, desktop, camera/all-form editors, two device editor shards, gallery). The comprehensive
width/palette matrix is partitioned exactly once; the local/release default
still runs all checks sequentially. The native dashboard and gallery merge gate depends on all
six shards and merges their verified PNGs and complete 18 measurement rows.
The full gallery manifest must identify the precise source, runtime and theme;
all expected images, hashes, dimensions and loaded font roles are checked.

On a source change requiring new Wiki images, the Wiki check can fail while
browser jobs give functional feedback on the same exact commit. All three
primary lanes must succeed before the aggregate merge check becomes green.
A skipped, canceled, failed, or missing lane is not success.

One clean compilation in the build job produces the validated Marketplace and
all 17 standalone archives. Both packaging entry points retain their existing
build-and-verify defaults when called outside CI. The primary browser and
standalone native workflows each share a single per-run producer; consumers
verify checkout revision and complete file digests and refuse extra or
missing files. Six standalone groups each execute three fresh, isolated HA containers and browser registries, reusing only the verified package files and local immutable HA image. The aggregate gate verifies all 18 exact scenario receipts and all eight original visual artifacts (including optional theme/graph cases). Each independently subscribed browser lane emits its own visual evidence; the aggregate preserves the combined original gallery name and its WebKit subdirectory. No cross-run test result
reuse is enabled yet.

## Measured baseline

Source pass on PR #217 (corrected source and stale Wiki): 22 jobs, 10m22s
critical runner path, 51.0 summed runner minutes. Its docs-only gallery
commit, unchanged runtime, repeated 22 jobs for 10m10s critical runner path
and approximately 56.1 runner minutes. The real WebKit regression surfaced
only in the second pass because the Wiki check stopped the first package
job. These are log timestamp durations, excluding queues and billing
rounding. See #209 for exact runs and the complete workflow inventory.

The stock and Harborline demo runs each partition into dashboard, camera/all-form editor, and two device-editor shards. Device cases retain their original global case index and light/dark assignment, so the two independent disposable HA jobs together execute every original case exactly once, with the same feature and safety assertions. Per-shard case receipts are required after saving/reopening and checking that no device service was called. The original per-theme aggregate checks and screenshot artifacts are retained; proof validation rejects incomplete device or screenshot coverage. The local/release default still runs the unpartitioned suite.

## Follow-up

- Measure each lane and critical path against this baseline on real hosted
  runs; record comparable source and documentation-only cases.
- Measure the six native shard timings and confirm separate HA instances preserve all fixture and state contracts.
- Reconcile remaining demo setup and overlapping stock/themed checks; reuse exact artifacts wherever safe. Prefer focused unit and mocked component tests
  for logic and UI behavior; retain real HA for actual integration contracts.
- Establish fail-closed provenance before reusing results from a docs-only
  commit. Relevant changes in source, tests, fixtures, workflow, tooling,
  theme, or HA must invalidate reuse.
- Rollback: revert the isolated workflow, packaging and regression-test commits, restoring
  the existing serial job with no changes to publish controls or runtime.

Reference: [Home Assistant frontend testing](https://contributors.home-assistant.io/frontend/development/testing/),
[Playwright parallelism](https://playwright.dev/docs/test-parallel),
and [Mushroom workflows](https://github.com/piitaya/lovelace-mushroom/tree/main/.github/workflows).

## Reading the Checks tab

- **CI: Code quality and component tests** includes the compilation, unit, browser and Wiki validation lanes; the aggregate merge gate summarizes their outcomes.
- **CI: Native Home Assistant dashboard** runs the actual disposable HA fixture in independent phone/tablet, desktop, editor and gallery checks, then verifies and combines their proof.
- **CI: Individual card installation** builds standalone archives once and installs each independently, including optional graph/theme variants.
- **CI: Demo dashboard and theme compatibility** and **CI: Header with optional Mushroom** distinguish external compatibility coverage from main dashboard checks.
- **Release: Harborline Marketplace package** and **Publish: Reviewed card Wiki** are publication workflows, not routine PR checks.

Only display labels changed in #219; workflow file paths, job IDs, commands, conditions, artifacts, and publication gates are unchanged. Public main-branch metadata and active rules reported no required protected status contexts at the time of review; no branch rules were altered.
