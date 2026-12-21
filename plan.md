# GitHub Wrapped plan

The [live site](https://marcelpetrick.github.io/github-wrapped/) opens instantly with the bundled 2026 recap for `marcelpetrick`. Visitors can choose a username and year, generate public activity, and export the chart. The [requirements](docs/requirements.md) define the acceptance checks.

## Maintenance release 0.3.0

- [x] Verify the existing release and the Pages deployment, then refresh repository About.
- [x] Review all Markdown, links, screenshots, and architecture diagrams. Add Markdown lint to the local and hosted checks.
- [x] Check pinned dependencies against their registries and review security alerts.
- [ ] Enforce 100% measured runtime lines, at least 99% measured branches, and an 80% mutation score. Record the results and investigate remaining mutations. [GW-14](docs/requirements.md)
- [ ] Run the same pipeline from a clean checkout and confirm the exact `main` commit deploys.
- [ ] Publish the checked tag and verify the site archive, changelog, and checksums from GitHub Releases.

## Open product questions

- Investigate coverage of contributions outside owned default branches within the anonymous request budget. [Research log](docs/research.md)
- Improve label placement when many repositories are active in the same week. [Design findings](docs/prototype-findings.md)
