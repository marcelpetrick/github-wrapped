# SPDX-License-Identifier: GPL-3.0-or-later
"""Combine the Python and JavaScript mutation evidence and enforce the release floor."""

import json
import sys
from collections import Counter
from pathlib import Path


def load_report(path):
    return json.loads(path.read_text(encoding="utf-8"))


def script_results(reports, root):
    eligible = {f"web/{source.name}" for source in (root / "web").glob("*.js")}
    checked = set()
    counts = Counter()
    groups = {}
    for group in ("collector", "render", "app"):
        report = load_report(reports / f"mutation-{group}.json")
        files = report["files"]
        if not files or checked.intersection(files):
            raise ValueError(f"{group} has no sources or repeats an earlier source.")
        checked.update(files)
        statuses = Counter(
            mutant["status"] for file in files.values() for mutant in file["mutants"]
        )
        if statuses.keys() - {"Killed", "Survived", "Timeout", "NoCoverage"}:
            raise ValueError(f"{group} has invalid mutation results: {statuses}")
        groups[group] = sum(statuses.values())
        counts.update(statuses)
    if checked != eligible:
        raise ValueError(f"JavaScript mutation inventory differs: {checked ^ eligible}")
    return counts, groups


def main():
    reports = Path(sys.argv[1])
    root = Path(__file__).resolve().parents[1]
    python = load_report(reports / "mutation-python.json")
    if python["total"] != sum(
        python[key] for key in ("killed", "survived", "no_tests", "timeout")
    ):
        raise ValueError("Python mutation results include failed or skipped checks.")
    javascript, groups = script_results(reports, root)
    killed = python["killed"] + javascript["Killed"]
    total = python["total"] + sum(javascript.values())
    if not python["total"] or not all(groups.values()):
        raise ValueError("A mutation check produced zero candidates.")
    score = 100 * killed / total
    survivors = python["survived"] + javascript["Survived"]
    timeouts = python["timeout"] + javascript["Timeout"]
    uncovered = python["no_tests"] + javascript["NoCoverage"]
    print(
        f"Production mutation score: {score:.2f}% ({killed}/{total}); "
        f"{survivors} survived, {timeouts} timed out, {uncovered} uncovered."
    )
    if 100 * killed < 80 * total:
        raise SystemExit("Production mutation score is below the 80% floor.")
    badge = {
        "schemaVersion": 1,
        "label": "mutation score",
        "message": f"{score:.2f}%",
        "color": "green",
    }
    (reports / "mutation-score.json").write_text(
        json.dumps(badge) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
