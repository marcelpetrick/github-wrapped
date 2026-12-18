# SPDX-License-Identifier: GPL-3.0-or-later
"""Normalize observed GitHub commits into a portable weekly dataset."""

import json
import re
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unicodedata import normalize as unicode_normalize

POLICY = "public-rest-default-branches-external-search-v2"


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=path.parent) as directory:
        temporary = Path(directory) / path.name
        temporary.write_text(
            json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        temporary.replace(path)


def identity(value):
    return unicode_normalize("NFC", value).casefold()


def timestamp(value):
    if not value:
        return None
    try:
        result = datetime.fromisoformat(value)
    except ValueError:
        return None
    return result.astimezone(UTC) if result.tzinfo else None


def public_counter(value):
    return value if type(value) is int and value >= 0 else None


def attribution(commit, username, user_id):
    reasons = []
    author = (commit.get("author") or {}).get("login", "")
    committer = (commit.get("committer") or {}).get("login", "")
    if identity(author) == username:
        reasons.append("linked GitHub author")
    if len(commit.get("parents", [])) > 1 and identity(committer) == username:
        reasons.append("merge with linked GitHub committer")

    # Git trailers occupy the final non-empty paragraph.
    message = commit.get("commit", {}).get("message", "").strip()
    trailer = re.split(r"\r?\n\s*\r?\n", message)[-1]
    coauthors = re.findall(
        r"^Co-authored-by:[^<>\r\n]*<([^<>\s]+)>\s*$",
        trailer,
        flags=re.IGNORECASE | re.MULTILINE,
    )
    for email in coauthors:
        address = identity(email)
        if user_id and address == f"{user_id}+{username}@users.noreply.github.com":
            reasons.append(
                "co-author trailer with matching GitHub noreply user ID and login"
            )
            break
    return reasons, bool(coauthors), bool(author)


def calendar_weeks(year, as_of, observed):
    first = date(year, 1, 1)
    last = date(year, 12, 31)
    week = first - timedelta(days=first.weekday())
    weeks = []
    week_for_date = {}
    while week <= last:
        start = max(first, week)
        end = min(last, week + timedelta(days=6))
        status = "future" if start > as_of else ("partial" if observed else "unknown")
        weeks.append(
            {
                "start": start.isoformat(),
                "end": end.isoformat(),
                "status": status,
                "elapsedThrough": (
                    min(end, as_of).isoformat() if status != "future" else None
                ),
            }
        )
        for offset in range((end - start).days + 1):
            week_for_date[start + timedelta(days=offset)] = len(weeks) - 1
        week += timedelta(days=7)
    return weeks, week_for_date


def normalize(username, year, collected_at, repositories, observations, coverage):
    owned_ids = {
        str(repo["owner"]["id"])
        for repo in repositories.values()
        if identity((repo.get("owner") or {}).get("login", "")) == username
        and repo["owner"].get("id") is not None
    }
    user_id = next(iter(owned_ids)) if len(owned_ids) == 1 else None
    candidates = defaultdict(dict)
    ambiguous = {}
    for repository_id, source, commit in observations:
        metadata = commit.get("commit", {})
        author_at = timestamp((metadata.get("author") or {}).get("date"))
        sha = commit.get("sha")
        if (
            not sha
            or not author_at
            or author_at.year != year
            or author_at > collected_at
        ):
            continue
        reasons, has_coauthors, has_author = attribution(commit, username, user_id)
        if reasons:
            key = repository_id, source
            candidates[sha][key] = {
                "repositoryId": repository_id,
                "source": source,
                "authorAt": author_at.isoformat(),
                "committerAt": (metadata.get("committer") or {}).get("date"),
                "authorLogin": (commit.get("author") or {}).get("login"),
                "committerLogin": (commit.get("committer") or {}).get("login"),
                "attribution": reasons,
            }
        elif has_coauthors or not has_author:
            ambiguous[sha] = "Unresolved co-author or unlinked author identity."

    def assignment(item):
        repo = repositories[item["repositoryId"]]
        own = identity((repo.get("owner") or {}).get("login", "")) == username
        return (
            bool(repo.get("fork")),
            not own,
            identity(repo["full_name"]),
            item["repositoryId"],
            item["source"] != "repository-history",
        )

    observed = bool(candidates) or any(
        item["status"] in {"complete", "empty"} or item.get("pages", 0)
        for item in coverage["histories"].values()
    )
    weeks, week_for_date = calendar_weeks(year, collected_at.date(), observed)
    counts = defaultdict(
        lambda: [None if week["status"] == "future" else 0 for week in weeks]
    )
    activity_dates = defaultdict(set)
    provenance = []
    unresolved_repositories = {}
    for sha, choices in sorted(candidates.items()):
        sources = sorted(choices.values(), key=assignment)
        repository_ids = {item["repositoryId"] for item in sources}
        has_owned_match = any(
            identity((repositories[repo_id].get("owner") or {}).get("login", ""))
            == username
            for repo_id in repository_ids
        )
        if len(repository_ids) > 1 and not has_owned_match:
            unresolved_repositories[sha] = sources
            continue
        selected = sources[0]
        commit_date = datetime.fromisoformat(selected["authorAt"]).date()
        counts[selected["repositoryId"]][week_for_date[commit_date]] += 1
        activity_dates[selected["repositoryId"]].add(commit_date)
        provenance.append(
            {
                "sha": sha,
                "assignedRepositoryId": selected["repositoryId"],
                "sources": sources,
            }
        )

    rows = []
    for repo_id, weekly in counts.items():
        repo = repositories[repo_id]
        rows.append(
            {
                "id": repo_id,
                "name": repo["name"],
                "fullName": repo["full_name"],
                "language": repo.get("language"),
                "fork": repo.get("fork"),
                "createdAt": repo.get("created_at"),
                "defaultBranch": repo.get("default_branch"),
                "stargazerCount": public_counter(repo.get("stargazers_count")),
                "forkCount": public_counter(repo.get("forks_count")),
                "total": sum(count for count in weekly if count is not None),
                "counts": weekly,
                "activityDates": [
                    day.isoformat() for day in sorted(activity_dates[repo_id])
                ],
            }
        )
    rows.sort(key=lambda repo: (-repo["total"], identity(repo["fullName"]), repo["id"]))
    complete = sum(
        item["status"] in {"complete", "empty"}
        for item in coverage["histories"].values()
    )
    total = sum(repo["total"] for repo in rows)
    scope = (
        f"{complete} of {len(repositories)} discovered default-branch histories fetched"
    )
    coverage.update(
        {
            "status": "partial" if observed else "unknown",
            "policy": POLICY,
            "summary": (
                f"Observed {total:,} public commits. {scope}. "
                "Other branches and external activity may be missing."
                if observed
                else "GitHub activity could not be collected for this run."
            ),
            "observedCommitCount": total,
            "unresolvedIdentityCount": len(ambiguous.keys() - candidates.keys()),
            "unresolvedRepositoryCount": len(unresolved_repositories),
            "windowStart": f"{year}-01-01T00:00:00+00:00",
            "windowEndExclusive": f"{year + 1}-01-01T00:00:00+00:00",
            "observedThrough": collected_at.isoformat(),
        }
    )
    return {
        "schemaVersion": 1,
        "kind": "public",
        "username": username,
        "year": year,
        "collectedAt": collected_at.isoformat(),
        "weeks": weeks,
        "repositories": rows,
        "coverage": coverage,
    }, {
        "commits": provenance,
        "unresolvedRepository": unresolved_repositories,
        "unresolvedIdentity": {
            sha: ambiguity
            for sha, ambiguity in ambiguous.items()
            if sha not in candidates
        },
    }
