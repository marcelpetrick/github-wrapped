#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later

set -euo pipefail

check_env=$1
node_modules=$2
reports=$3
python="$check_env/bin/python"
jobs=${WRAPPED_MUTATION_JOBS:-4}

"$python" -m pip --disable-pip-version-check install --quiet -r scripts/mutation-requirements.txt
export LANG=C.UTF-8 TZ=UTC
export WRAPPED_LINKEDOM_MODULE="$node_modules/linkedom/esm/index.js"
export WRAPPED_HAPPY_DOM_MODULE="$node_modules/happy-dom/lib/index.js"

python_run="$check_env/mutation-python"
mkdir -p "$python_run/tests" "$python_run/collector"
cp collector/*.py "$python_run/collector/"
cp scripts/test_collector.py "$python_run/tests/"
cat > "$python_run/pyproject.toml" <<'TOML'
[tool.mutmut]
source_paths = ["collector/"]
pytest_add_cli_args_test_selection = ["tests/"]
TOML
(
    cd -- "$python_run"
    "$check_env/bin/mutmut" run --max-children "$jobs" > "$reports/mutation-python.log" 2>&1
    "$check_env/bin/mutmut" export-cicd-stats
    cp mutants/mutmut-cicd-stats.json "$reports/mutation-python.json"
)

for group in collector render app; do
    WRAPPED_MUTATION_GROUP="$group" WRAPPED_MUTATION_SANDBOX="${check_env#"$PWD/"}/stryker-$group" \
        WRAPPED_MUTATION_REPORT="$reports/mutation-$group.json" \
        node "$node_modules/@stryker-mutator/core/bin/stryker.js" run
done

"$python" scripts/report_mutations.py "$reports"
