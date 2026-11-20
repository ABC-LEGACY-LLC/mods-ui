/* ======================================================================
  @opentelemetry/api AS THE BUNDLED SDK SEES IT — all of it but `propagation`.

     The SDK imports OpenTelemetry for optional tracing, and the chat turns
     tracing off (openTelemetry: { traces: false, propagation: false }). The
     real `propagation` carries Baggage along with it, and Baggage's class
     has a method named removeEntry. That is a Map deletion. It is also,
     byte for byte, the File System Access call that only the updater may
     carry (test.js, "the downloader shape"), and a scanner reads bytes, not
     intent: this project has had files quarantined by security software
     for looking like a downloader before.

     So `propagation` here is exactly what the real API does when no
     OpenTelemetry SDK has been registered, which in this panel is always:
     it injects nothing, extracts nothing, and names no fields. Everything
     else is the real package, re-exported as it is. Tree-shaking then
     drops Baggage, because nothing reaches it any more.

     build.js aliases @opentelemetry/api to this file for the SDK block only,
     and fails the build if the copy named below is not the copy the SDK
     would have loaded. A name the SDK starts importing later, and this file
     does not export, fails the build too.
   ====================================================================== */
export { context, trace, SpanKind, SpanStatusCode } from '../../../node_modules/@opentelemetry/api/dist/index.mjs';

export const propagation = {
  inject() {},
  extract: (context) => context,
  fields: () => [],
};
