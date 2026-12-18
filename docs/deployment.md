# GitHub Pages deployment

The [public site](https://marcelpetrick.github.io/github-wrapped/) serves the bundled public and illustrative snapshots. Visitors can generate a snapshot for a public GitHub username or import a Wrapped JSON file. A browser worker requests public data directly from the GitHub REST API. The browser renders charts and exports without a backend.

## Check the site locally

Use Bash, Node.js, and Python 3 with `venv` and `pip`. GitHub Actions uses Node.js 26.15.1 and Python 3.14.10. The check script installs its pinned Python tools from PyPI in a temporary environment.

```sh
bash localPipeline.sh
```

The script exits at the first failed check. It checks Python lint and formatting, shell and JavaScript syntax, workflow YAML, UTF-8 and whitespace conventions, and the staged site's asset references and snapshot totals. The browser collector checks use deterministic API fixtures. A successful run prints the path to a fresh `.local/pages.*` directory. Pass that path to `python3 -m http.server 8765 --directory` to preview the staged site locally.

The artifact includes `index.html`, browser files in `web/`, normalized snapshots in `data/`, and the committed MP4 in `media/`. Raw collection files, the command-line collector, and repository documentation stay outside the deployment.

## Deploy from main

1. Set the repository's Pages source to **GitHub Actions**. The `github-pages` environment accepts deployments from `main`.
2. Push a commit to `main`. Open the [Pages workflow](https://github.com/marcelpetrick/github-wrapped/actions/workflows/pages.yml) and confirm **Check and build** passes.
3. Confirm **Deploy to GitHub Pages** succeeds. Open the deployment link and confirm that the chart loads at `/github-wrapped/`.

Pull requests run the same checks, and pushes to other branches also run them. Deployment uses GitHub's built-in job credentials. Repository secrets are unnecessary. [GitHub Pages workflow guidance](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
