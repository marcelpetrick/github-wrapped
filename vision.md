# GitHub Wrapped — Your year in code

**Version:** 2.0 — consolidated requirements, 2026-12-18  
**Working repository:** `github-wrapped`  
**Initial account:** `marcelpetrick`  
**Initial year:** 2026  
**Proposed deployment:** `https://marcelpetrick.github.io/github-wrapped/` (not yet deployed)

This document supersedes earlier drafts. MUST denotes a requirement; proposed defaults are experiments, not final decisions. The coding agent should use this document as its starting point, not infer requirements from older drafts.

## 1. Product vision

Build a visually exceptional, shareable annual retrospective of a developer's GitHub activity, inspired by Spotify Wrapped. Show how attention shifted between personal software projects, including launches, intense development bursts, overlapping projects, genuine quiet periods and later revivals. Commit volume is a proxy for activity, not time spent, productivity, quality or impact.

The centerpiece is an organic, left-to-right weekly streamgraph with pale, muted, semi-transparent colored waves and repository names inside sufficiently large areas. The approved visual reference is [docs/approved-mockup.png](docs/approved-mockup.png). Treat it as aesthetic inspiration, not a source of data or exact layout requirements. The graph must not resemble evenly spaced Gaussian hills: real bursts, sharp changes and zero-activity intervals matter. A progressive animation should reward watching the year unfold, while a static view remains useful for inspection and sharing.

## 2. Delivery phases and priorities

### Phase A — local design laboratory (current priority)

- Work locally; no public deployment required. A local Python collector is a suitable starting point, with a browser-based HTML/CSS/JavaScript visualization (D3 is a candidate). A simple static-file server is acceptable for local development.
- Collect actual public activity for `marcelpetrick` in 2026, preserve the raw results, and generate normalized JSON. An agent with GitHub access can implement the collection; do not make a credential a product requirement. Use anonymous public access as the baseline even locally.
- Research and compare three distinct UI concepts before committing to one; see [docs/ui-concepts.md](docs/ui-concepts.md). Create actual browser mockups for evaluation. Use mock data with irregular activity and real data for validation.
- Iterate quickly on functionality, appearance, controls, animation and exports. Keep collection, processing and presentation independent. Load a saved dataset without network access; never refetch when changing appearance.
- Do not impose comprehensive unit testing, coverage targets, CI/CD or production-hardening gates during this exploratory phase. Add targeted tests when tricky calculations or failures warrant them. Keep code readable, modular and maintainable; avoid premature abstractions. Manually verify important data and UI behavior.

### Phase B — public GitHub Pages application (after prototype approval)

- Static application where anyone enters a public GitHub username and generates a Wrapped. No login, OAuth, API token, credential entry, PHP, database, hosted backend, server-side proxy or other required service. Everything runs in the browser, except GitHub serving its public data and static assets.
- Port collection to browser-compatible requests, preferably in a Web Worker for responsiveness. Reuse the normalized contract and visualization from Phase A. A worker does not bypass CORS or rate limits.
- First release targets 2026 only. Parameterize year internally from the start; add selectable previous years later. Current-year results are year-to-date, with future dates marked as such, not zero activity.
- Introduce systematic unit/integration tests, accessibility checks, CI and production hardening after the exploratory design stabilizes. Do not treat deployment as a prerequisite for local experimentation.

## 3. Collection scope and attribution

Enumerate all public repositories owned by the account, including forks; identify those with relevant activity in the selected calendar year. Iterate over repositories and fetch paginated commit histories with dates and identity metadata. Collect all qualifying activity before applying presentation filters. Do not exclude a repository merely because it has one commit. Include identifiable contributions to external public repositories; these are expected to be minor for the initial account but may matter for others.

Count commits authored or co-authored by the selected user, and attributable merge commits. The initial user no longer normally uses merge commits; support them for other users. Count a qualifying commit once, even if several attribution rules match. Do not count unrelated upstream commits in forks, or every commit contained in a merge simply because the user merged it. Research author identity mapping, `Co-authored-by` trailers, committer versus author identity, and how to identify a merge performed by the user. Record ambiguous attribution rather than guessing. Deduplicate identical commits within and across fork/upstream histories; document a deterministic repository assignment policy and preserve provenance. Do not assume default-branch history is exhaustive: investigate branch coverage and its request cost. Avoid using repository push timestamps as definitive proof of author activity or absence of activity.

Public external contribution discovery may be incomplete, especially historical activity. Research feasible anonymous discovery mechanisms. Report actual coverage, not a claim of exhaustive history. Deleted, inaccessible, renamed, empty, archived and forked repositories require graceful handling.

### Anonymous private activity

Never access private repositories or request authentication. If GitHub publicly exposes reliable anonymized private contribution counts for the selected user, show them as a distinct aggregate category (neutral gray is a candidate), with no repository names or inferred identities. This matters for users with substantial hidden activity. Investigate whether counts are obtainable in a browser under anonymous access and CORS constraints. Private contribution counts may include non-commit events: do not stack incompatible metrics as though they were verified commits. Use a separate aligned track or explicitly compatible metric if necessary. If unavailable, label unknown/unavailable, never zero. Do not derive private counts by subtracting an incomplete public commit dataset from total contributions. This feature is conditional on feasibility; no login is non-negotiable.

## 4. Data architecture

Three independent layers: collection → normalization/aggregation → rendering/export. Preserve raw public data locally and use versioned JSON for normalized datasets. Browser caching may use IndexedDB or another suitable local store; offer refresh, clear cache, import/export JSON and provenance. Cache by username, year, schema version and collection policy. No refetch for UI changes.

Record repository full name, stable ID if available, fork/upstream identity, creation date, description, primary language, commit SHA, author/committer timestamps, linked identities, co-author evidence, attribution reason and source. Record collection timestamp, selected time boundaries, endpoints/branches covered, failures, pagination status, request budget, incomplete results and unknown fields. Store weekly exact counts and annual totals separately from visual transformations. Keep raw and normalized artifacts free of credentials. Do not commit unnecessary personal email data or raw dumps by default; research notes and sanitized fixtures belong in version control.

Aggregate by ISO calendar week (Monday start), clipping to the selected calendar year. 2026 has ISO week 53; do not hardcode 52 weeks. Include boundary weeks even if their ISO week-year differs, with actual date ranges. Proposed initial timestamp policy: author date in UTC, with explicit documentation and investigation of alternatives. Preserve zero weeks, distinguish unknown or incomplete weeks, and distinguish future weeks. Derive first active week, peak, pauses, returns, active weeks and totals. Repository creation is metadata, not necessarily first contribution.

## 5. Streamgraph and controls

- Horizontal axis: January through December, with weekly resolution, month labels and optional weekly guides. Wave thickness encodes weekly activity under the selected scale. Use exact values in tooltips.
- Provide conventional zero-baseline stacked area and centered streamgraph layouts; investigate wiggle baseline. Preserve real gaps; optional interpolation/smoothing must not invent activity or negative values. Avoid abrupt visual changes caused solely by ranking.
- Focus on the most important projects **per week**, not merely the top repositories for the entire year. Configurable top-N (experiment with 5, 6, 10; proposed default 6). Rank by raw weekly commits initially; compare rolling 3–4-week ranking or hysteresis to reduce flicker, without inventing counts. A project excluded from a week is filtered, not inactive. Clearly distinguish visible and total activity. Optional Other category may be evaluated; do not force minor projects into the main view. One-off annual activity should be hidden by default; exact threshold remains adjustable.
- A repository must retain exactly the same assigned color when it disappears and returns, regardless of weekly rank, within a selected palette/color mode. Assign colors using stable repository identities and deterministic mapping. Keep stacking order stable where practical. Research collision handling when many projects share a limited palette.
- Default color mode: distinct repository colors. Later/experimental mode: color by GitHub primary technology/language (Python, Rust, TypeScript, etc.), with distinguishable shades or labels for projects using the same language; unknown language gets a neutral color.
- Live controls: linear absolute counts, square-root and logarithmic (`log1p`) scaling; layout/baseline; top-N; minimum annual commits and optionally active weeks; opacity; labels on/off; smoothing; curated palette; light/dark mode; repository highlighting; time range and animation controls. Changes operate on cached data. Explain that transforming counts before stacking changes visual proportions; transformed heights are not raw totals.
- Names inside waves where legible; collision handling, fallback legend and accessible tooltips with repository name, date range, exact weekly count and annual total. Hover/touch and keyboard access. Highlight a project across its entire history.
- Animate reveal left-to-right, with fixed full-year geometry and stable scale to avoid misleading rescaling. Play/pause, restart, scrub by week, adjustable speed and skip to full view. Respect reduced motion. Experiment with duration and autoplay; do not finalize prematurely.

## 6. Visual design and usability

Default palette: muted, pale, semi-transparent colors as in the approved mockup. Provide a curated set of presets only; users select palettes, not arbitrary colors. Candidate presets: soft pastel, ocean, aurora, monochrome/high contrast and translucent neon. Validate each in light and dark mode for label contrast, adjacent wave distinction and color-vision accessibility. Background is defined by the selected mode and included in exports. Explore Apple Liquid Glass-inspired translucent controls and subtle depth without compromising chart legibility. Avoid excessive decoration.

The chart is the hero. Use restrained typography, generous spacing, progressive disclosure of advanced settings, clear loading/error/empty states, responsive desktop/mobile layouts and immediate visual feedback. Keep username input and primary Share action easy to find. Provide an explicit preview of the exported image. Evaluate three UI concepts and document tradeoffs before selecting a design.

## 7. Export, sharing and branding

Prominent, distinct **PNG export** and large primary **Share** action. Generate everything inside the browser, without sending datasets to an export service. Provide high-resolution PNG with background, labels and attribution; support chart-only and polished Wrapped social card presets. Social card includes username, year, chart and a small set of accurately labeled statistics. Include a LinkedIn-ready composition (proposed 1200×627 or square; research dimensions and legibility). SVG export is a desirable additional format; animated GIF/WebM/MP4 is later, not a blocker. Preview must reflect the selected settings; allow standardized social composition as an alternative to exact current chart.

Use native file sharing where supported, download fallback everywhere, and suggested post text containing a link to the project. Direct LinkedIn publishing is not required and must not introduce authentication. A shareable URL may encode username, year and visual settings, not secrets or private data; recipients may need to fetch their own data and encounter rate limits. Include small, legible attribution to the actual GitHub Pages project URL on shared images, and clickable links in SVG/post text where supported. PNG text is not clickable. Purpose: encourage recipients to generate their own Wrapped and increase visibility of the project. Working name GitHub Wrapped, tagline Your year in code; check naming/trademark conflicts before public release, no implied GitHub affiliation.

## 8. Anonymous API constraints and failure behavior

Accept the anonymous GitHub REST API primary limit (normally 60 requests/hour/IP); do not introduce authentication to work around it. Research current official API behavior, pagination, CORS, secondary limits, search limits, co-author discovery and historical contribution access. Prefer paginated lists over per-commit requests, use date filters where safe, budget requests and cache results. Inspect rate-limit headers when exposed. Show collection progress and remaining budget when known. On exhaustion, stop issuing requests, explicitly explain the limit and show reset time when available; offer cached/partial results clearly labeled, and retry after reset or manual refresh. Do not silently retry endlessly or present incomplete data as complete. Handle invalid usernames, empty histories, network errors, CORS failures, 403/429 and cancellation. Do not use unofficial proxies, embedded tokens, scraping workarounds that violate constraints, or IP rotation. Research must verify browser feasibility rather than assume it.

## 9. Research and repository documentation

All research, UI concepts, experiments, decisions and known limitations must be recorded as Markdown in `docs/` and committed to the project repository. Maintain [research.md](docs/research.md), [ui-concepts.md](docs/ui-concepts.md), [decisions.md](docs/decisions.md), and [prototype-findings.md](docs/prototype-findings.md). Record sources, dates, reproducible experiments, observed results and unresolved questions. Distinguish verified facts from hypotheses. Update documentation alongside relevant implementation changes; keep it lightweight during prototyping. Preserve the approved visual reference. Use readable code and sensible, small commits; do not introduce heavyweight process gates yet.

## 10. Agent execution order and acceptance

1. Read this vision and companion docs. Research API and visualization feasibility in parallel with UI exploration. Record findings, including blockers.
2. Implement local public collector and normalized data contract; obtain actual 2026 data for `marcelpetrick`. Preserve raw data and coverage metadata. Use mock fixtures if rate limits prevent full collection; label them.
3. Build three browser UI concepts with irregular mock data, compare them, and select/refine with user feedback. Use real data to stress-test dense bursts and sparse periods.
4. Implement live controls, stable colors, filtering, animation, export previews, PNG and sharing flow. Verify no refetch during presentation changes. Manually inspect results in both themes and on narrow screens.
5. Review the local prototype with the user before committing to production architecture. Record findings and unresolved issues. Then add testing/hardening and port collection to static browser-only deployment.

Success means a beautiful, understandable, reproducible weekly chart with honest data coverage, visible bursts and gaps, consistent project identity, controllable clutter, smooth interaction, reliable local PNG export, and prominent sharing. The final site must function without credentials or a backend, including clear rate-limit failure behavior. Do not claim a feature works until tested.

## 11. Remaining decisions (not blockers for prototyping)

- Exact top-N default, ranking window, threshold, Other category, stacking order and smoothing behavior: compare alternatives on actual data.
- Exact timestamp and cross-fork assignment policies; branch and external contribution coverage; co-author/merge attribution feasibility under anonymous limits.
- Anonymous private activity availability and compatible display; omit with explanation if infeasible.
- Final UI concept, curated palette definitions, language coloring behavior, animation timing/autoplay, default scale and export composition.
- Final frontend stack and dependency choices, additional statistics, SVG and later animation exports, cache policy and naming check.

No need to ask the user again about settled constraints: local-first, public-only collection, no login/token/backend, 2026 first, previous years later, curated palettes, light/dark, prominent sharing, browser export, documentation in docs, and testing deferred during heavy prototyping.
