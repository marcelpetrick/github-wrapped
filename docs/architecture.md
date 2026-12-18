# Local prototype architecture

## C4 level 1 · System context

Scope is the local prototype. The chart can be viewed from saved data while offline from GitHub.

```mermaid
flowchart LR
    person["Person · developer reviewing a year"]
    wrapped["Software system · GitHub Wrapped"]
    github["External system · GitHub REST API"]
    person -->|"Collects public activity, compares designs and exports PNGs"| wrapped
    wrapped -->|"Lists public repositories and reads public commit metadata anonymously"| github
```

## C4 level 2 · Containers

Scope is the GitHub Wrapped system on the developer's machine. The static server serves local assets and JSON. Browser controls work with the loaded snapshot.

```mermaid
flowchart LR
    github["External system · GitHub REST API"]
    person["Person · developer"]
    subgraph wrapped["GitHub Wrapped · system boundary"]
        collector["Container · Python command-line collector and normalizer"]
        raw[("Data store · local raw responses and provenance")]
        snapshot[("Data store · versioned normalized JSON")]
        server["Container · Python static file server"]
        browser["Container · browser renderer and PNG exporter"]
    end
    person -->|"Runs refresh command"| collector
    person -->|"Views, adjusts, imports and exports"| browser
    collector -->|"Reads public REST endpoints"| github
    collector -->|"Writes raw responses and detailed provenance"| raw
    collector -->|"Writes sanitized counts and coverage"| snapshot
    server -->|"Reads local public or illustrative dataset"| snapshot
    browser -->|"Loads HTML, modules and selected JSON over localhost"| server
```
