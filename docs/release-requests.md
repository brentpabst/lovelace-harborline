# Explicit release requests

Published stable versions remain immutable. Manual workflow dispatch on main and explicit stable tag pushes on main history remain supported. If dispatch is unavailable, a maintainer can authorize a release by reviewing and merging an explicit change to `.github/release-request.json` on main.

The marker is JSON with a stable version string and optional boolean `publishWiki` (default false). Example only:

```json
{ "version": "v0.1.0", "publishWiki": false }
```

Do not add this file for a real version merely to test the workflow. The requested version must be new, stable and greater than every existing stable release. For future releases change the version in the committed marker; changing its Wiki flag alone is not a release request. An unrelated push to main does not trigger this path. An invalid, removed or unchanged marker fails closed. GitHub tag pushes do not evaluate path filters; the stable tag trigger remains independent.

The same release job verifies the exact checked-out source is merged into main, checks the current native Wiki provenance, runs existing unit and disposable HA gates with pinned Calendar Card Pro, and builds/tests the exact Marketplace ZIP after the last rebuild. Publication runs only after verification, checks the artifact hash again, refuses duplicate or older versions, and creates a tag only if missing. An existing tag must resolve to the validated commit; no tag is ever moved. All release events share a single serialization group.

If `publishWiki` is explicitly true in a main marker request, a separate job runs the existing guarded Wiki staging and publication script after release success from the exact validated release commit. It has only the repository contents permission needed to write and uses the same reviewed 70 native captures. A Wiki push failure does not roll back the already completed release; inspect its error and, if necessary, use the existing trusted manual Wiki sync. The job never force-pushes. Manual releases do not opt in to Wiki publication via a retained marker.

The marker is an authorization mechanism, not a scheduler. Review all associated source and captured documentation before creating the version request. Consult Actions for the actual validation and publication outcome; a committed marker alone is not a published release.
