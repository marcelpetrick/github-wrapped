# GitHub Wrapped

[![Pipeline: planned](https://img.shields.io/badge/pipeline-planned-lightgrey)](vision.md)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)
[![Latest release: none](https://img.shields.io/badge/latest_release-none-lightgrey)](https://github.com/marcelpetrick/github-wrapped/releases)

GitHub Wrapped turns a year of public GitHub commits into a shareable, week-by-week streamgraph. It shows when projects took off, went quiet, and came back. The first prototype uses [@marcelpetrick’s](https://github.com/marcelpetrick) 2026 activity.

![The Nightfall chart showing marcelpetrick’s partial public 2026 activity](docs/screenshots/editorial.webp)

## Run the local prototype

Use Python 3.11 or newer and a modern browser. From the repository root, start the local server. The app needs no build or package install.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [the local prototype](http://127.0.0.1:8765/). The page loads scripts and data over HTTP. It opens the bundled 2026 snapshot for `marcelpetrick` and labels the coverage as partial. Keep the terminal open while using the app. Press Ctrl+C to stop the server.

## Explore and export

1. Switch between **Editorial**, **Studio**, and **Glass** in the header. Choose **Illustrative data** from the dataset menu to compare the designs on the same fixture.
2. Hover or tap a week to see its recorded counts. With the chart focused, use the left and right arrow keys. Select a repository in the legend to highlight it.
3. Open **Chart settings** to adjust the scale, palette, filters, or week range. **Nightfall** with **Stacked** is the default, inspired by the approved mockup. With **In-wave labels** enabled, every visible repository gets a name. Thin ribbons use connected callouts.
4. Select **Play year** or drag the timeline to reveal individual weeks. Select **Full view** to show the whole selected range.
5. Select **Insights ↓** for recorded commit leaders, the longest observed streak, pauses between active days, public stars and forks, and the busiest week. Insights cover the saved year. [Insights screenshot](docs/screenshots/insights.webp)
6. Choose **PNG export** or **Share Wrapped**. Pick **Social card** or **Chart only**, then **Download PNG**. **Share image** uses your device's share menu where available and downloads the PNG otherwise.
7. To keep the dataset for later, choose **Save JSON**. Reopen it with **Import JSON**.

## Collect a fresh snapshot

Run the collector in another terminal at the repository root.

```sh
python3 collector/collect.py marcelpetrick --year 2026 --output .local/wrapped-2026.json
```

In the app, choose **Import JSON** and open `.local/wrapped-2026.json`. This keeps the bundled snapshot available in the dataset menu. Replace `marcelpetrick` with another public GitHub username to collect that account. The collector uses anonymous GitHub requests, so results may be partial. Raw responses stay in `.local/github/`.

See the [project vision](vision.md), [design comparison](docs/ui-concepts.md), and [prototype scope](docs/requirements.md). Testing is deferred for this design iteration.

Licensed under [GPL-3.0-or-later](LICENSE).
