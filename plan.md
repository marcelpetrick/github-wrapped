# GitHub Wrapped plan

The [live site](https://marcelpetrick.github.io/github-wrapped/) opens instantly with the bundled 2026 recap for `marcelpetrick`. Visitors can choose a username and year, generate public activity, and export the chart. The [requirements](docs/requirements.md) define the acceptance checks.

## Current state

GitHub Wrapped v0.4.0 was published on 22 December 2026 at 13:22 CET. The release checks measured 100% line coverage, 100% branch coverage, and an 84.20% mutation score. [Release v0.4.0](https://github.com/marcelpetrick/github-wrapped/releases/tag/v0.4.0) · [Verification record](docs/maintenance.md#release-040)

## Completed for v0.4.0

- [x] Add tooltips for page controls, select choices, summaries, and generated UI. [GW-15](docs/requirements.md)
- [x] Add the top-right project and author links and the About disclosure. [GW-16](docs/requirements.md)
- [x] Verify dependencies, security alerts, documentation, and coverage from a clean checkout. [Maintenance record](docs/maintenance.md#release-040)
- [x] Verify the live deployment and the tagged archive, checksum, and changelog. [Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/51052730464) · [Tagged release run](https://github.com/marcelpetrick/github-wrapped/actions/runs/51054537859)

## Completed for v0.3.0

- [x] Verify the existing release and the Pages deployment, then refresh repository About.
- [x] Review all Markdown, links, screenshots, and architecture diagrams. Add Markdown lint to the local and hosted checks.
- [x] Check pinned dependencies against their registries and review security alerts.
- [x] Enforce 100% measured runtime lines, at least 99% measured branches, and an 80% mutation score. Record the results and investigate remaining mutations. [GW-14](docs/requirements.md)
- [x] Run the same pipeline from a clean checkout and confirm the exact `main` commit deploys. [Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50903243524)
- [x] Publish the checked tag and verify the site archive against its SHA-256 checksum. Confirm that GitHub published the generated changelog and that the archive entry point matches the deployed site. [Tagged release run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50905097147)

## Open product questions

- Investigate coverage of contributions outside owned default branches within the anonymous request budget. [Research log](docs/research.md)
- Improve label placement when many repositories are active in the same week. [Design findings](docs/prototype-findings.md)
