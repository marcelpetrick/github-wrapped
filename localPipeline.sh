#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later

set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
mkdir -p .local
check_env=$(mktemp -d "$PWD/.local/checks.XXXXXXXX")
trap 'rm -rf -- "$check_env"' EXIT
reports=$(mktemp -d "$PWD/.local/reports.XXXXXXXX")

python3 -m venv "$check_env"
python="$check_env/bin/python"
"$python" -m pip --disable-pip-version-check install --quiet -r scripts/check-requirements.txt

bash -n localPipeline.sh
bash -n scripts/check_mutations.sh
"$python" -m ruff check collector scripts
"$python" -m black --check collector scripts
COVERAGE_FILE="$check_env/python-coverage" "$python" -m coverage run --branch --source=collector \
    -m unittest discover -s scripts -p test_collector.py
COVERAGE_FILE="$check_env/python-coverage" "$python" -m coverage report --fail-under=100 -m
COVERAGE_FILE="$check_env/python-coverage" "$python" -m coverage json -o "$reports/python.json"

for module in web/*.js; do
    node --input-type=module --check < "$module"
done
node --test --experimental-test-coverage --test-coverage-include='web/collect*.js' \
    --test-coverage-lines=100 --test-coverage-branches=99 \
    --test-reporter=spec --test-reporter=lcov \
    --test-reporter-destination=stdout --test-reporter-destination="$reports/collector.lcov" \
    scripts/check_browser_collector.mjs scripts/check_collector_worker.mjs

site=$(mktemp -d "$PWD/.local/pages.XXXXXXXX")
mkdir -p "$site/data" "$site/media" "$site/web"
cp index.html "$site/"
cp LICENSE "$site/"
cp data/real.json data/mock.json "$site/data/"
cp media/github-wrapped-marcelpetrick-2026.mp4 "$site/media/"
cp web/*.js web/*.css "$site/web/"
"$python" scripts/embed_snapshot.py "$site"
"$python" scripts/check_site.py "$site"

mkdir -p "$check_env/node"
cp package.json package-lock.json "$check_env/node/"
npm ci --prefix "$check_env/node" --ignore-scripts --no-audit --no-fund --silent
node_modules="$check_env/node/node_modules"
"$node_modules/.bin/markdownlint-cli2"
if [[ -z ${CHROMIUM_PATH:-} ]]; then
    CHROMIUM_PATH=$(command -v chromium || true)
fi
if [[ -z $CHROMIUM_PATH ]]; then
    export PLAYWRIGHT_BROWSERS_PATH="$PWD/.local/playwright-browsers"
    node "$node_modules/playwright-core/cli.js" install chromium --only-shell
fi
CHROMIUM_PATH="$CHROMIUM_PATH" \
    WRAPPED_PLAYWRIGHT_MODULE="$node_modules/playwright-core/index.mjs" \
    WRAPPED_UI_SITE="$site" WRAPPED_UI_COVERAGE="$check_env/browser-v8.json" \
    node --test scripts/check_browser_ui.mjs
CHROMIUM_PATH="$CHROMIUM_PATH" \
    WRAPPED_PLAYWRIGHT_MODULE="$node_modules/playwright-core/index.mjs" \
    WRAPPED_UI_COVERAGE="$check_env/render-edges-v8.json" \
    node --test scripts/check_render_edges.mjs
WRAPPED_V8_MODULE="$node_modules/v8-to-istanbul/index.js" \
    WRAPPED_V8_MERGE="$node_modules/@bcoe/v8-coverage/src/lib/index.js" \
    node scripts/report_browser_coverage.mjs "$check_env/browser-v8.json" "$reports" "$check_env/render-edges-v8.json"
mkdir -p "$site/coverage"
cp "$reports/lines.json" "$reports/branches.json" "$site/coverage/"
bash scripts/check_mutations.sh "$check_env" "$node_modules" "$reports"
cp "$reports/mutation-score.json" "$site/coverage/"

if [[ -n ${GITHUB_OUTPUT:-} ]]; then
    printf 'path=%s\n' "$site" >> "$GITHUB_OUTPUT"
    printf 'coverage=%s\n' "$reports" >> "$GITHUB_OUTPUT"
fi
printf 'Checked Pages site: %s\n' "$site"
printf 'Coverage evidence: %s\n' "$reports"
