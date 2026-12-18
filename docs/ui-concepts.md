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

Build each as a local browser mockup with identical irregular fixture and controls. Compare chart legibility, time to generate/share, ease of finding advanced controls, label collisions, theme contrast, narrow-screen behavior, export fidelity and animation. Record screenshots and findings. No concept is approved yet; A is a proposed starting point, not a binding choice.


## Local comparison

Open the [Editorial](http://127.0.0.1:8765/?data=mock), [Studio](http://127.0.0.1:8765/?concept=studio&data=mock), or [Glass](http://127.0.0.1:8765/?concept=glass&data=mock) view after starting the local server. These links open the same illustrative dataset with the same initial chart settings.

| Concept | Prototype treatment | Desktop observation | Screenshot |
|---|---|---|---|
| Editorial | Large serif headline, full-width chart, settings below | The wave shapes are easy to scan. Adjustments take an extra click. | [Editorial](screenshots/editorial-mock.webp) |
| Studio | Compact headline and an open settings sidebar | Several controls are visible at once. The chart and wave labels have less horizontal space. | [Studio](screenshots/studio.webp) |
| Glass | Violet stage, floating playback strip, and a settings sheet on desktop | Playback stands out. Opening the sheet covers part of the chart. | [Glass](screenshots/glass.webp) |

The [real snapshot](screenshots/editorial.webp) has much more uneven activity than the fixture. The prototype opens that snapshot with square-root scaling so smaller recorded weeks remain visible. Exact counts remain available in the chart tooltips. Every visible repository gets an in-wave name or an anchored callout. The local prototype uses the saved account and offers JSON import. Username generation in the browser is Phase B.
