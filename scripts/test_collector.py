# SPDX-License-Identifier: GPL-3.0-or-later
"""Run the Python collector against deterministic public API fixtures."""

import json
import runpy
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import UTC, datetime
from email.message import Message
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from collector import normalize

# Keep imports on the same module instance when testing the standalone collector.
with patch.dict(sys.modules, {"normalize": normalize}):
    from collector import collect

NOW = datetime(2026, 2, 1, tzinfo=UTC)
ROOT = "https://api.github.com"
NEXT = ROOT + "/next"


def fixture_headers(**headers):
    message = Message()
    for name, value in headers.items():
        message[name] = value
    return message


def response(payload, status=200, **headers):
    stream = BytesIO(json.dumps(payload).encode())
    stream.status = status
    stream.headers = fixture_headers(**headers)
    return stream


def api_error(status, payload, **headers):
    return HTTPError(
        ROOT,
        status,
        "Fixture HTTP error",
        fixture_headers(**headers),
        BytesIO(payload),
    )


def repo(id_, name, *, owner="katze", **fields):
    return {
        "id": id_,
        "name": name,
        "full_name": owner + "/" + name,
        "owner": {"id": 42 if owner == "katze" else 71, "login": owner},
        "private": False,
        "visibility": "public",
        "fork": False,
        **fields,
    }


def commit(
    sha, *, author="KATZE", message="Résumé 日本 🌊", at="2026-01-03T02:00:00+02:00"
):
    return {
        "sha": sha,
        "author": {"login": author} if author else None,
        "commit": {"message": message, "author": {"date": at}},
    }


class CollectorTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        for redirect in (redirect_stdout(StringIO()), redirect_stderr(StringIO())):
            self.enterContext(redirect)

    def test_request_reads_pages_records_headers_and_redacts_credentials(self):
        first = response(
            [
                {
                    "name": "Résumé",
                    "secrets": {
                        "access_token": "fixture",
                        "refresh_token": "fixture",
                        "temp_clone_token": "fixture",
                        "other": 1,
                    },
                }
            ],
            Link=f'<{NEXT}>; rel="next"',
            **{
                "X-RateLimit-Resource": "core",
                "X-RateLimit-Remaining": "1",
                "X-RateLimit-Reset": "1770000000",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Expose-Headers": "Link",
            },
        )
        with patch.object(
            collect, "urlopen", side_effect=[first, response([])]
        ) as client:
            github = collect.GitHub(self.directory, 2)
            result = list(github.pages("/repos", q="résumé"))
            self.assertEqual(
                result,
                [
                    [
                        {
                            "name": "Résumé",
                            "secrets": {
                                "access_token": "fixture",
                                "refresh_token": "fixture",
                                "temp_clone_token": "fixture",
                                "other": 1,
                            },
                        }
                    ],
                    [],
                ],
            )
            first_request, second_request = [
                call.args[0] for call in client.call_args_list
            ]
            self.assertEqual(
                first_request.full_url, ROOT + "/repos?q=r%C3%A9sum%C3%A9&per_page=100"
            )
            self.assertEqual(second_request.full_url, NEXT)
            self.assertEqual(
                dict(first_request.header_items()),
                {
                    "Accept": "application/vnd.github+json",
                    "Origin": "http://localhost:8000",
                    "User-agent": "github-wrapped-local-prototype",
                    "X-github-api-version": "2026-03-10",
                },
            )
            self.assertIsNone(
                client.call_args_list[0].args[0].get_header("Authorization")
            )
        recorded = json.loads(
            (self.directory / "response-001.json").read_text(encoding="utf-8")
        )
        self.assertEqual(
            recorded["body"], [{"name": "Résumé", "secrets": {"other": 1}}]
        )
        first_record = {
            "url": ROOT + "/repos?q=r%C3%A9sum%C3%A9&per_page=100",
            "status": 200,
            "rateLimit": {
                "resource": "core",
                "remaining": 1,
                "reset": datetime.fromtimestamp(1770000000, UTC).isoformat(),
                "retryAfter": None,
            },
            "cors": {"origin": "*", "exposedHeaders": "Link"},
        }
        second_record = {
            "url": NEXT,
            "status": 200,
            "rateLimit": {
                "resource": None,
                "remaining": None,
                "reset": None,
                "retryAfter": None,
            },
            "cors": {"origin": None, "exposedHeaders": None},
        }
        self.assertEqual(recorded["request"], first_record)
        self.assertEqual(
            json.loads(
                (self.directory / "response-002.json").read_text(encoding="utf-8")
            ),
            {"request": second_record, "body": []},
        )
        self.assertEqual(github.requests, [first_record, second_record])
        self.assertEqual(github.remaining, 1)
        self.assertEqual(github.reset, first_record["rateLimit"]["reset"])
        self.assertEqual(
            sys.stdout.getvalue(),
            f"[1/2] HTTP 200 {first_request.full_url}\n[2/2] HTTP 200 {NEXT}\n",
        )
        with self.assertRaisesRegex(
            collect.CollectionError, r"^Local request budget exhausted\.$"
        ):
            github.request(NEXT)

    def test_rejects_external_url_and_stops_after_unreachable_api(self):
        github = collect.GitHub(self.directory, 5)
        with patch.object(
            collect, "urlopen", side_effect=URLError("offline")
        ) as client:
            with self.assertRaisesRegex(collect.CollectionError, "outside"):
                github.request("https://example.com/next")
            with self.assertRaisesRegex(
                collect.CollectionError, "could not be reached"
            ):
                github.request(NEXT)
            with self.assertRaisesRegex(
                collect.CollectionError, "could not be reached"
            ):
                github.request(NEXT)
            client.assert_called_once()
        self.assertIn("offline", github.requests[0]["error"])

    def test_http_and_json_errors_keep_the_right_stop_reason(self):
        cases = [
            (
                api_error(503, b'{"message":"temporary"}'),
                "GitHub returned HTTP 503.",
                None,
            ),
            (
                api_error(403, b"invalid JSON"),
                "Could not read the GitHub JSON response.",
                "GitHub declined further requests (HTTP 403).",
            ),
            (
                api_error(500, b"invalid JSON"),
                "Could not read the GitHub JSON response.",
                None,
            ),
            (
                api_error(
                    429,
                    b'{"message":"wait"}',
                    **{
                        "Retry-After": "30",
                        "X-RateLimit-Reset": "1770000000",
                    },
                ),
                "GitHub rate limit reached (HTTP 429). Reset at 2026-02-02T02:40:00+00:00. Retry-After: 30.",
                "GitHub rate limit reached (HTTP 429). Reset at 2026-02-02T02:40:00+00:00. Retry-After: 30.",
            ),
            (
                api_error(403, b'{"message":"Secondary rate limit"}'),
                "GitHub rate limit reached (HTTP 403).",
                "GitHub rate limit reached (HTTP 403).",
            ),
            (
                api_error(403, b'{"message":"wait"}', **{"X-RateLimit-Remaining": "0"}),
                "GitHub rate limit reached (HTTP 403).",
                "GitHub rate limit reached (HTTP 403).",
            ),
            (
                api_error(403, b'{"message":"wait"}', **{"Retry-After": "30"}),
                "GitHub rate limit reached (HTTP 403). Retry-After: 30.",
                "GitHub rate limit reached (HTTP 403). Retry-After: 30.",
            ),
            (
                api_error(403, b'{"message":"forbidden"}'),
                "GitHub returned HTTP 403.",
                None,
            ),
        ]
        for reply, error, stopped in cases:
            with self.subTest(error=error, stopped=stopped):
                github = collect.GitHub(self.directory, 4)
                with patch.object(collect, "urlopen", side_effect=reply):
                    with self.assertRaises(collect.CollectionError) as failure:
                        github.request(NEXT)
                    self.assertEqual(failure.exception.status, reply.code)
                    self.assertEqual(str(failure.exception), error)
                    self.assertEqual(github.stop, stopped)

    def test_core_quota_response_is_kept_before_stopping(self):
        for reset in ("1770000000", ""):
            with self.subTest(reset=reset):
                github = collect.GitHub(self.directory, 4)
                with patch.object(
                    collect,
                    "urlopen",
                    return_value=response(
                        [],
                        **{
                            "X-RateLimit-Resource": "core",
                            "X-RateLimit-Reset": reset,
                            "X-RateLimit-Remaining": "0",
                        },
                    ),
                ):
                    self.assertEqual(github.request(NEXT), ([], None))
                self.assertEqual(github.remaining, 0)
                timing = " Reset at 2026-02-02T02:40:00+00:00." if reset else ""
                self.assertEqual(
                    github.stop, f"GitHub core request budget exhausted.{timing}"
                )

    def test_collection_keeps_public_results_and_reports_history_status(self):
        owned = repo(1, "wave", default_branch="trunk")
        external = repo(2, "outside", owner="elsewhere")
        private = repo(3, "private", private=True, visibility="private")
        empty = repo(4, "empty")
        broken = repo(5, "broken")
        with patch.object(collect.GitHub, "pages") as pages:
            order = []

            def fixture(path, **parameters):
                order.append(path)
                if path == "/users/katze/repos":
                    self.assertEqual(
                        parameters,
                        {"type": "owner", "sort": "pushed", "direction": "desc"},
                    )
                    yield [owned, private, empty, broken]
                elif path == "/search/commits":
                    self.assertEqual(
                        parameters,
                        {
                            "q": "author:katze -user:katze author-date:2026-01-01..2026-02-01",
                            "sort": "author-date",
                            "order": "desc",
                        },
                    )
                    found = {**commit("one"), "repository": external}
                    excluded = {**commit("private"), "repository": private}
                    yield {
                        "total_count": 250,
                        "incomplete_results": True,
                        "items": [found, excluded],
                    }
                    yield {"total_count": 250, "incomplete_results": False, "items": []}
                    self.fail("Search should stop at the two-page limit")
                elif path.endswith("/wave/commits"):
                    self.assertEqual(
                        parameters, {"sha": "trunk", "since": "2025-12-31T23:59:59Z"}
                    )
                    yield [commit("two")]
                elif path.endswith("/empty/commits"):
                    raise collect.CollectionError("empty", 409)
                elif path.endswith("/broken/commits"):
                    raise collect.CollectionError("temporary", 503)
                else:
                    yield []

            pages.side_effect = fixture
            repos, observations, coverage = collect.collect(
                collect.GitHub(self.directory, 50), "katze", 2026, NOW
            )
        self.assertEqual(set(repos), {"1", "2", "4", "5"})
        self.assertEqual(
            [item[1] for item in observations], ["commit-search", "repository-history"]
        )
        self.assertEqual(
            order,
            [
                "/users/katze/repos",
                "/search/commits",
                "/repos/katze/wave/commits",
                "/repos/katze/empty/commits",
                "/repos/katze/broken/commits",
                "/repos/elsewhere/outside/commits",
            ],
        )
        self.assertEqual(
            coverage,
            {
                "search": {
                    "status": "limited to first 200 matches",
                    "reportedMatches": 250,
                    "pages": 2,
                    "query": "author:katze -user:katze author-date:2026-01-01..2026-02-01",
                },
                "histories": {
                    "katze/wave": {"status": "complete", "branch": "trunk", "pages": 1},
                    "katze/empty": {"status": "empty", "branch": None, "pages": 0},
                    "katze/broken": {
                        "status": "incomplete",
                        "branch": None,
                        "pages": 0,
                    },
                    "elsewhere/outside": {
                        "status": "complete",
                        "branch": None,
                        "pages": 1,
                    },
                },
                "ownedListingComplete": True,
                "ownedRepositoriesListed": 3,
                "discoveredExternalRepositories": 1,
                "issues": [{"scope": "katze/broken", "message": "temporary"}],
                "requestsMade": 0,
                "requestBudget": 50,
                "remainingCoreRequests": None,
                "coreResetAt": None,
                "stopped": None,
                "privateActivity": "unavailable",
            },
        )

    def test_collection_distinguishes_account_error_from_partial_discovery(self):
        github = collect.GitHub(self.directory, 3)
        with patch.object(
            github, "pages", side_effect=collect.CollectionError("missing", 404)
        ), self.assertRaisesRegex(collect.CollectionError, "No matching public"):
            collect.collect(github, "katze", 2026, NOW)
        for fail_listing in (True, False):
            with self.subTest(fail_listing=fail_listing):

                def listing(path, fail_listing=fail_listing, **_):
                    if path.startswith("/users") and not fail_listing:
                        github.stop = "quota"
                        return iter([[repo(1, "wave")]])
                    raise collect.CollectionError("offline", 503)

                with patch.object(github, "pages", side_effect=listing):
                    _, _, coverage = collect.collect(github, "katze", 2026, NOW)
                self.assertEqual(coverage["ownedListingComplete"], not fail_listing)
                self.assertEqual(
                    coverage["search"]["status"], "unavailable or interrupted"
                )
                if not fail_listing:
                    self.assertEqual(
                        coverage["histories"]["katze/wave"]["status"], "not fetched"
                    )

    def test_successful_empty_search(self):
        github = collect.GitHub(self.directory, 3)
        with patch.object(github, "pages", return_value=iter([])):
            _, _, coverage = collect.collect(github, "katze", 2026, NOW)
        self.assertEqual(coverage["search"]["status"], "indexed results retrieved")

    def test_cli_validates_arguments(self):
        for args, message in (
            (["bad_"], "GitHub username"),
            (["--year", "1970"], "Year must"),
            (["--budget", "0"], "Budget must"),
        ):
            with self.subTest(args=args), patch.object(sys, "argv", ["collect", *args]):
                with self.assertRaises(SystemExit) as failure:
                    collect.main()
                self.assertEqual(failure.exception.code, 2)
                self.assertIn(message, sys.stderr.getvalue())

    def test_cli_writes_snapshot_and_preserves_existing_output_on_failure(self):
        target = self.directory / "out.json"
        args = [
            "collect",
            "Katze",
            "--year",
            "2026",
            "--output",
            str(target),
            "--raw-dir",
            str(self.directory),
        ]
        fixed_time = type("FixedTime", (), {"now": staticmethod(lambda zone: NOW)})
        with patch.object(sys, "argv", args), patch.object(
            collect, "datetime", fixed_time
        ), patch.object(
            collect, "collect", return_value=({}, [], {"histories": {}})
        ) as collection:
            collect.main()
            client, username, year, now = collection.call_args.args
            self.assertEqual((username, year, now), ("katze", 2026, NOW))
            self.assertEqual(client.budget, 60)
            self.assertEqual(client.directory.name, "katze-2026-20260201T000000000000Z")
            self.assertEqual(client.directory.stat().st_mode & 0o777, 0o700)
            original = target.read_bytes()
            self.assertEqual(json.loads(original)["username"], "katze")
            self.assertEqual((client.directory / "requests.json").read_text(), "[]\n")
            self.assertEqual(
                json.loads((client.directory / "provenance.json").read_text()),
                {
                    "commits": [],
                    "unresolvedRepository": {},
                    "unresolvedIdentity": {},
                },
            )
            self.assertEqual(
                sys.stdout.getvalue(),
                "GitHub activity could not be collected for this run.\n"
                f"Saved {target} and raw responses in {client.directory}.\n",
            )
            # Use real time for the attempts that require distinct output directories.
        with patch.object(sys, "argv", args):
            with patch.object(
                collect, "collect", return_value=({}, [], {"histories": {}})
            ):
                with self.assertRaises(SystemExit) as failure:
                    collect.main()
                self.assertEqual(failure.exception.code, 1)
                self.assertEqual(target.read_bytes(), original)
                self.assertIn(
                    f"Kept {target}. The unavailable result", sys.stderr.getvalue()
                )
            for problem, code in (
                (collect.CollectionError("offline"), 1),
                (KeyboardInterrupt(), 130),
            ):
                with patch.object(collect, "collect", side_effect=problem):
                    with self.assertRaises(SystemExit) as failure:
                        collect.main()
                    self.assertEqual(failure.exception.code, code)
            self.assertIn("offline\n", sys.stderr.getvalue())
            self.assertIn("Cancelled. Raw responses remain in", sys.stderr.getvalue())
        self.assertEqual(len(list(self.directory.glob("*/requests.json"))), 4)
        self.assertEqual(len(list(self.directory.glob("*/normalized.json"))), 1)

    def test_cli_entry_point(self):
        with patch.object(sys, "argv", ["collect", "--help"]), patch.object(
            sys, "path", [str(Path(normalize.__file__).parent), *sys.path]
        ), self.assertRaises(SystemExit) as failure:
            runpy.run_path(collect.__file__, run_name="__main__")
        self.assertEqual(failure.exception.code, 0)


class NormalizeTests(unittest.TestCase):
    def test_write_json_creates_parent_and_replaces_utf8_document(self):
        with TemporaryDirectory() as temporary:
            path = Path(temporary) / "new" / "write.json"
            normalize.write_json(path, [])
            self.assertEqual(path.read_bytes(), b"[]\n")
            normalize.write_json(path, {"wave": "Résumé 日本🌊"})
            self.assertEqual(
                path.read_bytes(), '{\n  "wave": "Résumé 日本🌊"\n}\n'.encode()
            )
            self.assertEqual(list(path.parent.iterdir()), [path])

    def test_timestamps_identity_and_counters(self):
        self.assertEqual(normalize.identity("Re\u0301SUMÉ 日本🌊"), "résumé 日本🌊")
        self.assertEqual(
            normalize.timestamp("2026-01-03T02:00:00+02:00").isoformat(),
            "2026-01-03T00:00:00+00:00",
        )
        for value in (None, "bad", "2026-01-03"):
            self.assertIsNone(normalize.timestamp(value))
        for value in (None, True, -1):
            self.assertIsNone(normalize.public_counter(value))
        self.assertEqual(normalize.public_counter(0), 0)

    def test_attribution_rejects_mismatched_trailers_and_committers(self):
        matching = "Co-authored-by: Katze <42+katze@users.noreply.github.com>"
        for message, user_id, has_trailer in (
            ("Message\n\n" + matching + "\n\nClosing paragraph", "42", False),
            ("Message\n\n" + matching.replace("42+", "99+"), "42", True),
            ("Message\n\n" + matching.replace("+katze@", "+other@"), "42", True),
            ("Message\n\n" + matching, None, True),
        ):
            with self.subTest(message=message, user_id=user_id):
                entry = commit("trailer", author="other", message=message)
                self.assertEqual(
                    normalize.attribution(entry, "katze", user_id),
                    ([], has_trailer, True),
                )
        for parents, committer in ((["parent"], "Katze"), (["one", "two"], "other")):
            with self.subTest(parents=parents, committer=committer):
                entry = {
                    **commit("merge", author="other"),
                    "parents": parents,
                    "committer": {"login": committer},
                }
                self.assertEqual(
                    normalize.attribution(entry, "katze", "42"), ([], False, True)
                )

    def test_normalize_deduplicates_and_preserves_provenance(self):
        public = repo(1, "Résumé日本🌊", stargazers_count=4, forks_count=False)
        fork = repo(2, "fork", fork=True)
        other = repo(3, "external", owner="elsewhere")
        mirror = repo(4, "mirror", owner="mirror")
        ordinary = commit("one")
        merged = {
            **commit("two", author="other"),
            "committer": {"login": "Katze"},
            "parents": ["a", "b"],
        }
        coauthored = commit(
            "three",
            author="other",
            message="Résumé\n\nCo-authored-by: Other <wrong@example.com>\nCo-authored-by: Katze <42+KaTzE@users.noreply.github.com>",
        )
        uncertain = commit("four", author=None)
        unlinked_later_proven = commit("one", author=None)
        unrelated = commit("unrelated", author="other")
        valid_external = commit("external")
        missing = {**commit("missing"), "sha": None}
        invalid = commit("invalid", at=None)
        past = commit("past", at="2025-12-31T23:59:59Z")
        future = commit("future", at="2026-03-01T10:00:00Z")
        entries = [
            ("1", "repository-history", item)
            for item in (
                ordinary,
                merged,
                coauthored,
                uncertain,
                unlinked_later_proven,
                unrelated,
                missing,
                invalid,
                past,
                future,
            )
        ] + [
            ("2", "commit-search", ordinary),
            ("3", "repository-history", ordinary),
            ("3", "repository-history", valid_external),
            ("4", "commit-search", valid_external),
        ]
        data, provenance = normalize.normalize(
            "katze",
            2026,
            NOW,
            {"1": public, "2": fork, "3": other, "4": mirror},
            entries,
            {"histories": {}},
        )
        self.assertEqual(
            data["repositories"],
            [
                {
                    "id": "1",
                    "name": "Résumé日本🌊",
                    "fullName": "katze/Résumé日本🌊",
                    "language": None,
                    "fork": False,
                    "createdAt": None,
                    "defaultBranch": None,
                    "stargazerCount": 4,
                    "forkCount": None,
                    "total": 3,
                    "counts": [3, 0, 0, 0, 0, *([None] * 48)],
                    "activityDates": ["2026-01-03"],
                }
            ],
        )
        self.assertEqual(
            data["coverage"],
            {
                "histories": {},
                "status": "partial",
                "policy": "public-rest-default-branches-external-search-v2",
                "summary": (
                    "Observed 3 public commits. 0 of 4 discovered default-branch "
                    "histories fetched. Other branches and external activity may be missing."
                ),
                "observedCommitCount": 3,
                "unresolvedIdentityCount": 1,
                "unresolvedRepositoryCount": 1,
                "windowStart": "2026-01-01T00:00:00+00:00",
                "windowEndExclusive": "2027-01-01T00:00:00+00:00",
                "observedThrough": "2026-02-01T00:00:00+00:00",
            },
        )

        def attributed_source(
            repository,
            source,
            author="KATZE",
            committer=None,
            reason="linked GitHub author",
        ):
            return {
                "repositoryId": repository,
                "source": source,
                "authorAt": "2026-01-03T00:00:00+00:00",
                "committerAt": None,
                "authorLogin": author,
                "committerLogin": committer,
                "attribution": [reason],
            }

        self.assertEqual(
            provenance,
            {
                "commits": [
                    {
                        "sha": "one",
                        "assignedRepositoryId": "1",
                        "sources": [
                            attributed_source("1", "repository-history"),
                            attributed_source("3", "repository-history"),
                            attributed_source("2", "commit-search"),
                        ],
                    },
                    {
                        "sha": "three",
                        "assignedRepositoryId": "1",
                        "sources": [
                            attributed_source(
                                "1",
                                "repository-history",
                                author="other",
                                reason="co-author trailer with matching GitHub noreply user ID and login",
                            )
                        ],
                    },
                    {
                        "sha": "two",
                        "assignedRepositoryId": "1",
                        "sources": [
                            attributed_source(
                                "1",
                                "repository-history",
                                author="other",
                                committer="Katze",
                                reason="merge with linked GitHub committer",
                            )
                        ],
                    },
                ],
                "unresolvedIdentity": {
                    "four": "Unresolved co-author or unlinked author identity."
                },
                "unresolvedRepository": {
                    "external": [
                        attributed_source("3", "repository-history"),
                        attributed_source("4", "commit-search"),
                    ],
                },
            },
        )

    def test_calendar_retains_leap_days_and_limits_partial_weeks(self):
        weeks, by_date = normalize.calendar_weeks(
            2024, datetime(2024, 2, 29).date(), True
        )
        self.assertEqual(
            weeks[8:10],
            [
                {
                    "start": "2024-02-26",
                    "end": "2024-03-03",
                    "status": "partial",
                    "elapsedThrough": "2024-02-29",
                },
                {
                    "start": "2024-03-04",
                    "end": "2024-03-10",
                    "status": "future",
                    "elapsedThrough": None,
                },
            ],
        )
        self.assertEqual(weeks[-1]["start"], "2024-12-30")
        self.assertEqual(weeks[-1]["end"], "2024-12-31")
        self.assertEqual(len(by_date), 366)
        self.assertEqual(by_date[datetime(2024, 2, 29).date()], 8)
        self.assertEqual(by_date[datetime(2024, 12, 31).date()], 52)

    def test_empty_histories_and_unobserved_weeks(self):
        for status, pages, state in (
            ("empty", 0, "partial"),
            ("incomplete", 1, "partial"),
            ("incomplete", 0, "unknown"),
        ):
            with self.subTest(status=status, pages=pages):
                result, _ = normalize.normalize(
                    "katze",
                    2026,
                    NOW,
                    {},
                    [],
                    {"histories": {"katze/wave": {"status": status, "pages": pages}}},
                )
                self.assertEqual(result["weeks"][0]["status"], state)
                self.assertEqual(result["coverage"]["status"], state)
                self.assertEqual(result["weeks"][-1]["end"], "2026-12-31")
                self.assertEqual(len(result["weeks"]), 53)
