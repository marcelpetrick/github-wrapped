# Research backlog and evidence log

The table records the initial research questions. The experiments below describe the first public collection. See the [browser collection guide](browser-collection.md) for the deployed request budget, cache, and verification.

| Topic | Question / experiment | Candidate source |
|---|---|---|
| Repository discovery | Public owned repos, forks, pagination, archived/empty repos | <https://docs.github.com/en/rest/repos/repos> |
| Commit history | Date filters, author filters, branch coverage, co-author trailers, merges, SHA deduplication | <https://docs.github.com/en/rest/commits/commits> |
| External contributions | Historical anonymous discovery, search limits, events retention | <https://docs.github.com/en/rest/search/search>, <https://docs.github.com/en/rest/activity/events> |
| Rate limits | Verify 60/hour/IP primary limit, headers, reset, secondary limits, request budget for initial account | <https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api> |
| Private aggregate | Public contribution calendar visibility, metric semantics, CORS; no auth or proxy | <https://docs.github.com/en/account-and-profile> |
| Browser constraints | Test fetch/CORS, exposed headers, worker behavior, cancellation, caching | <https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API> |
| Streamgraph | Compare stack baselines, interpolation, stable order, top-N churn, transforms | <https://d3js.org/d3-shape/stack> |
| Export | SVG-to-canvas PNG, fonts, background, device pixel ratio, browser file sharing | <https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API> |
| Hosting | Static Pages deployment and project base path | <https://docs.github.com/en/pages> |
| UI | Curated palettes, contrast, reduced motion, glass controls, LinkedIn image dimensions | Official platform guidance and WCAG |

For each experiment record date, source URL, hypothesis, method, observed result, limitations, decision and follow-up. Distinguish documentation claims from verified runtime behavior. Never include tokens or unnecessary personal data. Commit findings in Markdown. The anonymous API limit is an accepted product constraint, not a reason to introduce login.

## 2026-12-18 · Anonymous collection and coverage

The first run used a budget of 60 anonymous requests and discovered 108 owned repositories. It completed 24 default-branch histories and recorded 4,357 qualifying commits in 24 repository rows. It stopped on the local budget with two core requests reported as remaining. The resulting 53 week slots include two future weeks. Eight identity candidates remained unresolved. An elapsed zero represents zero commits in the collected subset. Raw responses and detailed attribution provenance stay in `.local/github/` on the collection machine. [First snapshot](https://github.com/marcelpetrick/github-wrapped/blob/25aedae/data/real.json), [GitHub REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api), [commit history API](https://docs.github.com/en/rest/commits/commits)

The first snapshot used broad author search. A follow-up used `-user:marcelpetrick` to search outside owned repositories. The first page contained 100 hits across 96 repositories and 13 distinct SHAs. One SHA appeared 59 times. GitHub reported these repositories as non-forks, so the fork flag alone cannot distinguish mirrors. The CLI searches external repositories separately and leaves unresolved placements unassigned. The current bundled snapshot incorporates a later scan of public Git branches. Author search can still miss co-authorship and merges. [Expanded scan](prototype-findings.md#expanded-public-coverage), [Search API](https://docs.github.com/en/rest/search/search), [search syntax](https://docs.github.com/en/search-github/searching-on-github/searching-commits)

The collector sent a localhost Origin and observed `Access-Control-Allow-Origin: *` plus rate-limit headers in REST responses. Later browser checks verified anonymous collection on Pages. GitHub profile contribution totals can cover multiple activity types. The app reports anonymous private commit activity as unavailable. [Browser verification](browser-collection.md#verification), [profile contributions](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference)

## 2026-12-18 · Chart treatments

The SVG renderer uses a centered or zero baseline and weekly top-N selection by raw count. Smoothing tapers ribbons to zero at their boundaries and leaves empty week slots intact. Palette assignment uses stable repository IDs across filters; colors can repeat when the palette is exhausted. Square-root scaling exposes smaller projects in the real snapshot. Wiggle, rolling ranking, and language coloring are open design experiments. [Chart implementation](../web/chart.js)
