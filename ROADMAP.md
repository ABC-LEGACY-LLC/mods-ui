# Mods UI roadmap

These priorities are proposals for discussion. Dates and browser coverage depend on testing.

## Available today

- Inspect a rendered page, pin elements and export a report.
- Describe visible parts and repeated elements with the [page model](src/app/page-model.js).
- Preview style changes in chat, keep or discard them and export site packages.
- Reproduce a [local restyle](README.md#try-the-demo) with a Chromium test.

## Next

| Work | How to verify it |
| --- | --- |
| Preview a package before import | Show origin, paths, changed IDs and refused rules. Cancelling leaves storage and the page unchanged. |
| Review targets after a site redesign | Replace list rows, reuse DOM nodes and navigate between routes. Flag missing, ambiguous or stale matches with an actionable explanation. |
| Export page documentation | Generate a local Markdown summary of selected components, computed styles and audit coverage. Review and redact it before sharing. |
| Test unpacked updates across browsers | Record versions and results for a clean install, upgrade, denied folder access and recovery on Chrome and Edge. Confirm saved mods survive. |

## Later exploration

- Compare layout changes before and after a mod, including keyboard use and narrow viewports.
- Investigate a local editor for people who prefer authoring rules without a model.
- Explore opt-in sharing with provenance and a preview of every imported rule.

[Share a concrete workflow](https://github.com/ABC-LEGACY-LLC/mods-ui/issues/new/choose).
Describe the task, an example using fictional data and the result you expected.
