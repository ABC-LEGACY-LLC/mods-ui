# Reproducing the reading queue demo

The [before](images/before.png) and [after](images/after.png) images are captures of
the same `#queue` element in [demo.html](../development/demo.html). The local server
delivers identical markup on `/` and `/other`. It serves a JSON package built from
[demo-mod.json](../development/demo-mod.json) with the server's actual origin.
It never injects the extension or applies the mod itself.

## Automated check

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:browser
```

To regenerate the two captures locally, use `npm run test:browser -- --screenshots`.
Font rendering may vary by operating system. The test checks computed values and
interactions rather than comparing screenshots.

The [Playwright test](../development/browser-test.js) launches Chromium in a temporary
profile with the unpacked extension. It opens the extension's side panel HTML in a
background tab so it can use the actual extension port to the active sample page.

| Check | Expected outcome |
| --- | --- |
| Download and import JSON through the panel | The queue background changes from white to `#152332`. Article metadata changes from 12px to 15px. |
| Add a fourth article with inspection off | The new article's metadata reaches 15px. |
| Reload and visit `/other` | Reload retains the mod on `/`. The other path keeps the original style. |
| Export, remove and re-import the ZIP | The original appearance returns on removal. Importing the exported archive restores the mod. |
| Remove and reload | The queue remains in its original style. |

This scenario passed locally on Linux with Chromium 151.0.7922.34 and extension
3.8.212. It exercises a synthetic page, extension storage and messaging. It leaves the
native toolbar gesture, OS file permissions, real AI requests, store review and
third-party usage unverified.

## Evidence from actual use

[Share a use case](https://github.com/ABC-LEGACY-LLC/mods-ui/issues/new/choose) with
your browser, extension version, task and observed result. Use fictional data in any
reproduction. Maintainers can cite public reports with permission and include the date
and source of any aggregate counts. Release downloads and repository clones measure
different events. Neither establishes the number of active users.
