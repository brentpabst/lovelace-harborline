#!/usr/bin/env bash
set -euo pipefail
node scripts/package-test-artifacts.ts
mkdir ci-artifacts
cp -r dist release ci-artifacts/
cd ci-artifacts
git rev-parse HEAD > revision
find dist release -type f -print0 | sort -z | xargs -0 sha256sum > manifest.sha256
