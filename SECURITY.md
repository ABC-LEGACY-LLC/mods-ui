# Security and privacy

## Reporting a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/ABC-LEGACY-LLC/mods-ui/security/advisories/new)
for this repository. If the form is unavailable, contact the
[maintainer](https://github.com/AlonurKomilov) through the
[organization's published contact](https://github.com/ABC-LEGACY-LLC)
to request a private channel. Keep sensitive details out of public issues and pull requests.

Include the extension version, browser and OS, installation method, impact and the
smallest reproduction you can provide with fictional data. Remove keys, tokens,
personal details, private URLs and screenshots of real accounts. If a key has been
shared, revoke it with the provider. Removing it from the extension only removes the local copy.

Report against the latest extension build where possible. The retired Tampermonkey
userscript is frozen. There is no separate patch branch for older builds.

## Access and data flow

| Feature | What to expect |
| --- | --- |
| Page inspection | A content script matches `<all_urls>` on permitted top-level pages. It reads rendered elements and can add overlays and mod styles. Limit site access in the browser as appropriate. |
| Storage | Extension settings, pins and mods use `chrome.storage.local`. The Store layer can read older page-local settings or fall back to page storage. Never store secrets in mod documents. |
| Pixel sample | The worker can capture the visible tab for the paint tool using the temporary `activeTab` grant. Check the visible page before using it. |
| Mod files | Import saves accepted documents immediately and can replace a matching ID. A mod can hide or restyle controls. Review files first. ZIP export includes the origin, paths, labels, selectors and rules for the site. |
| Chat | The extension side panel keeps your provider key in its own local storage until you use **Forget key**. Requests go to `api.openai.com` or `api.anthropic.com`. Messages, page title, origin, path, labels, text snippets, styles, pins and mod data can be included. The page model skips field values, but visible content can still be sensitive. |
| MCP | A token connects a client to the extension over WebSocket. The client can read reports, drive inspector actions and persist or remove mods. The panel follows the active tab. Disconnect before switching to sensitive sites. Keep the server on loopback or use a private tunnel. |
| Unpacked updates | The worker checks this repository's manifest at `raw.githubusercontent.com`. Applying updates requires access to the install folder. Only grant the dedicated folder. The store package omits the self-updater. |

## Reviewing a mod

A JSON document goes through [validation](src/mods/doc.js) and an
[allowlist of properties and values](src/mods/grammar.js). A selector is used
for lookup and the engine generates its own stylesheet selectors.
These checks limit the permitted operations. They cannot establish that a visual
change is appropriate for the page. Remove unexpected mods in **Lists → Mods**.
If you cannot trust a page's appearance, disable the extension and refresh the page.
