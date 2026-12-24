#!/usr/bin/env bash
set -euo pipefail
cd ci-artifacts
test "$(cat revision)" = "$(git rev-parse HEAD)"
sha256sum --check --strict manifest.sha256
find dist release -type f -print0 | sort -z | xargs -0 sha256sum | cmp - manifest.sha256
cd ..
test ! -e dist && test ! -e release
mv ci-artifacts/dist ci-artifacts/release .
