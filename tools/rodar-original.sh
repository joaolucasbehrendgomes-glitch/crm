#!/bin/bash
# Roda a suite de testes contra o index.html ORIGINAL (antes da divisao) numa pasta temporaria.
set -eu
R="$(cd "$(dirname "$0")/.." && pwd)"; T="$(mktemp -d)"
cp -R "$R/tests" "$R/tools" "$R/playwright.config.js" "$R/package.json" "$T/"; cp "$R/tools/index.antes-da-divisao.html" "$T/index.html"
ln -s "$R/node_modules" "$T/node_modules"; cd "$T"; CRM_PORTA=$((4200 + RANDOM % 500)) npx playwright test
