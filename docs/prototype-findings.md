# Prototype findings

## 2026-12-18 — initial visual discussion

An early mock with evenly distributed smooth hills was rejected as unrepresentative. The subsequent irregular activity-wave mock was positively received; see [approved-mockup.png](approved-mockup.png). Keep muted pale translucent colors, real bursts and quiet gaps. The mock is illustrative, not verified GitHub data or a functioning application.

## Experiment log template

- Date / experiment / hypothesis:
- Dataset and coverage:
- Implementation and settings:
- Observed behavior (screenshots or reproducible steps):
- Problems and tradeoffs:
- Decision / next step:

No collector, public site, export implementation or runtime validation has been completed in this handoff.

## 2026-12-18 · Local comparison

Open the three [concept views](ui-concepts.md#local-comparison) from the same fixture. Desktop Chromium captures show the three layouts; a narrower 430px capture informed the Editorial layout. The [real snapshot](screenshots/editorial.webp) shows the December outlier and the future-week band. The illustrative view's longer contiguous ribbons provide room for in-wave names. The real snapshot often needs the legend to name short ribbons.

The first public snapshot recorded 4,357 commits, 24 active repositories and 48 active weeks. That run completed 24 of 108 discovered default-branch histories. Chart filters changed the visible total and preserved the recorded total for the selected range. The later [expanded scan](#expanded-public-coverage) replaced the bundled data.

The export offers a social card and a chart-only PNG. Chromium rendered the 2400×1254 social card in the [export preview](screenshots/export-preview.webp). Native file sharing depends on the device. Browser support beyond the local design environment, touch and assistive-technology behavior, anonymous private activity, broader history coverage, palette accessibility and production data collection remain open.

## Commit review

| Commit | Scope | Findings and disposition |
|---|---|---|
| `9cb3de1` | Vision and ZIP contents | The archived vision matched the root copy. Imported the four companion Markdown files and approved image. The project still needed a README and license, added in `376b15c`. |
| `376b15c` | GitHub README and GPL | The README links to the initial vision, concept notes and reference. Local launch instructions and current screenshots accompany the prototype documentation. |
| `25aedae` | Anonymous collector and snapshot | Raw files are ignored. Snapshot coverage remains partial. The collector has a separate external discovery experiment; the committed snapshot preserves the first run's policy and results. Black and Ruff passed. |
| `cb033c9` | Browser prototype | Independent static review identified fractional week indexing, malformed imports and data-source errors that obscured provenance. The commit rounds integer inputs, validates imports and preserves chart provenance on load failure. It also clears an active preview when the dataset changes, stops playback on range edits, keeps empty ranges inspectable, and announces keyboard inspection. JavaScript syntax checks passed. |

No test files, test runs, mutation testing, or coverage checks were added in this phase.

## Nightfall and insights iteration

The [desktop view](screenshots/editorial.webp) shows the stacked Nightfall design. During the first Nightfall iteration, Chromium rendered 23 chart labels for 23 visible legend entries. The default chart still uses a two-commit minimum for the year. The [export preview](screenshots/export-preview.webp) displays a 2400×1254 image. In dense imports, callouts can overlap after free label slots run out. Fast-changing ribbons can also cross a label near a smoothed edge.

We replayed the original 4,357 attributed commits from the saved provenance to retain distinct UTC dates. Every prior repository and week count matched. At that stage, the insights showed a 19-day observed streak, a 750-commit peak week, and 63 pauses for codingWithGPT. QtScrobbler led public counters among snapshot repositories with 25 stars and 3 forks at collection. The [insights screenshot](screenshots/insights.webp) uses the later expanded snapshot.

| Commit | Review evidence |
|---|---|
| `02b14b4` | Static review traced the cropped geometry and exact totals. The keyboard end index now stays integral during fractional playback. No timings were benchmarked. |
| `e46d680`, `5db8c21` | Chromium rendered the dark Nightfall chart, the three concept views, and the PNG preview. |
| `e44a5a0` | The default public view showed label and legend parity. Dense-label limitations remain documented above. |
| `aa0e6ba` | Original counts and coverage matched the preserved provenance. Black and Ruff passed. |
| `961ae18` | Chromium rendered all six insight cards. Older snapshots can omit daily activity and public counters. |

## Video export

In Chromium, **Render video** downloaded a 1920×1080 H.264 MP4 from the saved 2026 snapshot with Light mode and 2× playback. The download lasted 6.515 seconds. The browser shares the PNG chart renderer, and its video composition prints the repository URL and preserves the partial-coverage label. The browser implementation is in `4b8edce`.

The [committed MP4](../media/github-wrapped-marcelpetrick-2026.mp4) uses Light mode, Nightfall, Stacked, square-root scale, six projects per week, and the full year. The chart includes repositories with at least 100 collected commits. Annual totals still describe the full snapshot. Chromium rasterized 288 frames. FFmpeg encoded them using libx264 at 30 fps, CRF 15, the slow preset, High profile, 4:2:0 chroma, and fast start. The clip opens with a 0.4-second hold, reveals at 1.5× over about 6.3 seconds, and holds the completed chart for the remainder.

`ffprobe -v error -show_streams -show_format media/github-wrapped-marcelpetrick-2026.mp4` reports 1920×1080, 30 fps, 9.60 seconds, and 462,741 bytes. FFmpeg decoded the complete file without errors. These measurements fall within the organic video requirements. [LinkedIn video requirements](https://www.linkedin.com/help/linkedin/answer/a7494039)

## Expanded public coverage

The first run's 4,357 was already the unfiltered snapshot total. It fetched 24 of 108 default-branch histories and stopped at its anonymous request budget. A separate public Git scan cloned the cached inventory with `git clone --bare --filter=tree:0 --no-tags`, enumerated `refs/heads`, and read commit metadata with `git log --branches`. It covered 197 branch heads across all 108 inventoried owned repositories. After retaining existing assignments and deduplicating by SHA, the snapshot contains 7,237 observed public commits across 70 repositories and 51 active weeks. Attribution used previously REST-linked identities and numeric GitHub noreply identity, including attributable merge and co-author matches. Nine extra REST search pages yielded zero unique SHAs beyond this snapshot. External, unlinked, and private activity can still be missing. Raw files and identity evidence stay local. The original CLI refresh still uses the REST collection policy.

The public calendar heading and the sum of its 365 displayed day counts both gave 9,307 contributions for 2026 on 18 December at 09:50 UTC. The calendar includes activity types beyond commits. The app preserves that published figure separately from collected, deduplicated public commits. [Public calendar](https://github.com/users/marcelpetrick/contributions?from=2026-01-01&to=2026-12-31) · [GitHub contribution criteria](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference)

Commits `0960502` and `7721930` introduced separate metrics and the expanded data. The normalized repository totals add up to 7,237, and the encoded MP4's full chart frame shows both figures plus the cutoff.

## Video safe area

The reported VP8 WebM decoded as 1920×1080 with square pixels and retained the complete text. Center-cropping it to the player viewport at 1728×1080, a 96-pixel loss on each side, reproduced the clipped heading, total, and attribution. New 1080p video exports inset the content by 10% on both sides. A decoded frame from the refreshed sample MP4 retains those elements under the same crop.

The original WebM did not report a duration in FFprobe. The separate local H.264 MP4 copy preserved the original recording and produced a complete frame when seeking to five seconds. The browser continues to prefer MP4 and uses its native WebM encoder on systems without MP4 support. The recorder now rejects interrupted captures, retries another supported MIME type if startup fails, and releases its tracks on cancellation and timeout.
