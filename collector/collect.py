# SPDX-License-Identifier: GPL-3.0-or-later
"""Collect public GitHub REST data without credentials."""

import argparse
import json
import re
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request, urlopen

from normalize import normalize, write_json

API = "https://api.github.com"
API_VERSION = "2026-03-10"


class CollectionError(Exception):
    """The selected endpoint could not be collected."""

    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


def redact_credentials(value):
    """Keep anonymous response bodies except for credential fields."""
    if isinstance(value, dict):
        return {
            key: redact_credentials(item)
            for key, item in value.items()
            if key not in {"temp_clone_token", "access_token", "refresh_token"}
        }
    if isinstance(value, list):
        return [redact_credentials(item) for item in value]
    return value


class GitHub:
    def __init__(self, directory, budget):
        self.directory = directory
        self.budget = budget
        self.requests = []
        self.remaining = None
        self.reset = None
        self.stop = None

    def request(self, url):
        if self.stop:
            raise CollectionError(self.stop)
        if len(self.requests) >= self.budget:
            self.stop = "Local request budget exhausted."
            raise CollectionError(self.stop)
        if urlsplit(url).netloc != "api.github.com":
            raise CollectionError("Rejected pagination URL outside the GitHub API.")

        record = {"url": url}
        self.requests.append(record)
        request = Request(
            url,
            headers={
                "Accept": "application/vnd.github+json",
                "Origin": "http://localhost:8000",
                "User-Agent": "github-wrapped-local-prototype",
                "X-GitHub-Api-Version": API_VERSION,
            },
        )
        try:
            response = urlopen(request, timeout=20)
        except HTTPError as error:
            response = error
        except (URLError, TimeoutError) as error:
            record["error"] = str(error)
            self.stop = f"GitHub could not be reached: {error}"
            raise CollectionError(self.stop) from error

        with response:
            status = response.status
            headers = response.headers
            record["status"] = status
            resource = headers.get("X-RateLimit-Resource")
            remaining = headers.get("X-RateLimit-Remaining")
            reset = headers.get("X-RateLimit-Reset")
            record["rateLimit"] = {
                "resource": resource,
                "remaining": (
                    int(remaining) if remaining and remaining.isdigit() else None
                ),
                "reset": (
                    datetime.fromtimestamp(int(reset), UTC).isoformat()
                    if reset and reset.isdigit()
                    else None
                ),
                "retryAfter": headers.get("Retry-After"),
            }
            record["cors"] = {
                "origin": headers.get("Access-Control-Allow-Origin"),
                "exposedHeaders": headers.get("Access-Control-Expose-Headers"),
            }
            if resource == "core":
                self.remaining = record["rateLimit"]["remaining"]
                self.reset = record["rateLimit"]["reset"]
            try:
                payload = json.load(response)
            except (UnicodeDecodeError, ValueError, TimeoutError) as error:
                record["error"] = "Could not read the GitHub JSON response."
                if status in {403, 429}:
                    self.stop = f"GitHub declined further requests (HTTP {status})."
                raise CollectionError(record["error"], status) from error

        write_json(
            self.directory / f"response-{len(self.requests):03}.json",
            {"request": record, "body": redact_credentials(payload)},
        )
        print(f"[{len(self.requests)}/{self.budget}] HTTP {status} {url}", flush=True)

        message = payload.get("message", "") if isinstance(payload, dict) else ""
        if self.remaining == 0:
            timing = f" Reset at {self.reset}." if self.reset else ""
            self.stop = f"GitHub core request budget exhausted.{timing}"
        elif status == 429 or (
            status == 403
            and (
                remaining == "0"
                or headers.get("Retry-After")
                or "rate limit" in message.lower()
            )
        ):
            timing = f" Reset at {record['rateLimit']['reset']}." if reset else ""
            retry_after = record["rateLimit"]["retryAfter"]
            if retry_after:
                timing += f" Retry-After: {retry_after}."
            self.stop = f"GitHub rate limit reached (HTTP {status}).{timing}"
        if status >= 400:
            raise CollectionError(
                self.stop or f"GitHub returned HTTP {status}.", status
            )

        next_link = re.search(r'<([^>]+)>;\s*rel="next"', headers.get("Link", ""))
        return payload, next_link.group(1) if next_link else None

    def pages(self, path, **parameters):
        url = f"{API}{path}?{urlencode({**parameters, 'per_page': 100})}"
        while url:
            payload, url = self.request(url)
            yield payload


def collect(client, username, year, collected_at):
    owner = quote(username, safe="")
    window_start = f"{year}-01-01"
    window_end = min(f"{year}-12-31", collected_at.date().isoformat())
    repositories = {}
    observations = []
    histories = {}
    issues = []
    owned_complete = False
    owned = set()
    query = (
        f"author:{username} -user:{username} author-date:{window_start}..{window_end}"
    )
    search = {"status": "pending", "reportedMatches": None, "pages": 0, "query": query}
    try:
        for page in client.pages(
            f"/users/{owner}/repos", type="owner", sort="pushed", direction="desc"
        ):
            for repo in page:
                if repo.get("visibility") == "public" or repo.get("private") is False:
                    repo_id = str(repo["id"])
                    repositories[repo_id] = repo
                    owned.add(repo_id)
        owned_complete = True
    except CollectionError as error:
        if error.status == 404:
            raise CollectionError(
                "No matching public GitHub account was found.", 404
            ) from error
        issues.append({"scope": "owned repository listing", "message": str(error)})

    # A search pass finds external results before long owned histories consume core quota.
    try:
        for page in client.pages(
            "/search/commits",
            q=query,
            sort="author-date",
            order="desc",
        ):
            search["pages"] += 1
            search["reportedMatches"] = page["total_count"]
            for commit in page["items"]:
                repo = commit["repository"]
                if repo.get("private") is False:
                    repo_id = str(repo["id"])
                    repositories.setdefault(repo_id, repo)
                    observations.append((repo_id, "commit-search", commit))
            if page["incomplete_results"]:
                search["status"] = "incomplete index response"
            if search["pages"] >= 2 and page["total_count"] > 200:
                search["status"] = "limited to first 200 matches"
                break
        if search["status"] == "pending":
            search["status"] = "indexed results retrieved"
    except CollectionError as error:
        search["status"] = "unavailable or interrupted"
        issues.append({"scope": "commit search", "message": str(error)})

    # Protect the owned-history budget from proliferation of external mirrors.
    # The owned listing is already ordered by push date, used only for scheduling.
    ordered = sorted(repositories, key=lambda repo_id: repo_id not in owned)
    for repo_id in ordered:
        if client.stop:
            break
        repo = repositories[repo_id]
        owner_name, repo_name = (
            quote(part, safe="") for part in repo["full_name"].split("/")
        )
        branch = repo.get("default_branch")
        history = {"branch": branch, "pages": 0, "status": "complete"}
        histories[repo_id] = history
        sha = {"sha": branch} if branch else {}
        try:
            for page in client.pages(
                f"/repos/{owner_name}/{repo_name}/commits",
                since=f"{year - 1}-12-31T23:59:59Z",
                **sha,
            ):
                history["pages"] += 1
                observations.extend(
                    (repo_id, "repository-history", commit) for commit in page
                )
        except CollectionError as error:
            history["status"] = "empty" if error.status == 409 else "incomplete"
            if history["status"] == "incomplete":
                issues.append({"scope": repo["full_name"], "message": str(error)})

    return (
        repositories,
        observations,
        {
            "ownedListingComplete": owned_complete,
            "ownedRepositoriesListed": len(owned),
            "discoveredExternalRepositories": len(repositories.keys() - owned),
            "histories": {
                repositories[repo_id]["full_name"]: histories.get(
                    repo_id, {"status": "not fetched"}
                )
                for repo_id in repositories
            },
            "search": search,
            "requestsMade": len(client.requests),
            "requestBudget": client.budget,
            "remainingCoreRequests": client.remaining,
            "coreResetAt": client.reset,
            "stopped": client.stop,
            "issues": issues,
            "privateActivity": "unavailable",
        },
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("username", nargs="?", default="marcelpetrick")
    parser.add_argument("--year", type=int, default=2026)
    parser.add_argument("--budget", type=int, default=60)
    parser.add_argument("--output", type=Path, default=Path("data/real.json"))
    parser.add_argument("--raw-dir", type=Path, default=Path(".local/github"))
    args = parser.parse_args()
    now = datetime.now(UTC)
    if not re.fullmatch(
        r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?", args.username
    ):
        parser.error(
            "Enter a GitHub username using up to 39 letters, digits or hyphens."
        )
    if not 1971 <= args.year <= now.year:
        parser.error(f"Year must be between 1971 and {now.year}.")
    if not 1 <= args.budget <= 60:
        parser.error("Budget must be between 1 and 60 requests.")
    account = args.username.lower()
    raw = args.raw_dir / f"{account}-{args.year}-{now:%Y%m%dT%H%M%S%fZ}"
    raw.mkdir(parents=True, mode=0o700)
    client = GitHub(raw, args.budget)
    try:
        repositories, observations, coverage = collect(client, account, args.year, now)
    except CollectionError as error:
        write_json(raw / "requests.json", client.requests)
        parser.exit(1, f"{error}\n")
    except KeyboardInterrupt:
        write_json(raw / "requests.json", client.requests)
        parser.exit(130, f"Cancelled. Raw responses remain in {raw}.\n")
    dataset, provenance = normalize(
        account, args.year, now, repositories, observations, coverage
    )
    write_json(raw / "requests.json", client.requests)
    write_json(raw / "provenance.json", provenance)
    print(dataset["coverage"]["summary"])
    if dataset["coverage"]["status"] == "unknown" and args.output.exists():
        write_json(raw / "normalized.json", dataset)
        parser.exit(
            1,
            f"Kept {args.output}. The unavailable result and raw responses are in {raw}.\n",
        )
    write_json(args.output, dataset)
    print(f"Saved {args.output} and raw responses in {raw}.")


if __name__ == "__main__":
    main()
