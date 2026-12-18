# GitHub Wrapped

[![Pipeline: planned](https://img.shields.io/badge/pipeline-planned-lightgrey)](vision.md)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)
[![Latest release: none](https://img.shields.io/badge/latest_release-none-lightgrey)](https://github.com/marcelpetrick/github-wrapped/releases)

GitHub Wrapped turns a year of public GitHub commits into a shareable, week-by-week streamgraph. It shows when projects took off, went quiet, and came back. The first prototype uses [@marcelpetrick’s](https://github.com/marcelpetrick) 2026 activity.

## Run the local prototype

Use Python 3.11 or newer. From the repository root, start the server.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [the local prototype](http://127.0.0.1:8765/). The saved public snapshot loads first. Switch between Editorial, Studio, and Glass in the header, or select **Illustrative data** to compare them on a fixture. The app needs no build or package install.

To refresh the snapshot, run `python3 collector/collect.py marcelpetrick --year 2026` and reload the page. A refresh uses anonymous GitHub requests and may return partial results. Raw responses stay in `.local/github/`. The bundled data was collected on 18 December 2026.

See the [project vision](vision.md), [design comparison](docs/ui-concepts.md), and [prototype scope](docs/requirements.md). Testing is deferred for this design iteration.

![Editorial prototype showing the partial public 2026 snapshot for marcelpetrick](docs/screenshots/editorial.webp)

Licensed under [GPL-3.0-or-later](LICENSE).
