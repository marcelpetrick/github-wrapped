# UI concepts — three candidates

Status: proposed, not implemented or user-selected. All use the same normalized dataset, renderer and controls. The [approved chart reference](approved-mockup.png) governs the muted default visual direction.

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
