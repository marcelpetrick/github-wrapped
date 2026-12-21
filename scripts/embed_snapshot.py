# SPDX-License-Identifier: GPL-3.0-or-later
"""Include the bundled snapshot in the staged Pages entry point."""

import json
import sys
from pathlib import Path


def main(site):
    entry_point = site / "index.html"
    source = entry_point.read_text(encoding="utf-8")
    opening = '<script id="bundled-snapshot" type="application/json">'
    marker = opening + "</script>"
    if source.count(marker) != 1:
        raise ValueError("The Pages entry point must have one empty bundled snapshot")
    snapshot = json.loads((site / "data/real.json").read_text(encoding="utf-8"))
    inline = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    inline = inline.replace("<", "\\u003c")
    entry_point.write_text(
        source.replace(marker, opening + inline + "</script>"), encoding="utf-8"
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]))
