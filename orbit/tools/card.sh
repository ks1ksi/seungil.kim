#!/usr/bin/env bash
# Only the optional artwork build needs playwright-core and its Chromium browser.
set -euo pipefail
cd "$(dirname "$0")/.."
exec node tools/card.mjs
