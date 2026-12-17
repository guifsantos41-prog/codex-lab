#!/usr/bin/env bash
set -euo pipefail

report=$(mktemp)
trap 'rm -f "$report"' EXIT
npm test -- --experimental-test-coverage --test-isolation=process \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=./scripts/ci/node-report.mjs --test-reporter-destination="$report"
node scripts/ci/check-results.mjs node "$report"
