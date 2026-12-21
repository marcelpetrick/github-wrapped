#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later

set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
mkdir -p .local
check_env=$(mktemp -d "$PWD/.local/checks.XXXXXXXX")
trap 'rm -rf -- "$check_env"' EXIT

python3 -m venv "$check_env"
python="$check_env/bin/python"
"$python" -m pip --disable-pip-version-check install --quiet -r scripts/check-requirements.txt

bash -n localPipeline.sh
"$python" -m ruff check collector scripts
"$python" -m black --check collector scripts

for module in web/*.js; do
    node --input-type=module --check < "$module"
done
node --test scripts/check_browser_collector.mjs

site=$(mktemp -d "$PWD/.local/pages.XXXXXXXX")
mkdir -p "$site/data" "$site/media" "$site/web"
cp index.html LICENSE "$site/"
cp data/real.json data/mock.json "$site/data/"
cp media/github-wrapped-marcelpetrick-2026.mp4 "$site/media/"
cp web/*.js web/*.css "$site/web/"
"$python" scripts/embed_snapshot.py "$site"
"$python" scripts/check_site.py "$site"

if [[ -n ${GITHUB_OUTPUT:-} ]]; then
    printf 'path=%s\n' "$site" >> "$GITHUB_OUTPUT"
fi
printf 'Checked Pages site: %s\n' "$site"
