# Research backlog and evidence log

Status: initial research plan; no new API experiments have been performed in this handoff. Verify official documentation and actual browser behavior before asserting feasibility.

| Topic | Question / experiment | Candidate source |
|---|---|---|
| Repository discovery | Public owned repos, forks, pagination, archived/empty repos | https://docs.github.com/en/rest/repos/repos |
| Commit history | Date filters, author filters, branch coverage, co-author trailers, merges, SHA deduplication | https://docs.github.com/en/rest/commits/commits |
| External contributions | Historical anonymous discovery, search limits, events retention | https://docs.github.com/en/rest/search/search ; https://docs.github.com/en/rest/activity/events |
| Rate limits | Verify 60/hour/IP primary limit, headers, reset, secondary limits, request budget for initial account | https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api |
| Private aggregate | Public contribution calendar visibility, metric semantics, CORS; no auth or proxy | https://docs.github.com/en/account-and-profile |
| Browser constraints | Test fetch/CORS, exposed headers, worker behavior, cancellation, caching | https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API |
| Streamgraph | Compare stack baselines, interpolation, stable order, top-N churn, transforms | https://d3js.org/d3-shape/stack |
| Export | SVG-to-canvas PNG, fonts, background, device pixel ratio, browser file sharing | https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API |
| Hosting | Static Pages deployment and project base path | https://docs.github.com/en/pages |
| UI | Curated palettes, contrast, reduced motion, glass controls, LinkedIn image dimensions | Official platform guidance and WCAG |

For each experiment record date, source URL, hypothesis, method, observed result, limitations, decision and follow-up. Distinguish documentation claims from verified runtime behavior. Never include tokens or unnecessary personal data. Commit findings in Markdown. The anonymous API limit is an accepted product constraint, not a reason to introduce login.
