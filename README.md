# GitHub Wrapped

[![Pages pipeline](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml/badge.svg?branch=main&event=push)](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml)
[![GitHub Pages](https://img.shields.io/website?url=https%3A%2F%2Fmarcelpetrick.github.io%2Fgithub-wrapped%2F&label=GitHub%20Pages)](https://marcelpetrick.github.io/github-wrapped/)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/marcelpetrick/github-wrapped?label=release)](https://github.com/marcelpetrick/github-wrapped/releases/latest)
[![Line coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcelpetrick.github.io%2Fgithub-wrapped%2Fcoverage%2Flines.json)](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml)
[![Branch coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcelpetrick.github.io%2Fgithub-wrapped%2Fcoverage%2Fbranches.json)](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml)
[![Mutation score](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcelpetrick.github.io%2Fgithub-wrapped%2Fcoverage%2Fmutation-score.json)](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml)

GitHub Wrapped turns a year of public GitHub commits into a shareable, week-by-week streamgraph. It shows when projects took off, went quiet, and came back. It opens with [@marcelpetrick’s](https://github.com/marcelpetrick) bundled 2026 snapshot.

![The Nightfall chart showing marcelpetrick’s partial public 2026 activity](docs/screenshots/editorial.webp)

Open the [live site](https://marcelpetrick.github.io/github-wrapped/). The form starts with `marcelpetrick` and `2026`. That bundled snapshot opens with zero GitHub API calls. Change the username, the year, or both, then select **Generate Wrapped**. Years from 2008 through the current UTC year are accepted. The form counts API calls and the remaining scan budget. The page labels partial coverage and keeps the bundled snapshot in the dataset menu.

## Run the local prototype

Use Python 3.11 or newer and a modern browser. From the repository root, start the local server. The app needs no build or package install.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [the local prototype](http://127.0.0.1:8765/). The page loads scripts and data over HTTP. It opens the bundled 2026 snapshot for `marcelpetrick` and labels the coverage as partial. It shows 9,307 GitHub profile contributions and 7,237 collected public commits as separate totals. Chart filters only change what is drawn. Keep the terminal open while using the app. Press Ctrl+C to stop the server.

## Explore and export

Hover over a control or statistic for a short explanation. The project and author links are in the top-right corner. Hover there or open **About** to see how the app is built, what the tests cover, and which license it uses.

1. Switch between **Editorial**, **Studio**, and **Glass** in the header. Choose **Illustrative data** from the dataset menu to compare the designs on the same fixture.
2. Hover or tap a week to see its recorded counts. With the chart focused, use the left and right arrow keys. Select a repository in the legend to highlight it.
3. Open **Chart settings** to adjust the scale, palette, filters, or week range. **Nightfall** with **Stacked** is the default, inspired by the approved mockup. With **In-wave labels** enabled, every visible repository gets a name. Thin ribbons use connected callouts.
4. Select **Play year** or drag the timeline to reveal individual weeks. Select **Full view** to show the whole selected range.
5. Select **Insights ↓** for recorded commit leaders, the longest observed streak, pauses between active days, public stars and forks, and the busiest week. Insights cover the saved year. [Insights screenshot](docs/screenshots/insights.webp)
6. Choose **PNG export** or **Share Wrapped**. Pick **Social card** or **Chart only**, then **Download PNG**. **Share image** uses your device's share menu where available and downloads the PNG otherwise.
7. To keep the dataset for later, choose **Save JSON**. Reopen it with **Import JSON**.

The browser keeps up to five generated snapshots by username and year for 24 hours. Reopen a saved pair to make zero API calls. Use **Fetch fresh data** to collect again, or **Clear saved result** to remove the selected pair. The chart and exports use the dataset currently displayed.

## Export a video

Set the chart's appearance, week range, and playback speed, then choose **Render video**. Keep the tab active while it records. The browser downloads an MP4 if it supports MP4 encoding, or a WebM if it supports WebM encoding. The video always plays the selected week range from the beginning and includes the GitHub project URL.

[Download the ready-to-post MP4](media/github-wrapped-marcelpetrick-2026.mp4) for the bundled 2026 snapshot. It uses Light mode, Nightfall, Stacked, square-root scaling, and 1.5× playback. The 9.6-second, 1920×1080 clip focuses on projects with at least 100 collected commits. Both totals cover the full snapshot.

## Collect a fresh snapshot

Use the local collector if you want to collect from the command line instead of the browser. Run it in another terminal at the repository root.

```sh
python3 collector/collect.py marcelpetrick --year 2026 --output .local/wrapped-2026.json
```

In the app, choose **Import JSON** and open `.local/wrapped-2026.json`. This keeps the bundled snapshot available in the dataset menu. Replace `marcelpetrick` with another public GitHub username to collect that account. The collector uses anonymous GitHub requests, so results may be partial. Raw responses stay in `.local/github/`.

## Check and deploy

Run `bash localPipeline.sh` from the repository root to check and stage the same static files that GitHub Actions publishes. Pushes to `main` deploy to GitHub Pages after the checks pass. Pull requests run the checks without publishing. See the [deployment guide](docs/deployment.md) for prerequisites and the published file list.

See the [plan](plan.md), [project vision](docs/vision.md), [design comparison](docs/ui-concepts.md), and [requirements](docs/requirements.md).

Licensed under [GPL-3.0-or-later](LICENSE).
