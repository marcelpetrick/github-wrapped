# Local prototype requirements

| ID | Source | Priority | Observable acceptance | Implementation and evidence |
|---|---|---|---|---|
| GW-01 | User request and vision §§1–2 | Required | The repository describes the product, its local entry point and the design alternatives. | [README](../README.md), [vision](../vision.md), [UI concepts](ui-concepts.md) |
| GW-02 | User request and vision §§3–4, 8 | Required | An anonymous collector produces a saved 2026 snapshot for `marcelpetrick`, with 53 clipped weeks, observed counts, explicit future weeks, and coverage details. When a published GitHub profile total is available, show it separately. Changing chart filters leaves both full-snapshot totals intact. | [Collector](../collector/collect.py), [snapshot](../data/real.json), [collection evidence](research.md) |
| GW-03 | User request and vision §§5–6 | Required | The three layouts display the same dataset. Weekly limits, scales, highlighting, and playback leave the saved counts intact and issue no GitHub requests. | [App](../web/app.js), [chart](../web/chart.js), [design comparison](ui-concepts.md) |
| GW-04 | Vision §7 | Prototype | Preview a branded social card or chart-only image. Save a PNG or use file sharing where the browser supports it. | [Export renderer](../web/export.js), [findings](prototype-findings.md) |
| GW-06 | User request for repository and activity details | Required | The bundled snapshot supports a ranked commit list, longest recorded UTC streak, most gaps followed by activity, public star and fork leaders, and the busiest week. Missing historical fields are reported as unavailable. | [Collector](../collector/normalize.py), [insights](../web/insights.js), [rendered evidence](screenshots/insights.webp) |
| GW-05 | User request and vision §§2, 9 | Required | Prototype changes use coherent commits. Design artifacts and known limits are recorded. | [Decision log](decisions.md), [review notes](prototype-findings.md) |
| GW-07 | User request for LinkedIn-ready video and vision §7 | Required | Render the selected weeks using current chart settings. Download the file and retain GitHub project attribution. Include a short MP4 for the screenshot's settings in the repository. | [Browser recorder](../web/video.js), [MP4](../media/github-wrapped-marcelpetrick-2026.mp4), [rendering evidence](prototype-findings.md#video-export) |

Automated acceptance and browser interaction checks are deferred for the design phase. The evidence records the collected dataset, the rendered designs, and static review findings.
