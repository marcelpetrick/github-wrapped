# SPDX-License-Identifier: GPL-3.0-or-later
"""Run the Python collector against deterministic public API fixtures."""

import json
import runpy
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import UTC, datetime, timedelta
from email.message import Message
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from collector import normalize

# The supported standalone script resolves this sibling through its own directory.
with patch.object(sys, "path", [str(Path(normalize.__file__).parent), *sys.path]):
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
            self.assertEqual(len(result), 2)
            self.assertIn(
                "q=r%C3%A9sum%C3%A9", client.call_args_list[0].args[0].full_url
            )
            self.assertEqual(client.call_args_list[1].args[0].full_url, NEXT)
            self.assertIsNone(
                client.call_args_list[0].args[0].get_header("Authorization")
            )
        recorded = json.loads(
            (self.directory / "response-001.json").read_text(encoding="utf-8")
        )
        self.assertEqual(
            recorded["body"], [{"name": "Résumé", "secrets": {"other": 1}}]
        )
        self.assertEqual(recorded["request"]["cors"]["origin"], "*")
        self.assertEqual(github.remaining, 1)
        self.assertIsNotNone(github.reset)
        with self.assertRaisesRegex(collect.CollectionError, "Local request budget"):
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
            (api_error(503, b'{"message":"temporary"}'), "HTTP 503", None),
            (api_error(403, b"invalid JSON"), "Could not read", "declined further"),
            (api_error(500, b"invalid JSON"), "Could not read", None),
            (
                api_error(
                    429,
                    b'{"message":"wait"}',
                    **{
                        "Retry-After": "30",
                        "X-RateLimit-Reset": "1770000000",
                    },
                ),
                "Retry-After: 30",
                "rate limit reached",
            ),
            (
                api_error(403, b'{"message":"Secondary rate limit"}'),
                "rate limit reached",
                "rate limit reached",
            ),
            (
                api_error(403, b'{"message":"wait"}', **{"X-RateLimit-Remaining": "0"}),
                "rate limit reached",
                "rate limit reached",
            ),
            (
                api_error(403, b'{"message":"wait"}', **{"Retry-After": "30"}),
                "rate limit reached",
                "rate limit reached",
            ),
            (api_error(403, b'{"message":"forbidden"}'), "HTTP 403", None),
        ]
        for reply, error, stopped in cases:
            with self.subTest(error=error, stopped=stopped):
                github = collect.GitHub(self.directory, 4)
                with patch.object(collect, "urlopen", side_effect=reply):
                    with self.assertRaisesRegex(
                        collect.CollectionError, error
                    ) as failure:
                        github.request(NEXT)
                    self.assertEqual(failure.exception.status, reply.code)
                    if stopped:
                        self.assertIn(stopped, github.stop)
                    else:
                        self.assertIsNone(github.stop)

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
                self.assertEqual("Reset at" in github.stop, bool(reset))

    def test_collection_keeps_public_results_and_reports_history_status(self):
        owned = repo(1, "wave", default_branch="trunk")
        external = repo(2, "outside", owner="elsewhere")
        private = repo(3, "private", private=True, visibility="private")
        empty = repo(4, "empty")
        broken = repo(5, "broken")
        with patch.object(collect.GitHub, "pages") as pages:

            def fixture(path, **parameters):
                if path == "/users/katze/repos":
                    yield [owned, private, empty, broken]
                elif path == "/search/commits":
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
                    self.assertEqual(parameters["sha"], "trunk")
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
        self.assertEqual(coverage["search"]["status"], "limited to first 200 matches")
        self.assertEqual(coverage["histories"]["katze/empty"]["status"], "empty")
        self.assertEqual(coverage["histories"]["katze/broken"]["status"], "incomplete")
        self.assertTrue(coverage["ownedListingComplete"])
        self.assertEqual(coverage["discoveredExternalRepositories"], 1)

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
        with patch.object(sys, "argv", args):
            with patch.object(
                collect, "collect", return_value=({}, [], {"histories": {}})
            ):
                collect.main()
                original = target.read_bytes()
                self.assertEqual(json.loads(original)["username"], "katze")
                with self.assertRaises(SystemExit) as failure:
                    collect.main()
                self.assertEqual(failure.exception.code, 1)
                self.assertEqual(target.read_bytes(), original)
            for problem, code in (
                (collect.CollectionError("offline"), 1),
                (KeyboardInterrupt(), 130),
            ):
                with patch.object(collect, "collect", side_effect=problem):
                    with self.assertRaises(SystemExit) as failure:
                        collect.main()
                    self.assertEqual(failure.exception.code, code)
        self.assertEqual(len(list(self.directory.glob("*/requests.json"))), 4)
        self.assertEqual(len(list(self.directory.glob("*/normalized.json"))), 1)

    def test_cli_entry_point(self):
        with patch.object(sys, "argv", ["collect", "--help"]), patch.object(
            sys, "path", [str(Path(normalize.__file__).parent), *sys.path]
        ), self.assertRaises(SystemExit) as failure:
            runpy.run_path(collect.__file__, run_name="__main__")
        self.assertEqual(failure.exception.code, 0)


class NormalizeTests(unittest.TestCase):
    def test_timestamps_identity_and_counters(self):
        self.assertEqual(normalize.identity("Re\u0301SUMÉ 日本🌊"), "résumé 日本🌊")
        self.assertEqual(
            normalize.timestamp("2026-01-03T02:00:00+02:00").utcoffset(), timedelta()
        )
        for value in (None, "bad", "2026-01-03"):
            self.assertIsNone(normalize.timestamp(value))
        for value in (None, True, -1):
            self.assertIsNone(normalize.public_counter(value))
        self.assertEqual(normalize.public_counter(0), 0)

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
        result = data["repositories"][0]
        self.assertEqual(result["name"], "Résumé日本🌊")
        self.assertEqual(result["total"], 3)
        self.assertEqual(result["activityDates"], ["2026-01-03"])
        self.assertEqual(result["stargazerCount"], 4)
        self.assertIsNone(result["forkCount"])
        self.assertIsNone(result["counts"][-1])
        self.assertEqual(len(provenance["commits"][0]["sources"]), 3)
        self.assertEqual(set(provenance["unresolvedIdentity"]), {"four"})
        self.assertEqual(set(provenance["unresolvedRepository"]), {"external"})
        self.assertEqual(data["coverage"]["unresolvedIdentityCount"], 1)
        self.assertEqual(data["coverage"]["unresolvedRepositoryCount"], 1)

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
