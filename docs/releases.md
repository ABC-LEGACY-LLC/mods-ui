# Releasing Mods UI

The unpacked updater reads the public files in `dist/browser-extension/` on main.
The release workflow publishes a versioned copy of those files when a maintainer pushes
a matching tag. Store submission is a separate manual decision.

## Prepare a release

1. Start from an up-to-date main with reviewed changes and no unrelated edits.
   Check the repository URL and raw download base in `release.json`. Forks should point both
   at their own public repository and review the links in the side panel and Labs metadata.
2. Run `npm ci`, install Playwright Chromium, and run `npm run ship` once.
   This runs the checks, increments the patch version and rebuilds both ZIPs.
   Use `npm run ship -- --minor` or `--major` when appropriate.
3. Add a section headed `## X.Y.Z — YYYY-MM-DD` to [the changelog](../abc-labs/CHANGELOG.md).
   Include any migration instructions and changes to permissions or data flow.
4. Run `npm run check` and `npm run test:browser` on the bumped build. Confirm a repeat
   build leaves the ZIP hashes unchanged. Check the version in the manifest, release
   metadata, Labs card and `versions.json`. Review staged source, lockfile and generated
   changes before committing. Keep both ZIPs and the full generated directory together.
5. Push main and verify the [checks](https://github.com/ABC-LEGACY-LLC/mods-ui/actions).
   Run `npm run shipped` in a clean checkout. Read the reported live version because
   an unreachable URL may return exit status zero. Allow for raw CDN caching.
   A served manifest confirms availability, not adoption or installation.
6. Tag the exact verified commit. Never move a published tag to another commit.

```sh
version=$(node -p "require('./release.json').version")
git tag "v$version"
git push origin "refs/tags/v$version"
```

The [workflow](../.github/workflows/check.yml) verifies the tag, rebuilds from source,
compares all committed extension files, and runs the Chromium test. Only the publish job
has write access. It creates a GitHub Release with the changelog section, both ZIP files,
`versions.json` and `SHA256SUMS`. Verify the downloaded archives with `sha256sum -c SHA256SUMS`.
The SHA-256 values identify the files and do not provide an independent publisher signature.

## Recovery

If a check fails before publication, read the failed step. Retry transient runner failures
on the same commit. For changed artifacts, ship a new higher version. If a release was
partially created, compare the remote assets with the tag before adding missing files.
The updater follows main independently of GitHub Releases. A broken public build requires
a corrected build with a higher version, even if a release has been withdrawn.
