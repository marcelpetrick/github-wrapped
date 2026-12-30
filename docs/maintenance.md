# Maintenance and release record

The default branch and release source are `main`. The first maintenance pass started from `300ddeb`, before the first tagged release.

| Commit | Change and verification |
|---|---|
| `0ab2387` | Replaced the erroneous release badge with a working unreleased status. |
| `300ddeb` | Added the [20 LinkedIn talking points](li_bulletpoints.md). |
| `bbf4225` | Confirmed the source WebM was intact, reproduced the VLC crop, and verified the safer composition and recorder failure paths. |
| `47964ab` | The staged build embeds the default data. Chromium verified zero data requests and zero API calls on default startup and submission. Another handle reaches the worker and receives call counts. |
| `f2f9965` | Added deterministic collector tests and Chromium interaction tests. Coverage evidence comes from the actual application and collector rather than test or dependency code. |
| `833a6e1` | Prepared the tag-triggered build, notes, checksums, and publishing workflow. |

## Coverage

Run `WRAPPED_STRICT_COVERAGE=1 bash localPipeline.sh`. The same command runs in the Pages and release workflows. The local strict run measured the following.

| Scope | Lines | Branches |
|---|---:|---:|
| Browser UI and renderer, merged Chromium V8 entries | 1,547 / 1,547 | 735 / 735 |
| Browser API collector and worker, Node.js coverage | 365 / 365 | 212 / 212 |
| Python collector, coverage.py | 296 / 296 | 90 / 90 |
| Combined | 2,208 / 2,208 | 1,037 / 1,037 |

The gate compares covered counts with measured counts before rounding. It requires 100% measured lines and at least 99% measured branches. It measures the first-party runtime in `web/` and `collector/`. Build and reporting utilities, tests, dependencies, and generated outputs are outside those runtime metrics. The workflow retains machine-readable results and the Pages build exposes badge summaries. The user deferred mutation testing for this release.

## Dependencies and documentation

The dependency review checked the existing Python pins against PyPI and action versions against their stable GitHub releases. No existing pin needed an update. Added exact coverage.py, Playwright, and V8 coverage tool versions with a resolved npm lockfile. npm audit found zero vulnerabilities. Dependabot alerts were enabled and showed zero open alerts.

The three architecture Mermaid diagrams rendered with Mermaid CLI 12.2.0. The root vision stays as the established product specification. The [deployment guide](deployment.md) describes the checked Pages build and release steps.

## Published result

[GitHub Wrapped v0.1.0](https://github.com/marcelpetrick/github-wrapped/releases/tag/v0.1.0) points to `a328cb6`. The [Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50836310870) and [tagged release run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50836607761) passed. The hosted runner measured 2,208 of 2,208 lines and 1,038 of 1,038 branches. Its Chromium run mapped one more branch than the local run and covered it.

The published assets include the static site archive, `SHA256SUMS`, and the generated changelog. The downloaded archive matched its checksum. On the public Pages site, first load made zero separate snapshot requests. Submitting `marcelpetrick` made zero API calls. Generating `octocat` displayed the scan countdown and final call count, and resubmitting reused the saved result.

## Release 0.2.0

The dependency audit confirmed that all 10 Python package pins, eight npm lockfile resolutions, seven GitHub Actions, and Node.js 26.15.1 match their stable upstream versions. The CI Python runtime advances to 3.15.3. The strict pipeline passed locally on those exact runtimes with 2,215 of 2,215 lines and 1,039 of 1,039 branches covered.

The year field defaults to 2026 and accepts years from 2008 through the current UTC year. The browser checks cover historical API date windows, invalid years, per-year caching, cancellation when a newer selection supersedes a request, and the zero-call bundled pair. The repository About now describes the live recap as a victory lap for commits, with topics for the GitHub API and commit history.

Reviewed the runtime update in `2e128a7` and the year feature in `4bbde9d`. The [Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50894001245) deployed the feature and measured 2,215 of 2,215 lines and 1,040 of 1,040 branches. The live browser generated `octocat` for 2025, reused the cached result, and returned to the bundled 2026 view. The [release workflow](https://github.com/marcelpetrick/github-wrapped/actions/runs/50894362679) builds the archive and checksums from the `v0.2.0` tag.

## Release 0.3.0

The documentation review in `d5687cf` aligned the vision and collection guides with the deployed site. The hosted architecture now shows the browser's saved results. Markdownlint checked the Markdown, the referenced media files opened, and Mermaid CLI 12.2.0 rendered all three editable diagrams.

The dependency audit confirmed that the existing runtime and GitHub Actions pins matched their stable versions. The mutation checks pin StrykerJS 10.2.0 and mutmut 3.10.0. The npm lockfile pins patched KaTeX, minimatch, and qs versions through overrides while their parent packages still resolve affected versions. npm audit, the PyPI records for all 24 pinned Python packages, and GitHub Dependabot returned zero advisories for the updated pins.

The mutation gate combines all eight JavaScript runtime modules and both Python collector modules. It counts only killed mutants in the numerator. The report lists any survivors, timeouts, and uncovered mutants separately. The chart and app tests use small DOM fixtures to run quickly. The full Chromium test still runs separately against the staged Pages site.

The baseline Python run killed 913 of 1,383 generated mutants. Tests now assert that a forged co-author trailer, a single-parent commit, and a mismatched merge committer cannot claim someone else's activity. One equivalent survivor replaces the empty fallback for a missing message with a string that still cannot match a trailer. A surviving mutation around an unlinked merge committer was also noted during review. The [plan](../plan.md) tracks the release verification.

The clean checkout of `85f8620` passed the full local pipeline with 2,215 of 2,215 lines, 1,038 of 1,038 branches, and 3,939 of 4,685 mutants killed. The [Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50903243524) covered all 2,215 lines and 1,039 measured branches. It killed 3,941 of 4,685 mutants (84.12%), with 696 survivors and 48 timeouts. Its uploaded reports contain the individual mutations. The live site served the checked entry point and the same three quality badge values. Chromium opened and resubmitted the default `marcelpetrick` and 2026 pair with zero GitHub API calls.

The browser cache tests verify immediate reuse and expiration at 24 hours. Some mutations that shorten the lifetime survived because those tests leave the interval between these observations open. The release keeps the documented 24-hour lifetime.

The `v0.3.0` tag points to `85f8620`. GitHub published the site archive, checksum file, and generated changelog on 21 December 2026 at 22:48 CET. An independent download matched `SHA256SUMS`, and the archive entry point matched the deployed site byte for byte. [Tagged release run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50905097147) · [Release v0.3.0](https://github.com/marcelpetrick/github-wrapped/releases/tag/v0.3.0)

The final review checked the three maintenance commits `d5687cf`, `85f8620`, and `f821f92`. The first refreshes usage and enables Markdown lint. The second runs the same mutation gate in the clean local, Pages, and release pipelines. A run below the 80% floor failed without producing a badge. The third updates release evidence and the plan. Its diff from the release tag contains only those two Markdown files, and its Pages run passed. The cache timing assertion gap remains recorded above. [Documentation Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50905987050)

## Release 0.4.0

The maintenance review started at `a3f938d` on local and remote `main`. The repository uses the same branch for Pages deployment and as the source for release tags. The prior tag, `v0.3.0`, points to `85f8620`. The tagged workflow passed and the downloaded site archive matched `SHA256SUMS`. [Baseline Pages run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50987481202) · [Baseline tagged run](https://github.com/marcelpetrick/github-wrapped/actions/runs/50905097147)

The pinned direct dependencies, Python tools, CI runtimes, and GitHub Actions matched stable registry releases. npm audit and GitHub Dependabot showed no open alerts. Retained the existing transitive pins where parent constraints disallow newer versions and retained the patch available only in the mutation tooling's dependency tree for the next mutation maintenance pass.

The documentation review in `39b997e` moved the [product vision](vision.md) into `docs/`. The README remains the GitHub entry point, AGENTS.md is the repository's agent instruction file, and plan.md tracks the current release. Pinned Markdownlint passed, the documentation links resolved, all six screenshots decoded, and Mermaid CLI 12.2.0 generated all three architecture diagrams.

The browser journey checks titles for controls, options, summaries, and generated rows. It verifies the current choice on a closed select, Unicode repository names in tooltips, and the project notice's links, hover expansion, and keyboard toggle. The hover and touch layouts were also reviewed in Chromium. [GW-15 and GW-16](requirements.md) · [Browser check](../scripts/check_browser_ui.mjs)

Review of `eb09eb868f9dd8ab673a6844abbf4ad7d082a957` reproduced the staged site, browser journeys, and DOM contracts in a clean clone. Local checks covered all 2,243 measured runtime lines and 1,040 measured branches. Per the user request, the local maintenance run omitted mutation testing and Docker. GitHub measured 2,243 of 2,243 lines and 1,041 of 1,041 branches, and killed 3,964 of 4,708 mutants (84.20%), with 696 survivors and 48 timeouts. Every mutation in the added tooltip code was killed. The existing chart inspection tests still do not detect several viewport-positioning mutations. [Pages run and quality evidence](https://github.com/marcelpetrick/github-wrapped/actions/runs/51052730464)

GitHub published the `v0.4.0` tag at that exact commit on 22 December 2026 at 13:22 CET. The release archive matched the downloaded `SHA256SUMS`. Its HTML entry point matched the deployed site byte for byte. The generated changelog lists the changes since `v0.3.0`. The branch and tag checks passed, and the live Pages coverage and mutation badges matched the release archive. [Tagged release run](https://github.com/marcelpetrick/github-wrapped/actions/runs/51054537859) · [Tagged Pages check](https://github.com/marcelpetrick/github-wrapped/actions/runs/51054538226) · [Release v0.4.0](https://github.com/marcelpetrick/github-wrapped/releases/tag/v0.4.0)

## Dependency maintenance

Dependabot alert 1 identifies domutils 3.2.2 in the render test tools. LinkeDOM
still requests htmlparser2 10.1.0, which requires the affected domutils 3 series.
The scoped override uses htmlparser2 12.0.0. Both of LinkeDOM's dependency paths
now resolve domutils 4.1.2. The render contract and mutation checks exercise
the override. Remove it when LinkeDOM adopts a patched parser dependency.

The dependency review retains linkify-it-py 2.2.3. The current markdown-it-py
release requires a version below 3.0.0.
