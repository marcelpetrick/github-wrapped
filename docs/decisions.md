# Decision log — 2026-12-18

Confirmed in discussion: local browser prototype first; Python suitable for initial collection; public GitHub Pages later; no login/token/backend; public owned repositories, forks and discoverable external contributions; authored/co-authored/attributable merge commits; anonymous private aggregate only if publicly available and compatible; weekly top-N configurable; stable repository colors across pauses; curated muted pastel default with alternative neon; light/dark; language coloring as later option; PNG and prominent sharing with project URL; 2026 first, previous years later; research in version-controlled Markdown; broad testing deferred until design stabilizes.

Proposed, not confirmed: default top-N 6, UTC author timestamps, D3, editorial UI as first experiment, rolling ranking/hysteresis, SVG export priority, exact social image dimensions. See vision for remaining decisions.


## First local prototype

- **GW-01** The user requested a local prototype for `marcelpetrick`, three creative UI ideas, atomic commits, and a short README. The initial vision, starter documentation and visual reference and README go to GitHub. Prototype implementation and evidence stay local for design review.
- **GW-02** Use Python's standard library for collection. The checked-in snapshot contains sanitized counts and coverage. Raw API responses and detailed provenance stay in the local collection directory. This keeps the prototype usable without GitHub API requests from the browser.
- **GW-03** Use browser-native SVG and JavaScript. The same renderer supplies three layouts without a package install. Start the real snapshot with square-root scaling, six repositories per week, and a two-commit minimum for the year. These are comparison defaults.
- **GW-04** Use a 1200×627 social layout rendered at 2× and a chart-only composition. The PNG includes the selected appearance, recorded-data scope, and intended project URL. The public Pages deployment is future work.
- **GW-05** The user asked to omit testing during this design pass. Capture design screenshots and review the implementation. Defer automated tests, mutation, coverage and CI gates.
