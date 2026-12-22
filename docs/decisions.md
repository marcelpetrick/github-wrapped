# Decision log — 2026-12-18

Confirmed in discussion: local browser prototype first; Python suitable for initial collection; public GitHub Pages later; no login/token/backend; public owned repositories, forks and discoverable external contributions; authored/co-authored/attributable merge commits; anonymous private aggregate only if publicly available and compatible; weekly top-N configurable; stable repository colors across pauses; curated muted pastel default with alternative neon; light/dark; language coloring as later option; PNG and prominent sharing with project URL; 2026 first, previous years later; research in version-controlled Markdown; broad testing deferred until design stabilizes.

Proposed, not confirmed: default top-N 6, UTC author timestamps, D3, editorial UI as first experiment, rolling ranking/hysteresis, SVG export priority, exact social image dimensions. See vision for remaining decisions.

## First local prototype

- **GW-01** The user requested a local prototype for `marcelpetrick`, three creative UI ideas, atomic commits, and a short README. The initial vision, starter documentation and visual reference and README go to GitHub. Prototype implementation and evidence stay local for design review.
- **GW-02** Use Python's standard library for collection. The checked-in snapshot contains sanitized counts and coverage. Raw API responses and detailed provenance stay in the local collection directory. This keeps the prototype usable without GitHub API requests from the browser.
- **GW-03** Use browser-native SVG and JavaScript. The same renderer supplies three layouts without a package install. Start the real snapshot with square-root scaling, six repositories per week, and a two-commit minimum for the year. These are comparison defaults.
- **GW-04** Use a 1200×627 social layout rendered at 2× and a chart-only composition. The PNG includes the selected appearance, recorded-data scope, and intended project URL. The public Pages deployment is future work.
- **GW-05** The user asked to omit testing during this design pass. Capture design screenshots and review the implementation. Defer automated tests, mutation, coverage and CI gates.

## Reference design and year details

- **GW-01** The user asked for launch and use instructions, a screenshot immediately after the README introduction, atomic commits, and a GitHub push.
- **GW-03** The user reaffirmed the approved blue, teal, violet, and pink reference and asked for names on all plotted repositories. Use a dark Nightfall palette and stacked ribbons by default. Put names inside ribbons when they fit and use a wave-anchored callout for thin or crowded bands. Keep actual gaps and weekly counts.
- **GW-03** Skip off-range rankings and invisible geometry when drawing. Update the displayed week label only when the integer week changes. The clip still moves on each frame.
- **GW-06** The user asked for commit leaders, streaks, pauses followed by a return, stars, forks, and other year details. Use recorded UTC dates and public counters from the snapshot. Count pauses only between two active dates in the same repository when at least one full day lies between them.
- **GW-07** The user asked for a short video from the web interface, plus a committed clip with the screenshot's appearance and a GitHub Wrapped project reference. Use native browser recording with MP4 preferred and WebM as a fallback. Use H.264 High with 4:2:0 color for the LinkedIn clip, and hold the completed chart for reading. Print the live GitHub repository URL in the video.

- **GW-02** The user reported that the profile showed over 9,000 contributions and asked to keep the true totals visible when the chart is filtered. Expand the public commit snapshot with a Git branch scan and show GitHub's published contribution total separately. Display chart-visible, selected-week, and full-snapshot counts independently.
- **GW-07** The user requested 1.5× playback for the committed clip. Use the screenshot's Light mode and palette. Focus the clip on repositories with at least 100 collected commits so labels remain easy to read. Show the cutoff and both unfiltered summary totals on the card.

## GitHub Pages and repository About

- **GW-08** The user asked for GitHub Pages with checks before deployment after pushes to `main`, plus README badges and updated repository About metadata. Create `main` from the pushed prototype and set it as the default. Keep the existing `master` branch available. Publish a checked static artifact using GitHub Actions.
- **GW-08** Publish the bundled public snapshot, illustrative data, browser application, and reference MP4. Collection stays in the local CLI. The public site can import saved JSON.
- **GW-08** Replace the old “Create your own chart for your annual activity! #wip” description with one about saved public data, weekly waves, insights, and PNG or video exports. The [collector](../collector/collect.py), [chart](../web/chart.js), [insights](../web/insights.js), and [exporters](../web/export.js) support the wording. The topic list covers the domain, visualization, technologies, hosting, and video export.
- **GW-09** The user asked for a replaceable GitHub username on Pages and approved the browser-only plan. Prefill `marcelpetrick`, keep the bundled snapshot as the initial view, and collect anonymous public REST activity in a module worker on submission. Cache only the normalized results. Keep full commit totals and profile contributions distinct from what the browser can observe.
- **GW-12** The user requested an editable year. Keep `2026` prefilled beside `marcelpetrick`; accept whole years from 2008 through the current UTC year. Only that default pair uses the bundled snapshot. Collection cancellation, cached results, and browser source labels use the selected year.

- **GW-13** Reuse up to five normalized results in the same browser for 24 hours. Keys include the username and year. A fresh scan bypasses the selected entry, and clearing it leaves other results available.
- **GW-08** Update the About description to invite visitors to give their commits a victory lap. It names both inputs, the public scope, and the animated waves, insights, PNGs, and videos the page provides without a login. Keep the existing Pages homepage and topics.

## Page tooltips

- **GW-15** The user asked for a tooltip on every option and UI item. Treat each distinct control, choice, and data readout as an item. A shared tooltip can describe a label and its control or a readout and its icon. A closed select shows help for its current choice on hover. Each option also carries tooltip text for platforms that display it in the open native menu. Use the existing chart inspection for week-specific values and provide explanations for generated items when they appear. Extend the [browser checks](../scripts/check_browser_ui.mjs) to exercise tooltip coverage through the built page.

## Project and author notice

- **GW-16** The user asked for a compact notice at the top right of the page. Put the tool's purpose, stack, and measured line coverage in the expanded notice alongside links to the GitHub project, author profile, and license. Use the existing pipeline's coverage scope, which combines the first-party JavaScript and Python runtime in `web/` and `collector/`. Verify the expanded content and links in the [browser checks](../scripts/check_browser_ui.mjs). See the [coverage evidence](maintenance.md#release-030).
