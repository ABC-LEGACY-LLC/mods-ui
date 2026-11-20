  /* ======================================================================
     CONFIG
     ====================================================================== */
  /**
   * Anything a tool exposes through its options() hook takes its DEFAULT from
   * here and its current value from the panel. So this file still answers "what
   * does a fresh install do", and the ⚙ view answers "what is this one doing
   * now" — without a second copy of the number living anywhere.
   */
  export const CONFIG = {
    // Substituted by build.js at bundle time. A bundle cannot read the
    // manifest that ships it, and an overlay that cannot say which version it
    // is makes a stale install look exactly like a current one — which is the
    // failure this project has already had once, from the other end.
    VERSION: '__VERSION__',
    // Substituted like VERSION, from release.json: the MANIFEST the extension
    // publishes, which is the one file that moves with every release. It was
    // the userscript's meta header until that gate was withdrawn — and that
    // file is frozen now, so asking it would have meant "newest = 3.8.174"
    // for ever, with nothing reporting the mistake.
    VERSION_URL: '__VERSION_URL__',
    // Where a PERSON reads what to do, as opposed to where the worker fetches
    // bytes from. Not the same question, so not the same URL.
    REPO_URL: '__REPO_URL__',
    // daily automatic floor; the manual "check now" row ignores it
    UPDATE: { EVERY: 86400000, BOOT_DELAY: 4000 },
    Z: 2147483647,
    // The step the "grid" tool checks against. 2, not 4, because that is what
    // the scale in front of us actually is: Tailwind's default spacing has
    // half-steps (0.5 = 2px, 1.5 = 6px, 2.5 = 10px) and a real page used them
    // 2,681 times. A rule has to check the scale a project HAS; making the
    // project match the rule is the wrong way round. Set it to 4 or 8 for a
    // project that keeps to whole steps.
    GRID: 2,
    // Above this, a margin or padding is layout arithmetic rather than a
    // spacing token. getComputedStyle resolves `margin: auto` to the pixels it
    // worked out — 1127px on a real page — and nothing distinguishes that from
    // a value somebody typed. Nobody types 1127px; nobody types past this.
    GRID_MAX: 96,
    PEEK: 10,                 // px of panel visible when tucked
    TUCK_DELAY: 2200,         // ms idle before the panel tucks away
    EDGE_MARGIN: 8,
    BADGE_MARGIN: 6,
    POS_KEY: '__debug_overlay_pos',
    // PER-ORIGIN, unlike everything else in the store: "debugging THIS site"
    // is a session fact about one origin, where a grid step is a fact about
    // the project. Global power would pop the overlay onto every site the
    // browser visits. Pins add the PATH: a pin on /live-map is not a pin on
    // /settings.
    /* The overlay's own root element. It lives in the page's own body, so
       anything sweeping the DOM has to be able to tell our chrome from the
       page — the lasso pinned its own buttons otherwise. */
    ROOT_ID: '__debug-overlay-root',
    POWER_KEY: '__debug_overlay_on',
    /* Whether the WEB PANEL's bar shows while the SIDE PANEL is driving.
       Off by default — two controls claiming one state is what docking
       solved — but it is a choice, because a screenshot for an AI wants
       the bar IN the picture, and the side panel is not in the picture. */
    WEBPANEL_KEY: '__debug_overlay_webpanel',
    PINS_KEY: '__debug_overlay_pins',
    /* How many steps an element's address takes before anyone asks whether
       it is enough. Three is the shape a reader knows (`#app > ul > li`);
       past it, U.selectorOf climbs only while the address still names more
       than the one element it was written for. */
    SELECTOR_DEPTH: 3,
    /* MODS: the layer that WRITES the page (src/mods/). A mod is stored per
       ORIGIN, in this browser only, and painted whether or not the overlay
       is switched on: a page someone chose to change must look changed on
       every visit, and the bar's chip is what admits it. The limits are the
       grammar's bounds. A value past one is refused and the refusal names
       the bound; it is never quietly pulled back. */
    MODS: {
      KEY: '__debug_overlay_mods',
      STYLE_ID: '__debug-overlay-mods',
      ATTR: 'data-debug-overlay-mod',
      MAX_RULES: 50,        // rules in one mod
      // the most elements one `match: "all"` rule may paint. Past it the rule
      // is shown as too broad and painted nowhere: an address matching
      // thousands of nodes is almost always one written too loosely
      MAX_MATCH: 2000,
      MAX_PROPS: 24,        // declarations in one rule
      MAX_TARGET: 300,      // characters in one target address
      MAX_VALUE: 200,       // characters in one value
      MAX_FAMILIES: 8,      // faces in one font stack
      LABEL: 40, DESCRIPTION: 160,
      PX: 4000, EM: 250, PCT: 1000,   // the largest length a mod may write, per unit family
      REBIND_MS: 250,       // a re-rendered page is re-bound at most this often
      // a mods package: the most a file may hold, read or unpacked (a ZIP
      // can claim a small size and inflate to a large one), and its mods
      MAX_PACKAGE: 1048576, MAX_PACKAGE_MODS: 100,
    },
    /* What `page` (the AI door's read of a page, app/page-model.js) may
       spend: elements scanned, entries returned, how often a component must
       repeat before it is reported as one ("button.btn ×24"), and how many
       of the person's pins it describes (a lasso can pin hundreds; the
       first ones are what "this" means). */
    PAGE_MODEL: { SCAN: 5000, MAX: 120, REPEAT: 3, PINNED: 20 },
    TOOLS_KEY: '__debug_overlay_tools',
    SETTINGS_KEY: '__debug_overlay_settings',
    // Which tool ids this install has already met. Without it a saved armed
    // set answers for tools that no longer exist and stays silent about ones
    // shipped since — so a new capability arrives switched off and invisible.
    SEEN_KEY: '__debug_overlay_seen',
    /* Whether the one-line "what do I do now" hint has been earned away. It
       clears on the first pin — the moment the user has demonstrably learned
       the gesture it teaches. */
    TAUGHT_KEY: '__debug_overlay_taught',
    FLASH_MS: 1200,           // how long a button shows a transient message
    LIST_GAP: 10,             // px between the bar and the popover it opens
    LIST_PAD: 6,              // px the popover keeps from the viewport edge
    // No DEFAULT_TOOLS list here any more. It named tool ids in a core file,
    // so shipping a tool that should start armed meant editing this — the one
    // place "a new tool is one new file" was not literally true. A tool says
    // `startsOn: true` about itself instead, and nothing central has to know
    // the name of anything.
    // A pin's "kind" names the SELECTION the user made, never a consumer —
    // 'pair' used to be 'measure', which claimed one tool owned selection's
    // pins and leaked that id into a CSS class and the report text. Defined
    // once here so the input layer, controller and renderer share one word.
    //
    // pair and link replaced the 'Pin grouping' MODE. A technique is a
    // GESTURE, not a mode: Shift+click pairs, Ctrl/⌘+Shift+click chains to
    // the previous pin, and the two mix in one session — a mode switch made
    // the same finger do different things on different days, and two clicks
    // looked identical until the third betrayed which mode was on.
    PIN_KIND: { PLAIN: 'note', SHIFT: 'pair', CHAIN: 'link' },
    // The perf monitor's thresholds. FREEZE_MS is what counts as "stuck" —
    // 250ms is where humans stop reading an interaction as instant; a user
    // tunes it per project through the tool's own options().
    // CHURN is mutations/second on a WATCHED subtree before it counts as a
    // re-render storm (a React loop reads in the hundreds); RATE_WINDOW is
    // how far back the rolling rate looks.
    // How long one slice of a page sweep may run before it yields. Under half
    // a frame, so a sweep never owns the frame it lands in — the pass is
    // allowed to take longer in total, and is not allowed to block input.
    SWEEP_SLICE: 8,
    // RESYNC is how often the perf tool re-derives what it watches even when
    // the list looks unchanged — an element can leave the page without the
    // list changing, and re-deriving is what disconnects its observer.
    PERF: { FREEZE_MS: 250, LOG_MAX: 30, FPS_WINDOW: 1000,
            CHURN: 60, RATE_WINDOW: 2000, RESYNC: 1000 },
    // The badge service's VIEW axis, in order. 'compact' leads because it is
    // the shipped default — a full badge is a lot of ink over a page you came
    // to read one number off. A third view is one new entry here plus its
    // rendering; the 🏷 flyout and the ⚙ row both derive from this list.
    BADGE_MODES: ['compact', 'full'],
    /* How far the pointer must travel before a press counts as a DRAG rather
       than a click that wobbled. Below it no rectangle is ever started, so a
       lasso being armed costs single-click pinning nothing — which is the
       condition for adding a gesture to a surface where every click already
       means something. Four, because a hand on a trackpad moves one or two
       pixels between press and release without intending to. */
    LASSO_MIN: 4,
    /* AN AI SESSION, as the person in front of the page sees it.
       STALE: forget the driver after this long with no heartbeat. The worker
       re-asserts every AI_BEAT ms (a literal in sw-remote.js, which is not a
       module and cannot read this) — three times inside this window, because
       a worker Chrome suspended cannot tell anyone it went, and a chip that
       goes on claiming a session that ended is the panel lying about itself.
       HOLD: how long a finished command stays named on the chip. Without it
       every fast command is a flicker nobody can read. */
    AI: { STALE: 45000, HOLD: 2500, RECENT: 8 },
    /* How often the docked bar re-asks the armed tools what they are
       measuring. A second, because these are pulses a person watches rather
       than numbers they read off a screenshot — and because it runs only
       while a side panel is driving, which is the one time the bar has
       nothing else to do. */
    PULSE_MS: 1000,
    PICK_FLASH: 700,          // ms an element stays outlined after being picked
    LANE_SEP: 16,             // px between parallel dimension lines
    HOTKEY: { alt: true, shift: true, ctrl: false, code: 'KeyD' },
    REMOVE_KEY: 'KeyX',       // hold to reveal ✕ on pins and click one to remove
    // `level` is the default the panel starts on; `levels` is what it offers.
    // The two thresholds move together — a rule that checked AAA for body text
    // and AA for headings would be neither.
    CONTRAST: {
      largePx: 24, largeBoldPx: 18.66,
      level: 'AA',
      levels: { AA: { normal: 4.5, large: 3.0 }, AAA: { normal: 7.0, large: 4.5 } },
    },
    // Findings vocabulary, shared by every 'rule' tool. The number is only a
    // rank, so a list of findings reads worst-first.
    SEVERITY: { error: 3, warn: 2, info: 1 },
    // Marks drawn per tool per frame. A page can return thousands of findings
    // and this runs at 60fps, so it is a ceiling on cost, not on truth — the
    // list and the report still carry every one of them.
    MARK_LIMIT: 200,
  };
