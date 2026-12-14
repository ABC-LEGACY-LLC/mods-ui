# Mods UI — Debug Overlay

Inspect a web page, try a different layout and keep the changes in your own browser.
Mods UI is a Manifest V3 extension for desktop Chrome and Edge. You can adjust a
dashboard you use every day without a checkout of the site or access to its server.

[Install](#install) · [Try the demo](#try-the-demo) · [How mods work](#how-mods-work) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [MIT](LICENSE)

| Original reading queue | With the Evening reader mod |
| --- | --- |
| ![Compact light list with small grey metadata](docs/images/before.png) | ![The same articles with larger text, a dark surface and wider spacing](docs/images/after.png) |

These captures come from [one local page](development/demo.html) running in Chromium.
[Six style rules](development/demo-mod.json) change the queue, including articles added after import.
Remove the mod to get the original layout back.

## Install

1. Download [debug-overlay-extension.zip](https://raw.githubusercontent.com/ABC-LEGACY-LLC/mods-ui/main/dist/browser-extension/debug-overlay-extension.zip).
   Check the version and SHA-256 against [versions.json](dist/browser-extension/versions.json).
   [GitHub Releases](https://github.com/ABC-LEGACY-LLC/mods-ui/releases) also has versioned downloads.
2. Extract into a permanent folder. Choose the folder containing `manifest.json`.
   Keep that path for updates so the unpacked extension retains its identity and settings.
3. At `chrome://extensions` or `edge://extensions`, enable **Developer mode**, select
   **Load unpacked** and pick that folder. Refresh any website tabs you already had open.
4. Open the extension from the toolbar for the side panel, or press **Alt+Shift+D**
   on an ordinary web page to toggle the on-page inspector.

**Before installing** review [permissions and data handling](SECURITY.md).
The content script runs on permitted top-level pages. Browser settings pages and
embedded frames are outside its scope. The inspector, mod files and demo work without an AI account.

## Try the demo

Install [Node.js](https://nodejs.org/) 22.22.2+ or 24.15+ and the extension, then run these commands.

```sh
git clone https://github.com/ABC-LEGACY-LLC/mods-ui.git
cd mods-ui
npm run demo
```

1. Open [the local reading queue](http://127.0.0.1:4173/) and click **Download the sample mod**.
2. Open the extension side panel, switch on the inspector and choose **Lists → Mods → Import a mods package**.
   Select the downloaded `mods.json`. Imports take effect immediately.
3. Switch the inspector off and click **+ Add article**. The new row picks up the mod.
   Refresh to check persistence. Follow the link to the same list at `/other` to see the original style.
4. Back on the home page, switch the inspector on. In **Mods**, export the site's mods,
   remove **Evening reader** with **✕**, then import the exported ZIP to restore it.

The demo binds only to loopback and uses sample articles. Stop it with **Ctrl+C**.
See [how the browser test reproduces this example](docs/verification.md).

## Inspect a page

| Task | Control |
| --- | --- |
| Read size, padding, colour and type | Hover over an element with the inspector on |
| Keep a reference | Click with Pin armed |
| Measure a gap | Shift-click two elements |
| Check a page | Choose **Audit the whole page** and review the findings |
| Hand off an issue | Choose **Copy report** and review it before sharing |
| Interact with the underlying site | Hold Alt while clicking, or turn the inspector off |

The audit checks rendered content. Hidden elements, embedded frames and shadow roots can
limit coverage. Review findings in context before drawing conclusions about accessibility.

## How mods work

A mod is a JSON document with an ID, a path and style rules.
The extension checks each property against a [limited CSS vocabulary](src/mods/grammar.js).
A target must match one element unless its rule explicitly asks for all matches.

```json
{
  "format": 1,
  "id": "larger-article-notes",
  "label": "Larger article notes",
  "where": { "path": "/" },
  "rules": [
    { "target": "#queue .item p", "match": "all", "set": { "font-size": "16px" } }
  ]
}
```

This is one mod. File import expects a [package](src/mods/pack.js) containing an origin and
a list of mods. The demo generates one for the local server's exact address.

- **From a file** · Review the rules before importing. A matching ID replaces the saved
  mod. Export a backup first. A package for a different origin is refused.
- **From chat** · Pin an element and use **Change this page** in the side panel.
  Try “Increase the text size for all article summaries on this page and keep the titles unchanged.”
  Review the preview, then choose **Keep** or **Discard**. Chat requires your own
  OpenAI or Anthropic API key and can send page details to that provider.
- **From an agent** · The optional [MCP server](mcp/README.md) exposes the page model,
  audit results and mod commands. A connected client can also save and remove mods.
  Connect only a trusted client and disconnect when done.

Saved mods apply on later visits, even with inspection switched off. Their scope is the exact
origin plus a pathname or `*` for all paths. A site's markup or CSS can change.
Check the Mods list if a rule stops working. A ZIP contains the site's valid saved mod
documents and a README. The website's application source and backend stay with the site.

## Development

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:browser
```

- [Install, update and troubleshooting guide](docs/installation.md)
- [Architecture and data flow](ARCHITECTURE.md) · [Contributor guide](CONTRIBUTING.md)
- [Release process](docs/releases.md) · [Changelog](abc-labs/CHANGELOG.md)
- [Report a bug or share a use case](https://github.com/ABC-LEGACY-LLC/mods-ui/issues/new/choose) · [Report a security issue privately](SECURITY.md)

Maintained by [@AlonurKomilov](https://github.com/AlonurKomilov) at
[ABC LEGACY LLC](https://github.com/ABC-LEGACY-LLC). See the
[public commit history](https://github.com/ABC-LEGACY-LLC/mods-ui/commits/main/) and [MIT license](LICENSE).
