# Contributing to Mods UI

Try the [local demo](README.md#try-the-demo) first. It uses fictional articles, so you
can report a problem without sharing a private website or API key. For vulnerabilities,
use [private reporting](SECURITY.md).

## Start a change

1. Check [open issues](https://github.com/ABC-LEGACY-LLC/mods-ui/issues) and the [roadmap](ROADMAP.md).
   A reproduction, a documentation improvement or an accessibility observation is welcome.
2. Fork the repository, clone your fork and create a topic branch from current main.
3. Use Node.js 22.22.2 or newer in the 22.x line, or Node.js 24.15+ in the 24.x line.
   Run the following from the repository root.

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:browser
```

On Linux the browser may also need system libraries. The CI runner uses
`npx playwright install --with-deps chromium`.

## Where to work

| Area | Source |
| --- | --- |
| Inspector tool | `src/tools/<family>/<tool>/index.js` or `src/tools/<tool>/index.js` |
| Page description, panel commands and mod actions | `src/app/` |
| Mod rules, binding, storage, ZIP format | `src/mods/` |
| Side panel, AI providers, installer and updates | `browser-extension-source/` |
| Agent tools and protocol | `mcp/` |
| Local sample and browser checks | `development/` |

Run `npm run dev` for the inspector harness at `http://localhost:8080`.
It embeds the content script directly. Use a separate browser profile without the extension
for that harness. Use `npm run demo` with the extension installed to exercise storage and messaging.

### Adding an inspector tool

Create an `index.js` that calls `defineTool` and keep its hooks alongside it.
Follow [Measure](src/tools/geometry/measure/index.js) for a working example.
The build discovers tool folders and generates `src/manifest.js`. Run `npm run map` to
see the registered tools. Put shared measurements in `src/subjects/` when two tools need them.
Keep the panel independent of tool IDs. See [architecture](ARCHITECTURE.md).

### Changing mods or an AI command

Include a test that would fail on the old behavior. Check missing and ambiguous targets,
exact pathname scope, repeated elements, reload and removal where relevant. Discuss a
new CSS property, permission, remote destination or storage migration before relying on it.
Use fixtures for provider responses and never commit a credential or real customer page.

## Pull request

- Explain the user-visible effect, link a related issue if one exists, and list the tests run.
- Include sanitized before and after captures for visual changes. State which browser and
  build you used. If a check could not run, describe the gap.
- Edit source files. The check command regenerates `dist/browser-extension/` locally.
  Stage your source and tests explicitly. Leave the version bump and generated artifacts
  to the [release process](docs/releases.md). Never delete the retired userscript files.
- Keep one concern per pull request. Confirm that Git uses a verified address or your
  own GitHub noreply address with `git var GIT_AUTHOR_IDENT` before committing.

[@AlonurKomilov](https://github.com/AlonurKomilov) is the maintainer contact for
triage, reviewing changes and coordinating releases. Public work is visible in the
[commit history](https://github.com/ABC-LEGACY-LLC/mods-ui/commits/main/).
