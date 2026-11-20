/* ======================================================================
  THE ANTHROPIC SDK, as the side panel's bundle reaches it.

     build.js bundles @anthropic-ai/sdk ONCE, minified, into a block at the
     top of side-panel.js, with every bundled package's licence text above
     it. That block leaves the SDK's exports on one global, and this file is
     its only reader. So the chat imports the SDK by name, like any module,
     and nothing else in the side panel knows how it was packaged.

     Why it is packaged apart: none of the SDK tree-shakes (its client wires
     every resource it has, whatever a caller uses), so bundled with the rest
     it was 1.1 MB beside a 30 KB panel. Minified on its own it is a third of
     that, and the panel's own code stays readable in DevTools.

     A build without the block is not fatal to the panel. Everything else in
     it works without an AI; the chat says the library is missing instead.
   ====================================================================== */
const sdk = globalThis.__debugOverlaySdk || {};

export default sdk.Anthropic;
export const { APIError, APIUserAbortError, APIConnectionError, AuthenticationError,
               PermissionDeniedError, NotFoundError, RateLimitError, OverloadedError } = sdk;
