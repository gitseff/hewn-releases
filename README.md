# Hewn beta installers

Installers and release notes for the Hewn beta. Download from [Releases](https://github.com/gitseff/hewn-releases/releases).

## The website (tryhewn.app)

The site's source is in `site/`: plain HTML, CSS and a little JavaScript, no framework and no dependencies.
`.github/workflows/pages.yml` builds it, checks it and publishes it with GitHub Pages on every push to `main`.

```sh
node tools/build.mjs            # site/ -> dist/ (partials from site/_partials, cache-busting hashes)
node tools/check.mjs            # the required pages, every local link, nothing loaded from another site
node --test tools/*.test.mjs    # the build, the checker and the download buttons
```

- `/privacy.html`, `/support.html` and `/` are linked from the app and App Store Connect: keep those addresses.
- The site loads nothing from other sites (Inter is served from `site/assets/fonts`), and has no analytics or
  cookies; the privacy policy promises it, and `tools/check.mjs` fails the build otherwise. The only request to
  another site is the download buttons asking GitHub's API for the newest release (`site/assets/js/download.js`).
- The pictures and video are real captures of the Hewn app with a demo project of public-domain footage (U.S.
  National Park Service). `tools/make-media.mjs` turns the raw captures into the web files in
  `site/assets/media`; how the captures were made is in `tools/MEDIA.md`.

The `index.html`, `privacy.html`, `support.html`, `style.css` and `icon.svg` at the top of the repository are
the previous site, kept only until Pages publishes from the workflow; edit `site/` instead.
