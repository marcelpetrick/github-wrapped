# GitHub Pages deployment

The [public site](https://marcelpetrick.github.io/github-wrapped/) serves the bundled public and illustrative snapshots. Visitors can generate a snapshot for a public GitHub username and year or import a Wrapped JSON file. A browser worker requests public data directly from the GitHub REST API. The browser renders charts and exports without a backend.

## Check the site locally

Use Bash, Node.js with npm, and Python 3 with `venv` and `pip`. GitHub Actions uses Node.js 26.15.1 and Python 3.15.3. The check script installs pinned tools from PyPI and npm. Set `CHROMIUM_PATH` to use an existing Chromium. If Chromium is absent, the check installs Playwright's pinned Chromium headless shell.

```sh
WRAPPED_STRICT_COVERAGE=1 bash localPipeline.sh
```

The script exits at the first failed check. It checks Python lint and formatting, Markdown style, shell and JavaScript syntax, workflow YAML, UTF-8 and whitespace conventions, and the staged site's asset references and snapshot totals. The browser collector checks use deterministic API fixtures. A successful run prints the path to a fresh `.local/pages.*` directory. Pass that path to `python3 -m http.server 8765 --directory` to preview the staged site locally.

The regular check also runs mutation tests. StrykerJS changes the browser modules and mutmut changes the Python collector. The combined score must kill at least 80% of generated mutants. Timeouts count toward the total. The check saves detailed reports with the coverage evidence. Set `WRAPPED_MUTATION_JOBS` to adjust how many workers run at once. The default is four.

The artifact includes `index.html` with the embedded default snapshot, browser files in `web/`, normalized snapshots in `data/`, the committed MP4 in `media/`, the project license, and the quality badge data. Raw collection files, the command-line collector, and repository documentation stay outside the Pages deployment.

## Deploy from main

1. Set the repository's Pages source to **GitHub Actions**. The `github-pages` environment accepts deployments from `main`.
2. Push a commit to `main`. Open the [Pages workflow](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml) and confirm **Check and build** passes.
3. Confirm **Deploy to GitHub Pages** succeeds. Open the deployment link and confirm that the chart loads at `/github-wrapped/`.

Pull requests run the same checks, and pushes to other branches also run them. Deployment uses GitHub's built-in job credentials. Repository secrets are unnecessary. [GitHub Pages workflow guidance](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Release a checked version

Set the package version and its lockfile in a commit on `main`. Wait for the Pages checks on that commit. Tag the verified commit with the corresponding `vMAJOR.MINOR.PATCH` and push the tag. The [release workflow](../.github/workflows/release.yml) checks the tagged source again, packages the static site, and publishes the archive, SHA-256 checksums, and a changelog generated from Conventional Commits.
