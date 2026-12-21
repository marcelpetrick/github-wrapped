# GitHub Wrapped plan

The [live site](https://marcelpetrick.github.io/github-wrapped/) opens instantly with the bundled 2026 recap for `marcelpetrick`. Visitors can choose a username and year, generate public activity, and export the chart. The [requirements](docs/requirements.md) define the acceptance checks.

## Maintenance release 0.3.0

- [x] Verify the existing release and the Pages deployment, then refresh repository About.
- [x] Review all Markdown, links, screenshots, and architecture diagrams. Add Markdown lint to the local and hosted checks.
- [x] Check pinned dependencies against their registries and review security alerts.
- [x] Enforce 100% measured runtime lines, at least 99% measured branches, and an 80% mutation score. Record the results and investigate remaining mutations. [GW-14](docs/requirements.md)
- [x] Run the same pipeline from a clean checkout and confirm the exact `main` commit deploys. [Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50903243524)
- [x] Push the checked `v0.3.0` tag to start publication. [Tagged release run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50905097147)

The tagged run records the final release status. GitHub lists the site archive, changelog, and checksum file with the published release. [GitHub Releases](https://github.com/marcelpetrick/github-wrapped/releases)

## Open product questions

- Investigate coverage of contributions outside owned default branches within the anonymous request budget. [Research log](docs/research.md)
- Improve label placement when many repositories are active in the same week. [Design findings](docs/prototype-findings.md)
