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

The public snapshot shows 4,357 recorded commits, 24 active repositories and 48 recorded active weeks. This run completed 24 of 108 discovered default-branch histories. The counts describe the saved subset. The visible total changes with chart filters while the recorded total for the selected range stays intact.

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

The [current desktop view](screenshots/editorial.webp) shows the stacked Nightfall design. Chromium rendered 23 chart labels for the 23 visible legend entries in the default public view. One-off annual activity remains filtered by the default two-commit minimum. The [updated export preview](screenshots/export-preview.webp) rendered at 2400×1254. For very dense imports, callouts can overlap when there is no free label slot. Fast-changing ribbons can also cross an in-wave label near a smoothed edge.

The original 4,357 attributed commits were replayed from the saved provenance to retain distinct UTC dates. Every prior repository and week count matched. The [insights view](screenshots/insights.webp) shows a 19-day observed streak, a 750-commit peak week, and 63 pauses for codingWithGPT. It lists QtScrobbler as the public counter leader among snapshot repositories, with 25 stars and 3 forks at collection.

| Commit | Review evidence |
|---|---|
| `02b14b4` | Static review traced the cropped geometry and exact totals. The keyboard end index now stays integral during fractional playback. No timings were benchmarked. |
| `e46d680`, `5db8c21` | Chromium rendered the dark Nightfall chart, the three concept views, and the PNG preview. |
| `e44a5a0` | The default public view showed label and legend parity. Dense-label limitations remain documented above. |
| `aa0e6ba` | Original counts and coverage matched the preserved provenance. Black and Ruff passed. |
| `961ae18` | Chromium rendered all six insight cards. Older snapshots can omit daily activity and public counters. |
