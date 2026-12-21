# UI concepts — three candidates

All three concepts are available in the local prototype. They share the chart, controls, and dataset. Editorial is the provisional entry view. The Nightfall palette and stacked layout open by default. The [approved chart reference](approved-mockup.png) informs the muted palette.

## A. Editorial story (recommended starting experiment)

```text
 GitHub Wrapped                     Light/Dark
 [ GitHub username             ] [Generate]
 Your year in code · 2026             [SHARE]
 ┌──────────────────────────────────────────┐
 │         Large organic streamgraph        │
 │ Jan  Feb  Mar ...                   Dec  │
 └──────────────────────────────────────────┘
 [Play] ────────●────────── [Speed] [PNG]
 [Palette] [Scale] [Top N] [More settings]
 [Summary stats]            [Export preview]
```

Chart-first, restrained editorial typography, controls below chart, advanced settings in expandable drawer. Best for sharing and mobile. Risk: advanced settings may be less discoverable. Test discoverability and chart space.

## B. Visualization studio

```text
 [Username] [Generate]             [SHARE]
 ┌───────────────────────┬──────────────────┐
 │                       │ Appearance       │
 │     Streamgraph       │ Palette / theme  │
 │                       │ Scale / layout   │
 │                       │ Top N / opacity  │
 │ Jan ............. Dec │ Labels / filter  │
 ├───────────────────────┤ Export preview   │
 │ Play / scrub / speed  │ [PNG] [Share]    │
 └───────────────────────┴──────────────────┘
```

Persistent settings sidebar on desktop, collapsible bottom sheet on mobile. Best for rapid design experimentation and power users. Risk: reduced chart width and dashboard clutter. Test responsive behavior and keyboard navigation.

## C. Glass presentation stage

```text
 [GitHub Wrapped] [Username] [Generate] [Theme]
 ┌──────────────────────────────────────────┐
 │        Full-width presentation stage     │
 │        Streamgraph + subtle labels       │
 │ Jan ............................... Dec │
 │       [Play] [Scrub] [Full year]         │
 └──────────────────────────────────────────┘
 [Customize]       [PNG]       [SHARE]
       Floating glass settings / export sheet
```

Immersive chart with Apple Liquid Glass-inspired controls, optional translucent neon palette. Settings and export preview in a sheet. Best for cinematic reveal. Risk: contrast, motion and control discoverability. Test reduced motion, dark/light and mobile performance.

## Shared evaluation

The three local views use the same irregular fixture and chart controls. Editorial became the default after the first comparison. Studio and Glass remain available in the header. The [prototype findings](prototype-findings.md) record the legibility, label placement, and export observations.

## Local comparison

Open the [Editorial](http://127.0.0.1:8765/?data=mock), [Studio](http://127.0.0.1:8765/?concept=studio&data=mock), or [Glass](http://127.0.0.1:8765/?concept=glass&data=mock) view after starting the local server. These links open the same illustrative dataset with the same initial chart settings.

| Concept | Prototype treatment | Desktop observation | Screenshot |
|---|---|---|---|
| Editorial | Large serif headline, full-width chart, settings below | The wave shapes are easy to scan. Adjustments take an extra click. | [Editorial](screenshots/editorial-mock.webp) |
| Studio | Compact headline and an open settings sidebar | Several controls are visible at once. The chart and wave labels have less horizontal space. | [Studio](screenshots/studio.webp) |
| Glass | Violet stage, floating playback strip, and a settings sheet on desktop | Playback stands out. Opening the sheet covers part of the chart. | [Glass](screenshots/glass.webp) |

The [bundled snapshot](screenshots/editorial.webp) opens with square-root scaling to show smaller activity bursts. Exact counts remain available in the chart tooltips. Every visible repository gets an in-wave name or an anchored callout. The form generates a new public snapshot for a chosen username and year. JSON import is also available.
