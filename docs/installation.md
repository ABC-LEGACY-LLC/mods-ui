# Installing and updating Mods UI

Start with the [installation steps](../README.md#install). The two ZIP files have different purposes.

| File | Intended use | Update channel |
| --- | --- | --- |
| `debug-overlay-extension.zip` | Extract and load unpacked | Manual replacement or the built-in updater |
| `debug-overlay-store.zip` | Maintainer upload package | Browser store when distributed through it |

The repository ships an upload package. Its presence does not indicate a store listing.
The old Tampermonkey userscript is retired at v3.8.174. Disable it before installing the extension.
Its original settings belong to its own storage.

## Verify the download

Compare the result with `sha256` in the matching release's `versions.json`.
For a download from main, use the [current record](../dist/browser-extension/versions.json).
If the hash differs, check for a newer release before installing.

```sh
# Linux
sha256sum debug-overlay-extension.zip
# macOS
shasum -a 256 debug-overlay-extension.zip
```

```powershell
Get-FileHash -Algorithm SHA256 .\debug-overlay-extension.zip
```

## Updating an unpacked install

Export your mods for each site you want to back up. Keep the existing installation path.
Chrome can assign a different extension ID to an unpacked copy in another folder.
The settings and mods attached to the original ID may then appear missing.

- **Manual update** · Extract the verified extension ZIP into the existing extension folder.
  Reload the extension on the extensions page and refresh open tabs.
- **Built-in updater** · Open the extension's options, choose the installed folder and
  grant access only to that folder. Use **Check & apply**, inspect the result, then reload
  the extension and refresh the tabs. The updater checks the manifest and reads the
  file list from this repository's main branch.
- **Initial setup through the installer** · The extracted `install.html` can write the
  runtime files to a dedicated folder you choose. Complete **Load unpacked** in the
  browser using that destination folder.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The panel waits for the page | Refresh an ordinary website tab and check site access. Browser settings, store pages and frames can be restricted. |
| No import button | Open the toolbar side panel, turn inspection on, and select **Lists → Mods**. |
| A package is refused | Compare the scheme, host and port with its `origin`. The demo uses `127.0.0.1`, which differs from `localhost`. |
| A rule is missing or ambiguous | Open the Mods list and inspect the selector on the current page. Use a more specific target for a single element. |
| An update failed or a write was blocked | Check the selected folder and browser policy. If allowed, use the verified ZIP in the same folder. On managed machines, consult the administrator. |
| The old interface remains after updating | Reload the extension, then the tab. Compare the extension version with the downloaded record. |

The side panel can stay open through a reload. Its header can also show the on-page
bar for screenshots. Settings and tool choices follow the installation. Power is per
site, pins are restored by selector, and saved mods are keyed by origin and path.
See [security and data handling](../SECURITY.md) before sharing reports or files.
