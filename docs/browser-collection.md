# Browser collection plan

## Outcome

GW-09 adds a GitHub username field to the Pages site. It starts with `marcelpetrick` and the bundled 2026 snapshot. Selecting **Generate Wrapped** collects public activity for the entered account. The request starts explicitly, so opening the site, typing, and adjusting chart controls use no GitHub REST quota.

## Implementation

1. Add the username form, loading state, cancellation, and a way to return to the bundled snapshot.
2. Collect public REST results in a module worker. List owned public repositories for metadata, then run dated commit search and check a bounded set of owned default-branch histories. Report coverage and preserve a usable partial result if GitHub limits a scan.
3. Normalize UTC dates, deduplicate commits, and produce the existing version 1 weekly dataset. Reuse the chart, totals, insights, and PNG, video, and JSON exports. Keep GitHub profile contributions separate and show that metric only when it is available.
4. Save normalized results in the browser by username, year, schema, and collection policy. Allow an explicit fresh scan and cache clearing. Raw API responses and email addresses stay out of browser storage and exported snapshots.
5. Check normalization, anonymous request handling, and cancellation. Verify the form on Pages, including a different public account, cache reuse, and switching back to the bundled data. Ship through the existing `main` workflow.

The default year is 2026. The **Year** field accepts a whole year from 2008 through the current UTC year. A browser scan uses anonymous public REST and has less coverage than the bundled native Git scan. The site labels its scope and retains that original snapshot as a separate source. [GitHub CORS support](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests) · [REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) · [Commit search](https://docs.github.com/en/rest/search/search#search-commits)

## Collection and cache policy

The worker uses at most 52 requests total, with ceilings of 10 search requests and 16 owned-history requests. It follows pagination, divides search ranges that hit GitHub's result cap, and stops a request category when the response reports a rate limit. Activity includes verified authors and, in scanned histories, linked merge committers and co-authors with the account's numeric GitHub noreply identity. Other branches and activity GitHub cannot reliably attribute may be missing.

The browser retains up to five normalized results. **Generate Wrapped** reuses a saved result for the selected username and year for up to 24 hours. **Fetch fresh data** bypasses that saved result, and **Clear saved result** removes only that pair. The bundled snapshot is always available from the dataset menu. Private activity and the GitHub profile contribution total are unavailable on generated results.

The Pages build embeds the normalized default snapshot as JSON in `index.html`. Loading the page or submitting `marcelpetrick` with `2026` makes zero GitHub API calls. Changing either value selects a different collection key. The form displays how many API calls have started and how many requests are left in the scan. GitHub's own quota is shown when its response supplies that information. Reopening cached results takes zero API calls.

## Verification

Reviewed implementation commit `7af3c36` for source switching, cancellation, and partial-result handling. Source switches clear the prior collection message. The deployment pipeline verifies worker and module paths and runs six fixture checks for normalization, pagination and deduplication, capped search ranges, rate-limited results, request budgets, cancellation, and invalid or unknown users.

A local Chromium session opened the bundled snapshot, generated a partial public snapshot for `octocat`, reused its saved result, then switched back to the bundled 7,237-commit dataset. The generated view used the same chart and totals as imported snapshots.
