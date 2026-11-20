import { CONFIG } from '../core/config.js';
import { Tools } from '../core/registry.js';
import { Store } from '../core/state.js';
import { root } from './dom.js';
import { List } from './list.js';
  /* ======================================================================
     PANEL — self-contained; talks out only via callbacks
     ====================================================================== */
  export let WebPanel;
  /** Deferred: builds DOM, so it runs from BOOT, not at import. */
  export function initWebPanel() {
  WebPanel = (() => {
    const el = document.createElement('div');
    el.id = '__debug-overlay-bar';
    // Tool buttons come from the registry — never hardcoded — and so does the
    // grouping. This file draws the runs it is handed, in order, with a rule
    // between them; what puts a tool in one run rather than another is not
    // its business.
    /**
     * A tool whose family has a MARK renders as a family button (🎨) whose
     * members slide out sideways — toward the open side of the screen, read
     * off data-side. The member buttons are the ordinary tool buttons, just
     * housed in the flyout: same [data-tool], same click and right-click
     * wiring, so arming and menus need no second code path. One button per
     * family, so a family that grows shrinks the bar rather than growing it.
     */
    /* THE SHAPE DECLARES THE ROLE (audit S3). Every control in the bar was
       one 34px circle — inputs, detectors and actions alike — so nothing but
       a 1px hairline said which button changes what you SEE and which one
       acts on the page, and one of the actions is destructive. The class is
       derived from the SELECT role, never from an id: a tool that keeps or
       groups selections is an input, and a lasso shipped tomorrow gets the
       input shape without this file learning its name. */
    const isInput = (t) => Tools.rolesOf(t).includes('Select');
    const toolBtn = (t) =>
      `<button class="debug-overlay-tool debug-overlay-whenOn ${isInput(t) ? 'debug-overlay-input' : ''} ${Tools.feedsAudit(t) ? 'debug-overlay-checks' : ''}" data-tool="${t.id}"` +
      ` title="${t.family ? t.family[0].toUpperCase() + t.family.slice(1) + ' › ' : ''}` +
      `${t.title}\n${Tools.rolesOf(t).join(' · ')}` +
      `${Tools.feedsAudit(t) ? ' · also runs in the page audit' : ''}` +
      `${t.options || t.uses ? '\nright-click for its options' : ''}">${t.icon}</button>`;
    const toolRuns = Tools.runs().map((run) => {
      const out = [];
      const done = new Set();
      for (const t of run.tools) {
        const mark = t.family && Tools.familyMark(t.family);
        if (!mark) { out.push(toolBtn(t)); continue; }
        if (done.has(t.family)) continue;
        done.add(t.family);
        const kin = run.tools.filter((x) => x.family === t.family);
        const famName = t.family[0].toUpperCase() + t.family.slice(1);
        out.push(
          `<span class="debug-overlay-fam debug-overlay-whenOn" data-fam="${t.family}">` +
          `<button class="debug-overlay-fam-btn debug-overlay-whenOn ${kin.some(Tools.feedsAudit) ? 'debug-overlay-checks' : ''}"` +
          ` aria-expanded="false" title="${famName} family — ${kin.map((x) => x.id).join(', ')};` +
          ` click to open">${mark}</button>` +
          `<span class="debug-overlay-flyout">${kin.map(toolBtn).join('')}</span></span>`);
      }
      return out.join('');
    }).join('<hr class="debug-overlay-sep debug-overlay-whenOn">');
    // the sweep button's face, a const because setSwept puts it back after a resting count
    const SWEEP_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg>';   // lucide 'search' (ISC)
    el.innerHTML = `
      <span class="debug-overlay-grip" title="Drag to move — snaps to the nearest edge"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><circle cx="9" cy="12" r="1" /><circle cx="9" cy="5" r="1" /><circle cx="9" cy="19" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="15" cy="19" r="1" /></svg></span>
      <button class="debug-overlay-pwr" title="Power (Alt+Shift+D) · v${CONFIG.VERSION}"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M12 2v10" /><path d="M18.4 6.6a9 9 0 1 1-12.77.04" /></svg></button>
      <span class="debug-overlay-st" data-st>OFF</span>
      <!-- WHO IS DRIVING. Not .whenOn: an AI connected while the overlay is
           OFF is exactly when a person needs to be told, and it can switch
           the overlay on itself. role=status so it is announced, not mimed. -->
      <span class="debug-overlay-ai" data-ai role="status" aria-live="polite">AI</span>
      <!-- WHAT CHANGES THIS PAGE. Shown only while a mod paints it, and not
           .whenOn either: mods apply with the overlay off, and a page that
           looks different because of us has to say so even then. -->
      <button class="debug-overlay-mods" data-mods data-view="mods">MOD</button>
      <!-- THE STATUS SIDE, shown only while the side panel is driving. Both
           are read-outs: nothing here is a control, because the controls are
           two feet away in the panel and a second copy of them is what made
           the bar and the panel read as duplicates of each other. -->
      <span class="debug-overlay-read" data-read title="What the pointer is on"></span>
      <span class="debug-overlay-pulse" data-pulse title="Live pulse — what the armed tools are measuring"></span>
      <hr class="debug-overlay-sep debug-overlay-whenOn">
      ${toolRuns}
      <!-- its own band: ⌕ and ⚙ drive the services, they are not tools -->
      <hr class="debug-overlay-sep debug-overlay-whenOn">
      <button class="debug-overlay-act debug-overlay-whenOn" data-sweep data-view="findings" title="Audit the whole page">${SWEEP_ICON}</button>
      <!-- with the tools it configures, not with the panel's own actions -->
      <button class="debug-overlay-act debug-overlay-whenOn" data-settings data-view="settings" title="Tool settings"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /><circle cx="12" cy="12" r="3" /></svg></button>
      <hr class="debug-overlay-sep debug-overlay-whenOn">
      <button class="debug-overlay-cnt debug-overlay-whenOn" data-c data-view="pins" title="Pinned elements — click for the list">0</button>
      <!-- 🏷 replaces ≡: same fam flyout the domain families use, members
           handed in by the controller (setBadgeControls) — this file renders
           what it is given and never learns what a view or a facet is -->
      <span class="debug-overlay-fam debug-overlay-whenOn" data-badge>
        <button class="debug-overlay-fam-btn debug-overlay-act" title="Badge — view and facets; click to open"
                aria-haspopup="true" aria-expanded="false"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" /></svg></button>
        <span class="debug-overlay-flyout" data-badge-fly></span>
      </span>
      <button class="debug-overlay-act debug-overlay-whenOn" data-copy title="Copy report"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /><path d="M16 4h2a2 2 0 0 1 2 2v4" /><path d="M21 14H11" /><path d="m15 10-4 4 4 4" /></svg></button>
      <button class="debug-overlay-act debug-overlay-whenOn" data-clear title="Clear pins and the audit's marks"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg></button>`;
    root.append(el);

    // The popover is LIST's; this says where it hangs and lights up whichever
    // button opened it. Nothing else about it is the bar's business.
    List.attach({
      el,
      side: () => side,
      mark: (view) => el.querySelectorAll('[data-view]').forEach(
        (b) => {
          const on = !!view && b.dataset.view === view;
          b.classList.toggle('debug-overlay-armed', on);
          b.setAttribute('aria-pressed', String(on));
        }),
    });

    // button -> { original, timer } while a transient message is showing
    const flashing = new Map();
    let hintEl = null;   // the first-run instruction, removed once the gesture is used

    // the 🏷 flyout's groups, kept so a settings change can re-render with
    // the axis the user had open still open
    let badgeGroups = [];
    let pulseTimer = 0;   // runs only while docked — see setDocked
    function renderBadgeFly() {
      const fly = el.querySelector('[data-badge-fly]');
      const open = fly.dataset.open || '';
      fly.textContent = '';
      for (const g of badgeGroups) {
        /* Each axis is wrapped so its members hang BESIDE it — the next
           layer out from the bar, its own column, the way the flyout itself
           hangs beside the head. Members mixed into the heads' column read
           as one flat level, which is exactly what the axes exist to avoid. */
        const sub = document.createElement('span');
        sub.className = 'debug-overlay-sub';
        const h = document.createElement('button');
        // bctl, not tool: these are the badge service's controls, and every
        // test and map that enumerates button.tool means REGISTRY tools
        h.className = 'debug-overlay-bctl debug-overlay-whenOn debug-overlay-axis' + (open === g.key ? ' debug-overlay-open' : '');
        h.innerHTML = g.glyph;   // our own icon constant, never page text
        h.title = g.title;
        /* The WHOLE title, not the bar's first-clause heuristic: these titles
           distinguish themselves after the em dash ("Badge view — compact" vs
           "— full"), so first-clause would name both members the same thing.
           Set here because these buttons are built on every re-render, long
           after the init-time labelling pass has run. */
        h.setAttribute('aria-label', g.title);
        h.setAttribute('aria-expanded', String(open === g.key));
        h.addEventListener('click', () => {
          fly.dataset.open = open === g.key ? '' : g.key;
          renderBadgeFly();
        });
        sub.append(h);
        if (open === g.key) {
          const members = document.createElement('span');
          members.className = 'debug-overlay-subfly';
          for (const r of g.rows) {
            const b = document.createElement('button');
            b.className = 'debug-overlay-bctl debug-overlay-whenOn' + (r.armed ? ' debug-overlay-armed' : '') +
                          (r.fixed ? ' debug-overlay-fixed' : '');
            b.innerHTML = r.glyph;   // our own icon constant, never page text
            b.title = r.title;
            b.setAttribute('aria-label', r.title);
            b.setAttribute('aria-pressed', String(!!r.armed));
            // a fixed member is information, not a control — it says the axis
            // has this face and that it is always on, and it takes no click
            if (r.fixed) b.setAttribute('aria-disabled', 'true');
            else b.addEventListener('click', () => api.onBadgeControl?.(r.key));
            members.append(b);
          }
          sub.append(members);
        }
        fly.append(sub);
      }
    }

    const api = {
      el,
      onToggle: null, onTool: null, onBadgeControl: null, onCopy: null,
      onUpdateMenu: null,
      onClear: null, onListOpen: null, onRowActivate: null, onRowRemove: null,
      onSweep: null, onRowChange: null,
      // the mods chip: boot decides what opening the list needs (power first)
      onModsOpen: null,
      // a mods package the side panel picked (its bytes, base64)
      onModsImport: null,
      // (id, keep): Keep or Discard pressed on the side panel chat's card
      onModDecide: null,
      /* The panel repeats what it is told, to whoever asks — the same
         announce-and-let-boot-decide shape as Render.onPinsPruned. This file
         never learns who listens; today it is the side panel bridge, mirroring
         the bar's state to the extension's side panel. */
      onState: null,
      /* The query twin of onListOpen: "what would that view show?" — wired by
         boot to the same rows and empty text the popover renders, asked by
         the bridge for a view the side panel holds open. A query, not a push,
         because the asker names the view. */
      onRowsFor: null,
      setOn(v) {
        /* NO `inert` here, ever. It was added to take the overlay out of the
           tab order when powered off — but inert covers the WHOLE subtree, and
           that includes the two controls which must never stop working: the ⏻
           button and the ⋮⋮ grip. Shipped in v3.8.48 and it left the panel dead
           to the mouse when off, reachable only by the hotkey.

           It was redundant as well as harmful: `.whenOn` and the popover are
           already `display: none` when off, which removes them from the tab
           order and the accessibility tree by itself. */
        el.classList.toggle('debug-overlay-on', v);
        el.querySelector('[data-st]').textContent = v ? 'ON' : 'OFF';
        if (!v) { api.toggleList(false); api.closeFlyouts(); }
        if (v) { clearTimeout(tuckTimer); untuck(); } else scheduleTuck();
        api.onState?.('on', v);
        api.hint?.(v);
      },
      /**
       * The one instruction a new user needs, on the surface — not behind a
       * click on a control they have no reason to press yet. The empty pin
       * list already said "click to inspect, Shift+click to measure", which
       * is exactly right and exactly invisible: it lives inside the popover
       * that opens from the pin chip, so it only ever reached people who had
       * already worked out what the pin chip was (audit C3).
       *
       * It disappears the moment the gesture is used — taught, not dismissed
       * — so it costs a returning user nothing and nobody has to find an ✕.
       */
      hint(on) {
        const msg = Store.get(CONFIG.TAUGHT_KEY) === '1' ? null
          : 'Click any element to inspect it · Shift+click two to measure between them';
        if (!on || !msg) { hintEl?.remove(); hintEl = null; return; }
        if (!hintEl) { hintEl = document.createElement('div'); root.append(hintEl); }
        hintEl.className = 'debug-overlay-hint';
        hintEl.textContent = msg;
      },
      /** The gesture was used, so the instruction has done its job. */
      taught() {
        if (Store.get(CONFIG.TAUGHT_KEY) === '1') return;
        Store.set(CONFIG.TAUGHT_KEY, '1');
        hintEl?.remove();
        hintEl = null;
      },
      /**
       * Another surface is presenting this panel's state (the extension's
       * side panel, today), so the bar steps aside — the BAR, not the
       * overlay: pins, marks and badges are the page's annotations and
       * stay. Opaque to this file like everything else: it neither knows
       * nor asks who asked.
       */
      setVisible(v) {
        el.classList.toggle('debug-overlay-hidden', !v);
        if (!v) { hintEl?.remove(); hintEl = null; }   // the bar is gone; so is its hint
        if (v) { api.toggleList(false); api.closeFlyouts(); }
      },

      /**
       * A SIDE PANEL IS DRIVING, so the bar stops being a second copy of it.
       *
       * Five of the side panel's seven sections mirror this bar — every tool,
       * ⌕ ⧉ ✕, the badge control, the three lists. Shown together that is one
       * product wearing two faces and asking which is in charge; the default
       * hid the bar outright for exactly that reason. But the bar is also the
       * surface that appears in a SCREENSHOT, which is why anyone turns it
       * back on, and a screenshot wants what the page IS, not a control panel.
       *
       * So docked it keeps only what it can say and the panel cannot: power,
       * who is driving, what the pointer is on, the live pulse, and the two
       * counts. Undocked it is unchanged — with no side panel this is the
       * only control surface there is, and stripping it would stranded
       * anybody who never opened one.
       */
      setDocked(v) {
        el.classList.toggle('debug-overlay-docked', !!v);
        // the popover and the flyouts are the panel's job while it is here
        if (v) { api.toggleList(false); api.closeFlyouts(); }
        api.onState?.('docked', !!v);
        /* The pulse is the one read-out that has to be ASKED FOR rather
           than announced: a frame rate changes without anything happening
           that would schedule a frame. The timer therefore exists only
           while the bar is docked — the one time it has nothing else to
           do — and never otherwise. */
        clearInterval(pulseTimer);
        pulseTimer = 0;
        if (!v) { api.setPulse([]); return; }
        api.refreshPulse();
        pulseTimer = setInterval(api.refreshPulse, CONFIG.PULSE_MS);
      },

      /** Ask every armed tool what it is measuring. No tool is named: a tool
       *  shipped tomorrow appears here the day it implements the hook. */
      refreshPulse() {
        const lines = [];
        for (const t of Tools.withHook('status', true)) {
          // one tool that cannot answer costs the others nothing
          try { const s = t.status.call(t); if (s) lines.push(String(s)); } catch {}
        }
        api.setPulse(lines);
      },

      /** What the pointer is on — the badge's own subject, held still where
       *  the badge itself moves with the cursor and covers what it describes. */
      setPointing(text) {
        const r = el.querySelector('[data-read]');
        if (r.textContent === text) return;   // per frame; write only on change
        r.textContent = text;
        // empty keeps the standing title: the element still has to say what
        // it is for, to a hover and to `npm run map`
        r.title = text || 'What the pointer is on';
      },

      /** Whatever the armed tools are measuring continuously, one line each.
       *  Plain text by contract — a bar read-out is not a place for markup. */
      setPulse(lines) {
        const p = el.querySelector('[data-pulse]');
        const text = (lines || []).join('\n');
        if (p.textContent === text) return;
        p.textContent = text;
        p.title = text || 'Live pulse — what the armed tools are measuring';
      },
      /**
       * Move the pin-count chip to sit right after one tool's button — the
       * controller says which, by an id this file hands straight back the
       * way it hands back view names. Null (no such tool registered) leaves
       * the chip where the template put it, so this cannot strand it.
       */
      attachCount(toolId) {
        const t = toolId && el.querySelector(`[data-tool="${toolId}"]`);
        if (t) t.insertAdjacentElement('afterend', el.querySelector('[data-c]'));
      },
      setTool(id, v) {
        const b = el.querySelector(`[data-tool="${id}"]`);
        b?.classList.toggle('debug-overlay-armed', v);
        b?.setAttribute('aria-pressed', String(!!v));
        // the family mark shows armed when ANY member is armed
        const fam = b?.closest('.debug-overlay-fam');
        if (fam) fam.querySelector('.debug-overlay-fam-btn')
          .classList.toggle('debug-overlay-armed', !!fam.querySelector('.debug-overlay-tool.debug-overlay-armed'));
        api.onState?.('tool', id, v);
      },
      /**
       * The 🏷 flyout, two levels: AXIS heads at rest, and only the pressed
       * axis shows its members — four flat buttons made two different axes
       * read as one soup. Rendered from whatever the controller hands over:
       * groups of { key, glyph, title, rows: [{ key, glyph, title, armed,
       * fixed }] }. This file never learns what a view or a facet IS — keys
       * go straight back through the callback, the way data-view names do.
       *
       * Which axis is open lives on the flyout element, so re-rendering
       * after a change (armed must show the value in force) does not slam
       * the drawer shut; reopening 🏷 starts collapsed again.
       */
      setBadgeControls(groups) {
        badgeGroups = groups;
        renderBadgeFly();
        api.onState?.('badgeControls', groups);
      },
      /**
       * A newer version exists. The mark RESTS (counts rest, never flash)
       * and the tooltip says both what and how — a dot with no explanation
       * is a mystery, and a mystery on the power button is worse.
       */
      setUpdate(v) {
        const b = el.querySelector('.debug-overlay-pwr');
        b.classList.add('debug-overlay-upd');
        b.title = `Power (Alt+Shift+D) · v${CONFIG.VERSION} — v${v} available, right-click to update`;
        b.setAttribute('aria-label', `Power — update to v${v} available`);
        api.onState?.('update', v);
      },
      /* A flyout is an overlay, so Escape has to reach it — it did not, and
         the comment above the fam-btn handler claimed otherwise. Shaped like
         Menu's isOpen/close so app/ can put it in the one dismissal ladder
         without ui/ learning anything about app/. Closing collapses the badge
         drawer too: which axis is open is furniture, not a choice. */
      isFlyoutOpen: () => !!el.querySelector('.debug-overlay-fam.debug-overlay-open'),
      closeFlyouts() {
        el.querySelectorAll('.debug-overlay-fam.debug-overlay-open').forEach((f) => {
          f.classList.remove('debug-overlay-open');
          f.querySelector('.debug-overlay-fam-btn')?.setAttribute('aria-expanded', 'false');
        });
        const fly = el.querySelector('[data-badge-fly]');
        if (fly && fly.dataset.open) { fly.dataset.open = ''; renderBadgeFly(); }
      },
      /**
       * Whether an audit is currently showing on the page. The ⌕ flash is
       * transient by design, so once it expired the bar said "no audit has
       * run" while the page was still wearing its outlines, and nothing in
       * the bar admitted they existed or removed them. One state now drives
       * both the button and the marks.
       */
      /**
       * Whether an audit is showing, and how much it found.
       *
       * The count used to be a 1.2s flash, so once it expired the bar could not
       * answer "does this page have problems?" without opening the panel — and
       * the marks stayed on the page with nothing admitting they were there.
       * It rests on the button now. It is safe to show a bare number here only
       * because the panel header names both quantities ("N distinct problems ·
       * M occurrences"); two unlabelled numbers on one bar was the original
       * complaint, and the label is what fixed it, not hiding one of them.
       */
      setSwept(v, n) {
        const b = el.querySelector('[data-sweep]');
        b.classList.toggle('debug-overlay-swept', !!v);
        // the resting count replaces the icon; clearing puts the icon back
        if (v) b.textContent = String(n);
        else b.innerHTML = SWEEP_ICON;
        const what = v ? `Audit: ${n} distinct problem${n === 1 ? '' : 's'} — click to re-run`
          : 'Audit the whole page';
        b.title = what;
        b.setAttribute('aria-label', what);
        api.onState?.('swept', !!v, n);
      },
      setRemoveMode(v) {
        el.classList.toggle('debug-overlay-removing', v);
        const st = el.querySelector('[data-st]');
        st.textContent = v ? 'DEL' : (api.isOn() ? 'ON' : 'OFF');
        api.onState?.('removeMode', v);
      },
      setCount(n) {
        el.querySelector('[data-c]').textContent = String(n);
        api.onState?.('count', n);
      },

      /**
       * WHO IS DRIVING, and what they are doing — the one thing an overlay
       * being moved from outside owes the person in front of it.
       *
       * An AI can arm tools, change settings, pin, drag and sweep. With
       * nothing on screen saying so, a page that rearranges itself under
       * somebody's hands is the panel lying about itself in the most
       * literal way this project has met. The chip appears only while a
       * session is actually connected, so it is silent the rest of the time.
       *
       * It names the COMMAND rather than only pulsing, because "it is doing
       * something" is not the question anybody has — "what is it doing" is.
       * The width is fixed so the bar does not jump from one command to the
       * next; the title carries the sentence the chip has no room for.
       *
       * This file decides none of it. `busy` and `cmd` arrive from the door
       * (app/remote.js), which is the only thing that knows — and the same
       * call announces to the side panel, so the two faces cannot disagree.
       */
      /**
       * How many mods paint this page, whether one is on trial, and how many
       * rules found no element. A read-out first, and the door to the list.
       * The count is what the person did not have to remember: a page that
       * looks different because of a mod they made last week.
       */
      setMods(m) {
        const b = el.querySelector('[data-mods]');
        const n = (m && m.n) || 0;
        const trial = !!(m && m.preview);
        const missed = (m && m.missed) || 0;
        b.classList.toggle('debug-overlay-live', n > 0 || trial);
        b.classList.toggle('debug-overlay-busy', trial);
        b.classList.toggle('debug-overlay-short', missed > 0);
        b.textContent = trial ? `MOD ${n}+1` : `MOD ${n}`;
        b.title = (trial ? 'A mod is being previewed here, not saved. ' : '') +
          `${n} kept mod${n === 1 ? '' : 's'} change${n === 1 ? 's' : ''} this page` +
          (missed ? ` · ${missed} rule${missed === 1 ? '' : 's'} found no element` : '') +
          ' — click for the list';
        b.setAttribute('aria-label', b.title);
        api.onState?.('mods', m || null);
      },
      setDriver(d) {
        const c = el.querySelector('[data-ai]');
        const live = !!(d && d.live);
        const cmd = (d && d.cmd) || '';
        c.classList.toggle('debug-overlay-live', live);
        c.classList.toggle('debug-overlay-busy', !!(d && d.busy));
        c.textContent = cmd || 'AI';
        const n = (d && d.n) || 0;
        const acted = `${n} action${n === 1 ? '' : 's'} so far`;
        /* the side panel's own chat is a session too, and says which one it is:
           its commands, or nothing but its heartbeat, mean it is the one here */
        const chat = live && (d.cmdVia === 'chat' || (Array.isArray(d.via) && !d.via.includes('socket')));
        const who = chat ? 'The side panel\'s AI chat is working on this page'
          : 'An AI session is driving this overlay';
        c.title = !live ? 'No AI session'
          : d.busy ? `${who} — running ${cmd} · ${acted}`
          : cmd ? `${who} — just ran ${cmd} · ${acted}`
          : chat ? `${who} — writing its reply · ${acted}`
          : `An AI session is connected and holding · ${acted}`;
        c.setAttribute('aria-label', c.title);
        api.onState?.('driver', d || null);
      },

      // The popover's own surface, forwarded so CONTROLLER and BOOT still have
      // one thing to talk to. What it renders is LIST's business, not this
      // file's — that is the whole point of the split.
      isListOpen: List.isOpen,
      view: List.view,
      toggleList: List.toggle,
      setList: List.set,

      /**
       * Two flashes on one button inside the window left the message there for
       * good: the second captured the first's text as "the original" and its
       * timer, firing last, wrote that back. ⌕ twice in a second was enough,
       * and the button then read "0" forever.
       */
      flash(msg, sel = '[data-copy]') {
        api.onState?.('flash', msg, sel);
        const b = el.querySelector(sel);
        if (!b) return;
        const live = flashing.get(b);
        // innerHTML, not textContent: the resting face of a button is an
        // inline SVG now, and saving only its text restored an empty button
        const original = live ? live.original : b.innerHTML;
        if (live) clearTimeout(live.timer);
        b.textContent = msg;
        flashing.set(b, {
          original,
          timer: setTimeout(() => {
            b.innerHTML = original;
            flashing.delete(b);
          }, CONFIG.FLASH_MS),
        });
      },
      rect: () => el.getBoundingClientRect(),
      isOn: () => el.classList.contains('debug-overlay-on'),
    };

    // LIST's events arrive as the panel's own, so BOOT still wires one object
    // and nothing outside had to learn that the popover moved house.
    List.onOpen = (v) => api.onListOpen?.(v);
    List.onRowActivate = (i) => api.onRowActivate?.(i);
    List.onRowRemove = (i) => api.onRowRemove?.(i);
    List.onRowChange = (i, raw) => api.onRowChange?.(i, raw);

    /* A glyph is not a name. Every control carries a title for sighted users;
       the first clause of it is the accessible name, and every toggle says
       whether it is on — a screen reader had no way to tell an armed tool from
       a disarmed one, because "armed" was a CSS class and nothing else. */
    el.querySelectorAll('button').forEach((b) => {
      const name = (b.title || '').split(/[\n·—]/)[0].trim();
      if (name) b.setAttribute('aria-label', name);
    });
    el.querySelectorAll('[data-tool], [data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', 'false'));

    el.querySelector('.debug-overlay-pwr').addEventListener('click', () => api.onToggle?.());
    /* right-click ⏻ = the update menu — the grammar the panel already
       speaks (right-click a button → menu about that button), asked of the
       button that OWNS the version: its tooltip carries v${...} today. */
    el.querySelector('.debug-overlay-pwr').addEventListener('contextmenu', (e) => {
      e.preventDefault();
      api.onUpdateMenu?.(e.clientX, e.clientY);
    });
    /* The family flyout: click the mark to slide the members out; click it
       again, pick a member, press Escape via the panel path, or click
       anywhere else to close. Only ever one open. */
    el.querySelectorAll('.debug-overlay-fam-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const fam = b.parentElement;
        const open = !fam.classList.contains('debug-overlay-open');
        api.closeFlyouts();
        fam.classList.toggle('debug-overlay-open', open);
        b.setAttribute('aria-expanded', String(open));
      });
    });
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest && e.target.closest('.debug-overlay-fam')) return;
      api.closeFlyouts();
    }, true);

    el.querySelectorAll('[data-tool]').forEach((b) => {
      b.addEventListener('click', () => api.onTool?.(b.dataset.tool));
      /* Right-click opens THIS tool's options and nothing else. The view name
         carries the id the way 'pins' and 'findings' carry theirs — opaque to
         this file, handed straight back, so the panel still never learns what
         any of them mean. preventDefault because the browser menu over our own
         button helps nobody; the PAGE's menu is untouched. */
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        api.toggleList(undefined, `tool:${b.dataset.tool}`);
      });
    });
    // reopening 🏷 starts at the axis level again — the drawer position is
    // session furniture, not a choice worth remembering
    el.querySelector('[data-badge] .debug-overlay-fam-btn').addEventListener('click', () => {
      const fly = el.querySelector('[data-badge-fly]');
      if (fly.dataset.open) { fly.dataset.open = ''; renderBadgeFly(); }
    });

    el.querySelector('[data-c]').addEventListener('click', () => api.toggleList(undefined, 'pins'));
    el.querySelector('[data-settings]').addEventListener('click', () => api.toggleList(undefined, 'settings'));
    el.querySelector('[data-mods]').addEventListener('click', () => api.onModsOpen?.());
    el.querySelector('[data-sweep]').addEventListener('click', () => api.onSweep?.());
    el.querySelector('[data-copy]').addEventListener('click', () => api.onCopy?.());
    el.querySelector('[data-clear]').addEventListener('click', () => api.onClear?.());

    // --- position: restore / clamp / snap / persist
    let side = 'right';
    function applyPos(x, y) {
      el.dataset.side = side;
      const r = el.getBoundingClientRect();
      x = Math.max(4, Math.min(x, innerWidth - r.width - 4));
      y = Math.max(4, Math.min(y, innerHeight - r.height - 4));
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.right = 'auto';
      return { x, y };
    }
    function snap() {
      const r = el.getBoundingClientRect();
      const d = { left: r.left, right: innerWidth - r.right, top: r.top, bottom: innerHeight - r.bottom };
      side = Object.keys(d).reduce((a, b) => (d[a] <= d[b] ? a : b));
      let x = r.left, y = r.top;
      if (side === 'left') x = CONFIG.EDGE_MARGIN;
      if (side === 'right') x = innerWidth - r.width - CONFIG.EDGE_MARGIN;
      if (side === 'top') y = CONFIG.EDGE_MARGIN;
      if (side === 'bottom') y = innerHeight - r.height - CONFIG.EDGE_MARGIN;
      const p = applyPos(x, y);
      Store.set(CONFIG.POS_KEY, JSON.stringify({ x: p.x, y: p.y, side }));
    }
    (function restore() {
      try {
        const s = JSON.parse(Store.get(CONFIG.POS_KEY) || 'null');
        if (s) { side = s.side || 'right'; applyPos(s.x, s.y); return; }
      } catch {}
      applyPos(innerWidth - 60, innerHeight / 2 - 110);
    })();

    // --- auto-tuck (only while powered off)
    let tuckTimer = 0;
    function untuck() { el.classList.remove('debug-overlay-tucked'); el.style.transform = ''; }
    function tuck() {
      untuck();
      const r = el.getBoundingClientRect();
      let t = '';
      if (side === 'right')  t = `translateX(${Math.round(innerWidth - CONFIG.PEEK - r.left)}px)`;
      if (side === 'left')   t = `translateX(${Math.round(CONFIG.PEEK - r.right)}px)`;
      if (side === 'bottom') t = `translateY(${Math.round(innerHeight - CONFIG.PEEK - r.top)}px)`;
      if (side === 'top')    t = `translateY(${Math.round(CONFIG.PEEK - r.bottom)}px)`;
      el.classList.add('debug-overlay-tucked');
      el.style.transform = t;
    }
    function scheduleTuck() {
      clearTimeout(tuckTimer);
      if (api.isOn() || List.isOpen()) { untuck(); return; }
      tuckTimer = setTimeout(() => {
        if (!api.isOn() && !el.matches(':hover')) tuck();
      }, CONFIG.TUCK_DELAY);
    }
    el.addEventListener('pointerenter', () => { clearTimeout(tuckTimer); untuck(); });
    el.addEventListener('pointerleave', scheduleTuck);

    /* --- drag (buttons keep working)

       MEASURE ONCE, WRITE ONCE A FRAME, MOVE ON THE COMPOSITOR. All three
       were wrong together, and each cost the host page rather than us.

       applyPos() reads getBoundingClientRect() and then writes left/top. Run
       from pointermove that is a forced synchronous layout PER EVENT — and a
       forced layout costs what the PAGE costs, not what the panel costs, so
       dragging the bar across a heavy page paid for that page's layout at
       pointer frequency. Pointer events also outrun frames on a 120Hz
       display or a high-polling mouse, so some of those layouts were thrown
       away before anything was painted.

       Nothing being read can change during a drag: the panel's own width and
       height are fixed the moment it starts. So they are measured at
       pointerdown, positions are coalesced into one rAF, and the movement
       itself is a compositor translate — no layout, no paint.

       It uses `translate`, NOT `transform`, because tuck() already owns
       transform. Two mechanisms writing one property is how a tucked panel
       would have fought a dragged one; the standalone property composes with
       it instead. left/top are committed once, at the end, which is also the
       only moment anything needs to be read again. */
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = el.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top,
               w: r.width, h: r.height,      // fixed for the whole gesture
               ox: r.left, oy: r.top,        // where it started, to translate from
               x: r.left, y: r.top,          // latest wanted position
               raf: 0 };
      untuck();
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    /** Clamp with the size measured at pointerdown — no read, no reflow. */
    const wanted = (d) => ({
      x: Math.max(4, Math.min(d.x, innerWidth - d.w - 4)),
      y: Math.max(4, Math.min(d.y, innerHeight - d.h - 4)),
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.x = e.clientX - drag.dx;
      drag.y = e.clientY - drag.dy;
      if (drag.raf) return;            // this frame already has a write queued
      drag.raf = requestAnimationFrame(() => {
        if (!drag) return;
        drag.raf = 0;
        el.classList.add('debug-overlay-dragging');
        const p = wanted(drag);
        el.style.translate = `${p.x - drag.ox}px ${p.y - drag.oy}px`;
        if (List.isOpen()) List.place();
      });
    });
    const endDrag = () => {
      if (!drag) return;
      cancelAnimationFrame(drag.raf);
      const p = wanted(drag);
      drag = null;
      el.style.translate = '';         // hand the position back to left/top
      applyPos(p.x, p.y);
      el.classList.remove('debug-overlay-dragging');
      snap();
      scheduleTuck();
      if (List.isOpen()) List.place();
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    addEventListener('resize', () => { snap(); if (List.isOpen()) List.place(); });

    return api;
  })();
  }
