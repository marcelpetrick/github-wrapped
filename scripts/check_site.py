# SPDX-License-Identifier: GPL-3.0-or-later
"""Validate the static Pages artifact and the files that describe its build."""

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

import yaml


class AssetReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []

    def handle_starttag(self, tag, attrs):
        self.urls.extend(value for name, value in attrs if name in {"href", "src"})


def check_asset(site, owner, url):
    if not url:
        return
    parts = urlsplit(url)
    if not parts.path or parts.scheme or parts.netloc:
        return
    asset = (owner.parent / parts.path).resolve()
    if not asset.is_relative_to(site) or not asset.exists():
        raise ValueError(f"{owner.relative_to(site)}: unresolved Pages asset {url!r}")


def check_dataset(path):
    value = json.loads(path.read_text(encoding="utf-8"))
    weeks = value["weeks"]
    repositories = value["repositories"]
    if value["schemaVersion"] != 1 or not weeks:
        raise ValueError(f"{path.name}: expected a version 1 weekly snapshot")
    for repository in repositories:
        counts = repository["counts"]
        if len(weeks) != len(counts):
            raise ValueError(f"{path.name}: weekly counts do not match the calendar")
        if sum(count or 0 for count in counts) != repository["total"]:
            raise ValueError(
                f"{path.name}: weekly counts do not match repository total"
            )


def check_text(path):
    source = path.read_bytes().decode("utf-8")
    if "\r" in source or not source.endswith("\n"):
        raise ValueError(f"{path}: expected LF line endings and a final newline")
    for line_number, line in enumerate(source.splitlines(), start=1):
        body = line.rstrip(" \t")
        tail = line[len(body) :]
        if tail and not (path.suffix == ".md" and body and tail == "  "):
            raise ValueError(f"{path}:{line_number}: unexpected trailing whitespace")


def main():
    site = Path(sys.argv[1]).resolve()
    entry_point = site / "index.html"
    html = entry_point.read_text(encoding="utf-8")
    embedded = re.search(
        r'<script id="bundled-snapshot" type="application/json">([^<]+)</script>', html
    )
    bundled = json.loads((site / "data/real.json").read_text(encoding="utf-8"))
    if not embedded or json.loads(embedded[1]) != bundled:
        raise ValueError("The Pages entry point does not contain its bundled snapshot")
    parser = AssetReferences()
    parser.feed(html)
    for url in parser.urls:
        check_asset(site, entry_point, url)
    for module in (site / "web").glob("*.js"):
        source = module.read_text(encoding="utf-8")
        for url in re.findall(r"""\bfrom\s+['"]([^'"]+)['"]""", source):
            check_asset(site, module, url)
        for url in re.findall(
            r"""\bnew URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)""", source
        ):
            check_asset(site, module, url)
    for dataset in (site / "data").glob("*.json"):
        check_dataset(dataset)
    for video in (site / "media").glob("*.mp4"):
        with video.open("rb") as stream:
            if stream.read(8)[4:] != b"ftyp":
                raise ValueError(f"{video.name}: invalid MP4 header")

    for workflow in Path(".github/workflows").glob("*.yml"):
        yaml.safe_load(workflow.read_text(encoding="utf-8"))
    patterns = (
        "index.html",
        "package.json",
        "package-lock.json",
        "localPipeline.sh",
        "README.md",
        "vision.md",
        "docs/**/*.md",
        "web/*.js",
        "web/*.css",
        "data/*.json",
        "collector/*.py",
        "scripts/*.py",
        "scripts/*.mjs",
        "scripts/*.txt",
        ".github/workflows/*.yml",
    )
    for pattern in patterns:
        for path in Path().glob(pattern):
            check_text(path)


if __name__ == "__main__":
    main()
