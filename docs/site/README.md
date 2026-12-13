# BlankClean website

GitHub Pages publishes the English page at `/` and Russian at `/ru/`. The template uses `[[English|Русский]]` for translations. The build inserts the current release links and profile catalog into static HTML. The browser searches the catalog locally. It never needs a GitHub token or a vacuum account.

Run these commands from the repository root with Python 3.10+ and GitHub CLI.

```sh
mkdir -p build
gh api repos/tbhworld/BlankClean/releases/latest > build/release.json
python3 docs/site/build.py build/release.json build/site
python3 -m http.server 8146 --bind 127.0.0.1 --directory build/site
```

Local preview uses the checkout’s catalog. The [website workflow](../../.github/workflows/pages.yml) reads the local, Dreamehome, MOVAhome and TROUVER catalogs from the stable release tag, verifies the asset names and deploys only the generated directory. Editing the site or publishing a release triggers a build. If the set of supported download formats changes, update the checks in `build.py` and the links in `index.html`.

Inter comes with the [SIL Open Font License](fonts/OFL.txt). The interface icons come from [Lucide](lucide-license.txt) and brand glyphs from [Simple Icons](simple-icons-license.txt). Brand names belong to their respective owners.
