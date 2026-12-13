"use strict";

const { h, clear, keepFocus } = require("./dom");
const { icon } = require("./icons");
const theme = require("./theme");

/**
 * The core's screen frame, the base for every menu:
 *
 *   header   identity (left) · sections (centre) · header items + avatar menu (right)
 *   tabs     the tabs of the current section, as pills
 *   host     where core and plugin pages are drawn (game screens show through when it is closed)
 *   hints    the button bar at the bottom: what each button does right now
 *
 * Sections and tabs come from the core and from plugins:
 *
 *   RLC.ui.addSection({ id: "team", title: { de: "Team", en: "Team" }, icon: "users", order: 20 })
 *   RLC.ui.addTab({ id: "my.stats", section: "team", title: "Stats", render(el, api) { ... } })      // a page
 *   RLC.ui.addTab({ id: "hub.squad", section: "team", title: "Kader", activate() {...}, isActive() {...} }) // a screen of the game
 *   RLC.ui.addTab({ id: "my.socials", section: "career", replaces: "hub.socials", render(el) { ... } })  // instead of one
 *
 * A tab with `replaces` (a tab id or a list) takes the place of those tabs while it is visible: they leave the tab
 * row (select() still reaches them), it sits where the first of them sat, shows their badge when it has none of its
 * own, and counts as the active tab while one of those game screens is on.
 *
 * The frame lives in shadow roots, so the game's CSS and ours never mix.
 */
class Shell {
  constructor({ i18n, logger }) {
    this.i18n = i18n;
    this.log = logger;
    this.sections = new Map();
    this.tabs = new Map();
    this.headerItems = new Map();
    this.avatarBadges = new Map(); // id -> { order, render() -> { text, tone, title } | null }
    this.homeCardDefs = new Map();
    this.menuItems = new Map();
    this.identity = null;
    this.chrome = false;
    this.page = null; // id of the open page tab
    this.cleanup = null;
    this.lastTabOf = new Map(); // section -> last tab used
    this.listeners = new Set();
    this.hintList = [];
    this.mode = "keyboard";
    this.onHint = null;
    this.contextHints = new Map();
    /** things that want "back" first (a game dropdown, a start screen): fn(source) returns true when it handled it */
    this.backHandlers = new Set();
  }

  /** @param {(source: string) => boolean} fn */
  onBack(fn) {
    this.backHandlers.add(fn);
    return () => this.backHandlers.delete(fn);
  }

  runBack(source) {
    for (const fn of this.backHandlers) if (safe(() => fn(source), false, this.log)) return true;
    return false;
  }

  mount() {
    const style = () => h("style", null, theme.css);

    // frame: below the game's dialogs (they use z-index 55-91), above its screens
    this.host = makeHost("rlc-core-root", 40);
    this.root = this.host.attachShadow({ mode: "open" });
    // typing in a field of a page (the settings search) stays in the field: the game's own key handlers on the
    // document see only the host, not the field, and would take Q, E or the arrows for their shortcuts
    for (const type of ["keydown", "keypress", "keyup"]) {
      this.root.addEventListener(type, (e) => {
        const el = typeof e.composedPath === "function" ? e.composedPath()[0] : null;
        if (el && el.tagName && (el.isContentEditable || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !/^(checkbox|radio|range|button|submit|color)$/i.test(el.type)))) {
          if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation();
        }
      });
    }
    this.ident = h("div", { class: "rlc-ident-slot" });
    this.nav = h("nav", { class: "rlc-nav" });
    // L1 / R1 sit right beside the sections, L2 / R2 beside the tabs: the key is shown where it acts
    this.navPrev = h("button", { class: "rlc-bumper", tabindex: "-1", onclick: () => this.cycleSection(-1) });
    this.navNext = h("button", { class: "rlc-bumper", tabindex: "-1", onclick: () => this.cycleSection(1) });
    this.tabPrev = h("button", { class: "rlc-bumper", tabindex: "-1", onclick: () => this.cycleTab(-1) });
    this.tabNext = h("button", { class: "rlc-bumper", tabindex: "-1", onclick: () => this.cycleTab(1) });
    this.right = h("div", { class: "rlc-head-right" });
    this.header = h("header", { class: "rlc-header" }, this.ident, this.navPrev, this.nav, this.navNext, this.right);
    this.tabsBar = h("div", { class: "rlc-tabs" });
    this.tabsRow = h("div", { class: "rlc-tabs-row" }, this.tabPrev, this.tabsBar, this.tabNext);
    this.chromeEl = h("div", { class: "rlc-chrome hidden" }, this.header, this.tabsRow);
    this.pageEl = h("main", { class: "rlc-host hidden" });
    this.dropdown = h("div", { class: "rlc-dropdown hidden" });
    // quick navigation (hold L2): every tab of the career in one list
    this.quickList = h("div", { class: "rlc-quick-list" });
    this.quickKey = h("div", { class: "rlc-quick-key" });
    this.quickTitle = h("div", { class: "rlc-quick-title" });
    this.quick = h(
      "div",
      { class: "rlc-quick hidden", onclick: (e) => e.target === this.quick && this.closeMenu() },
      h("aside", { class: "rlc-quick-panel" }, h("div", { class: "rlc-quick-head" }, this.quickTitle, this.quickKey), this.quickList)
    );
    // a list for <select> boxes: the controller picks with up/down and ✕ instead of changing the value with left/right
    this.picker = h("div", { class: "rlc-picker hidden", onclick: (e) => e.target === this.picker && this.closeMenu() });
    this.root.append(style(), this.chromeEl, this.pageEl, this.dropdown, this.quick, this.picker);

    // hud: above everything (the button bar must stay visible over the game's dialogs)
    this.hud = makeHost("rlc-core-hud", 2147483000);
    this.hudRoot = this.hud.attachShadow({ mode: "open" });
    this.hintsEl = h("div", { class: "rlc-hints" });
    this.toasts = h("div", { class: "rlc-toasts" });
    this.hudRoot.append(style(), this.hintsEl, this.toasts);

    document.addEventListener("pointerdown", (e) => {
      if (!this.dropdown.classList.contains("hidden") && !e.composedPath().includes(this.dropdown)) this.closeMenu();
      if (this.pickerOpen && !e.composedPath().includes(this.picker)) this.closeMenu();
    });
    this.update();
    return this;
  }

  // ---------------------------------------------------------------- registration

  addSection(def) {
    need(def, "id");
    this.sections.set(def.id, { order: 100, icon: "info", ...def });
    this.update();
    return () => {
      this.sections.delete(def.id);
      this.update();
    };
  }

  addTab(def) {
    need(def, "id");
    if (typeof def.render !== "function" && typeof def.activate !== "function") throw new Error(`tab "${def.id}" needs render() or activate()`);
    this.tabs.set(def.id, { order: 100, section: "settings", ...def });
    this.update();
    return () => {
      this.tabs.delete(def.id);
      if (this.page === def.id) this.closePage();
      this.update();
    };
  }

  /** older name: a page is a tab with render() */
  addPage(def) {
    return this.addTab(def);
  }

  /** @param {() => Node} render */
  setIdentity(render) {
    this.identity = render;
    this.update();
  }

  /**
   * A badge on the avatar at the top right ("LIVE" while you stream): { id, order, render() } where render gives
   * { text, tone: "live"|"info", title } or null. The first one with something to show (by order) is drawn.
   */
  addAvatarBadge(def) {
    need(def, "id");
    this.avatarBadges.set(def.id, { order: 100, ...def });
    this.update();
    return () => {
      this.avatarBadges.delete(def.id);
      this.update();
    };
  }

  addHeaderItem(def) {
    need(def, "id");
    this.headerItems.set(def.id, { order: 100, ...def });
    this.update();
    return () => {
      this.headerItems.delete(def.id);
      this.update();
    };
  }

  /** a card on the career home, drawn by the home screen: { id, order, title, icon, visible(), render(el) } */
  addHomeCard(def) {
    need(def, "id");
    if (typeof def.render !== "function") throw new Error('"render" is required');
    this.homeCardDefs.set(def.id, { order: 100, ...def });
    this.refreshHome();
    return () => {
      this.homeCardDefs.delete(def.id);
      this.refreshHome();
    };
  }

  /** the home cards to show now, in order */
  homeCards() {
    return [...this.homeCardDefs.values()].filter((c) => !c.visible || safe(() => c.visible(), false, this.log)).sort(byOrder);
  }

  refreshHome() {
    if (this.page && /home/.test(this.page)) this.refresh();
  }

  /** entries of the menu behind the avatar: { id, title, icon, order, danger, run } */
  addMenuItem(def) {
    need(def, "id");
    this.menuItems.set(def.id, { order: 100, ...def });
    return () => this.menuItems.delete(def.id);
  }

  /** show the in-game frame (header and tabs) */
  setChrome(on) {
    if (this.chrome === !!on) return;
    this.chrome = !!on;
    this.update();
  }

  addStyle(css) {
    const el = h("style", null, css);
    this.root.appendChild(el);
    return () => el.remove();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ---------------------------------------------------------------- state

  visibleSections() {
    return [...this.sections.values()]
      .filter((s) => safe(() => (s.visible ? s.visible() : true), false) && this.tabsOf(s.id).length > 0)
      .sort(byOrder);
  }

  tabsOf(sectionId) {
    const all = [...this.tabs.values()].filter((t) => t.section === sectionId && safe(() => (t.visible ? t.visible() : true), false));
    const gone = new Set(all.flatMap((t) => replacedIds(t)));
    // a replacing tab sits where the first tab it replaces sat
    const orderOf = (t) => {
      const first = replacedIds(t).map((id) => this.tabs.get(id)).find(Boolean);
      return first ? first.order : t.order;
    };
    return all
      .filter((t) => !gone.has(t.id))
      .sort((a, b) => orderOf(a) - orderOf(b) || String(a.id).localeCompare(String(b.id)));
  }

  /** the visible tab that replaces this one, or null */
  replacerOf(/** @type {string} */ id) {
    for (const t of this.tabs.values()) {
      if (replacedIds(t).includes(id) && safe(() => (t.visible ? t.visible() : true), false)) return t;
    }
    return null;
  }

  /** the tab on screen: the open page, else the game screen that says it is active */
  activeTab() {
    if (this.page && this.tabs.has(this.page)) return this.tabs.get(this.page);
    for (const s of this.visibleSections()) {
      for (const t of this.tabsOf(s.id)) if (!t.render && safe(() => t.isActive && t.isActive(), false)) return t;
    }
    // a game screen whose tab another one replaces: that one is active
    for (const t of this.tabs.values()) {
      if (t.render || !safe(() => t.isActive && t.isActive(), false)) continue;
      const r = this.replacerOf(t.id);
      if (r) return r;
    }
    return null;
  }

  get isOpen() {
    return !!this.page;
  }

  // ---------------------------------------------------------------- navigation

  select(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    this.closeMenu();
    this.lastTabOf.set(tab.section, tab.id);
    if (tab.render) {
      if (typeof tab.activate === "function") safe(() => tab.activate(), null);
      this.showPage(tab.id);
    } else {
      this.closePage(true);
      safe(() => tab.activate(), null, this.log);
    }
    this.update();
  }

  selectSection(id) {
    const tabs = this.tabsOf(id);
    if (!tabs.length) return;
    const last = this.lastTabOf.get(id);
    this.select(tabs.some((t) => t.id === last) ? last : tabs[0].id);
  }

  /** L1/R1 */
  cycleSection(step) {
    const list = this.visibleSections();
    if (!list.length) return;
    const cur = this.activeTab();
    const i = cur ? list.findIndex((s) => s.id === cur.section) : -1;
    const next = list[(i + step + list.length) % list.length];
    this.selectSection(next.id);
  }

  /** L2/R2 */
  cycleTab(step) {
    const cur = this.activeTab();
    if (!cur) return;
    const list = this.tabsOf(cur.section);
    if (list.length < 2) return;
    const i = list.findIndex((t) => t.id === cur.id);
    this.select(list[(i + step + list.length) % list.length].id);
  }

  /** open a page (by tab id), or the settings */
  open(tabId) {
    const id = tabId && this.tabs.has(tabId) ? tabId : "core.settings";
    this.select(id);
  }

  toggle(tabId) {
    if (this.page) this.closePage();
    else this.open(tabId);
  }

  close() {
    this.closePage();
  }

  showPage(id, keepScroll) {
    const tab = this.tabs.get(id);
    if (!tab) return;
    const scroll = keepScroll ? this.pageEl.scrollTop : 0;
    const same = this.page === id;
    this.page = id;
    this.pageEl.classList.remove("hidden");
    this.pageEl.classList.toggle("full", !!tab.full);
    const draw = () => {
      this.runCleanup();
      clear(this.pageEl);
      const body = h("div", { class: "rlc-page" });
      if (tab.full) {
        this.pageEl.append(body);
      } else {
        const title = tab.pageTitle || tab.title;
        // the section's picture behind the title (core/assets/sections), when there is one
        const banner = this.bannerFor ? this.bannerFor(tab) : "";
        this.pageEl.append(
          h(
            "div",
            { class: ["rlc-page", banner ? "has-banner" : ""] },
            banner ? h("div", { class: "rlc-page-banner", "aria-hidden": "true", style: { backgroundImage: `url("${banner}")` } }) : null,
            h("h1", { class: "rlc-page-title" }, this.t(title))
          )
        );
        if (tab.subtitle) this.pageEl.firstChild.append(h("p", { class: "rlc-page-sub" }, this.t(tab.subtitle)));
        this.pageEl.firstChild.append(body);
      }
      try {
        const out = tab.render(body, this.pageApi(id));
        if (typeof out === "function") this.cleanup = out;
      } catch (e) {
        this.log.error(`page "${id}" failed:`, e);
        body.append(h("div", { class: "rlc-problem" }, this.t("core.error", { msg: e.message })));
      }
    };
    if (same && keepScroll) keepFocus(this.pageEl, draw);
    else draw();
    this.pageEl.scrollTop = scroll;
    this.emitChange();
  }

  /** @param {boolean} [silent] do not redraw the frame */
  closePage(silent) {
    if (!this.page) return;
    this.page = null;
    this.runCleanup();
    clear(this.pageEl);
    this.pageEl.classList.add("hidden");
    if (!silent) this.update();
  }

  /** draw the open page again (data changed) */
  refresh() {
    if (this.page) this.showPage(this.page, true);
  }

  runCleanup() {
    if (this.cleanup) {
      safe(() => this.cleanup(), null);
      this.cleanup = null;
    }
  }

  // ---------------------------------------------------------------- drawing

  /** re-sync with the game and redraw the frame */
  update() {
    if (!this.root) return;
    // an open page that belongs to a game screen closes when the game moved elsewhere
    if (this.page) {
      const t = this.tabs.get(this.page);
      if (!t || safe(() => (t.isActive ? !t.isActive() : false), false) || safe(() => (t.visible ? !t.visible() : false), false)) this.closePage(true);
    }
    // a full-screen game window (training) keeps the header, the others cover it
    const showChrome = (this.chrome || !!this.page) && (!this.overlay || !!this.overlayChrome);
    this.chromeEl.classList.toggle("hidden", !showChrome);
    // over a full-screen game window only the player, date, money and avatar stay: no sections to pick
    this.chromeEl.classList.toggle("rlc-chrome-min", !!(this.overlay && this.overlayChrome));
    const active = this.activeTab();
    // a game window on top (match preview, table...): no tabs until it is closed with "back"
    const tabs = active && !this.overlay ? this.tabsOf(active.section) : [];
    this.tabsRow.classList.toggle("hidden", tabs.length < 2);
    this.pageEl.classList.toggle("no-tabs", tabs.length < 2);
    keepFocus(this.chromeEl, () => this.drawChrome(active, tabs));
    const many = this.visibleSections().length > 1;
    this.navPrev.classList.toggle("hidden", !many);
    this.navNext.classList.toggle("hidden", !many);
    const glyph = (el, action, i) => {
      clear(el);
      el.append(keys(this.mode, action)[i]);
    };
    glyph(this.navPrev, "sections", 0);
    glyph(this.navNext, "sections", 1);
    glyph(this.tabPrev, "tabs", 0);
    glyph(this.tabNext, "tabs", 1);

    // the page below keeps its place while a game window covers it (no jump when the window closes);
    // the window itself uses the whole height, the header is hidden then
    const frame = this.chrome || !!this.page;
    const allTabs = active ? this.tabsOf(active.section) : [];
    const pageTop = frame ? (allTabs.length < 2 ? 84 : 84 + 66) : 0;
    const winTop = showChrome ? (tabs.length < 2 ? 84 : 84 + 66) : 0;
    const de = document.documentElement;
    de.style.setProperty("--rlc-ui-top", pageTop + "px");
    de.style.setProperty("--rlc-win-top", winTop + "px");
    de.style.setProperty("--rlc-ui-bottom", "50px");
    de.classList.add("rlc-hints-on");
    de.classList.toggle("rlc-chrome-on", frame);
    de.classList.toggle("rlc-frame-shown", showChrome);
    de.classList.toggle("rlc-page-open", !!this.page);
    de.classList.toggle("rlc-overlay", !!this.overlay);
    this.emitChange();
  }

  /** a game window covers the page: hide the tabs (true) or bring them back (false) */
  setOverlay(on, chrome) {
    on = !!on;
    chrome = on && !!chrome;
    if (on === !!this.overlay && chrome === !!this.overlayChrome) return;
    const was = !!this.overlay;
    this.overlayChrome = chrome;
    this.overlay = on;
    const root = document.getElementById("rlc-core-root");
    if (root) root.classList.toggle("rlc-over", on);
    if (on) this.closeMenu();
    // a game window closed over a game screen that a page replaces (out of Y, back to Socials): that page again,
    // not the game's old screen below it
    if (was && !on && !this.page) {
      const r = this.replacingScreen();
      if (r) {
        this.select(r.id);
        return;
      }
    }
    this.update();
  }

  /** the page that replaces the game screen on now (a page of its own, visible), or null */
  replacingScreen() {
    for (const t of this.tabs.values()) {
      if (t.render || !safe(() => t.isActive && t.isActive(), false)) continue;
      const r = this.replacerOf(t.id);
      if (r && r.render) return r;
    }
    return null;
  }

  drawChrome(active, tabs) {
    const t = this.t;
    clear(this.ident);
    if (this.identity) {
      const node = safe(() => this.identity(), null, this.log);
      if (node) this.ident.append(node);
    }
    if (!this.ident.firstChild) this.ident.append(h("div", { class: "rlc-brand" }, "RL ", h("b", null, "Career")));

    clear(this.nav);
    // icons only; the section you are in also shows its name (the others name themselves in a tip on hover/focus)
    for (const s of this.visibleSections()) {
      const title = t(s.title);
      this.nav.append(
        h(
          "button",
          { class: ["rlc-nav-item", active && active.section === s.id && "active"], "data-focus-key": "sec/" + s.id, "aria-label": title, onclick: () => {
              if (this.overlay && this.onLeaveOverlay) safe(() => this.onLeaveOverlay(), null);
              this.selectSection(s.id);
            },
          },
          icon(s.icon, 22),
          h("span", { class: "rlc-nav-label" }, title),
          badgeEl(this.sectionBadge(s.id)),
          h("span", { class: "rlc-nav-tip", "aria-hidden": "true" }, title)
        )
      );
    }

    clear(this.right);
    const items = [...this.headerItems.values()].sort(byOrder);
    items.forEach((it, i) => {
      const node = safe(() => it.render(), null, this.log);
      if (!node) return;
      if (i > 0 && it.separator) this.right.append(h("div", { class: "rlc-head-sep" }));
      this.right.append(node);
    });
    if (this.menuItems.size) {
      const av = this.avatarUrl ? safe(() => this.avatarUrl(), null) : null;
      let badge = null;
      for (const b of [...this.avatarBadges.values()].sort(byOrder)) {
        const r = safe(() => b.render(), null, this.log);
        if (r && r.text) {
          badge = r;
          break;
        }
      }
      const tone = badge && /^[a-z]+$/.test(String(badge.tone || "")) ? badge.tone : "info";
      this.right.append(
        h(
          "button",
          {
            class: ["rlc-avatar", badge && "badged", badge && "tone-" + tone],
            "data-focus-key": "avatar",
            title: badge && badge.title ? `${badge.title} · ${t("core.menu")}` : t("core.menu"),
            style: av ? { backgroundImage: `url("${av}")` } : null,
            onclick: (e) => {
              e.stopPropagation();
              this.toggleMenu();
            },
          },
          av ? null : icon("user", 22),
          badge ? h("span", { class: "rlc-avatar-badge" }, String(badge.text).slice(0, 8)) : null
        )
      );
    }

    clear(this.tabsBar);
    for (const tab of tabs) {
      const badge = tab.badge ? safe(() => tab.badge(), 0) : 0;
      this.tabsBar.append(
        h(
          "button",
          { class: ["rlc-tab", active && active.id === tab.id && "active"], "data-focus-key": "tab/" + tab.id, onclick: () => this.select(tab.id) },
          t(tab.title),
          badgeEl(badge)
        )
      );
    }
    this.badgeSig = this.badgeSignature();
  }

  /** a tab's badge now: a number, "dot" (something new without a count) or 0 */
  tabBadge(/** @type {any} */ tab) {
    let b = tab && tab.badge ? safe(() => tab.badge(), 0) : 0;
    // a replacing tab without a badge of its own shows the badge of what it replaces
    if (!b && tab && !tab.badge) {
      for (const id of replacedIds(tab)) {
        const old = this.tabs.get(id);
        const x = old && old.badge ? safe(() => old.badge(), 0) : 0;
        if (x) {
          b = x;
          break;
        }
      }
    }
    return b === "dot" || (typeof b === "number" && b > 0) ? b : 0;
  }

  /** a section's badge: the sum of its tabs, or a dot when one only has a dot */
  sectionBadge(/** @type {string} */ id) {
    let n = 0;
    let dot = false;
    for (const tab of this.tabsOf(id)) {
      const b = this.tabBadge(tab);
      if (b === "dot") dot = true;
      else n += b;
    }
    return n || (dot ? "dot" : 0);
  }

  badgeSignature() {
    return this.visibleSections()
      .map((s) => s.id + ":" + this.tabsOf(s.id).map((t) => this.tabBadge(t)).join(","))
      .join("|");
  }

  /** badges change without the page changing (a new mail, a mention): redraw the header when they do */
  watchBadges() {
    if (this.badgeTimer) return;
    this.badgeTimer = setInterval(() => {
      if (!this.root || this.chromeEl.classList.contains("hidden")) return;
      const sig = safe(() => this.badgeSignature(), "", this.log);
      if (sig !== this.badgeSig) this.update();
    }, 1500);
  }

  // ---------------------------------------------------------------- avatar menu

  toggleMenu() {
    if (this.dropdown.classList.contains("hidden")) this.openMenu();
    else this.closeMenu();
  }

  openMenu() {
    clear(this.dropdown);
    let lastDanger = false;
    for (const it of [...this.menuItems.values()].sort(byOrder)) {
      if (safe(() => (it.visible ? !it.visible() : false), false)) continue;
      if (it.danger && !lastDanger && this.dropdown.firstChild) this.dropdown.append(h("div", { class: "rlc-dd-sep" }));
      lastDanger = !!it.danger;
      this.dropdown.append(
        h(
          "button",
          {
            class: ["rlc-dd-item", it.danger && "danger"],
            onclick: () => {
              this.closeMenu();
              safe(() => it.run(), null, this.log);
            },
          },
          icon(it.icon || "chevron", 18),
          this.t(it.title)
        )
      );
    }
    this.dropdown.classList.remove("hidden");
    const first = this.dropdown.querySelector("button");
    if (first) first.focus();
    this.emitChange();
  }

  closeMenu() {
    if (this.dropdown.classList.contains("hidden") && this.quick.classList.contains("hidden") && !this.pickerOpen) return false;
    this.dropdown.classList.add("hidden");
    this.quick.classList.add("hidden");
    const sel = this.pickerOpen ? this.pickerFor : null;
    this.picker.classList.add("hidden");
    this.pickerFor = null;
    this.emitChange();
    if (sel && sel.isConnected && this.onPickerClosed) safe(() => this.onPickerClosed(sel), null);
    return true;
  }

  get menuOpen() {
    return !this.dropdown.classList.contains("hidden") || this.quickOpen || this.pickerOpen;
  }

  get pickerOpen() {
    return !this.picker.classList.contains("hidden");
  }

  /**
   * A <select> of the game or a page, as a list: up/down picks, ✕ takes it, ○ closes.
   * Returns the button to select first.
   * @param {HTMLSelectElement} select
   */
  openPicker(select) {
    if (!select || !select.options || !select.options.length) return null;
    this.dropdown.classList.add("hidden");
    this.quick.classList.add("hidden");
    clear(this.picker);
    const r = select.getBoundingClientRect();
    const list = h("div", { class: "rlc-picker-list" });
    let current = null;
    [...select.options].forEach((o, i) => {
      if (o.hidden) return;
      const on = i === select.selectedIndex;
      const b = h(
        "button",
        {
          class: ["rlc-picker-item", on && "active"],
          disabled: o.disabled || null,
          "data-focus-key": "pick/" + i,
          onclick: () => {
            if (select.selectedIndex !== i) {
              select.selectedIndex = i;
              select.dispatchEvent(new Event("input", { bubbles: true }));
              select.dispatchEvent(new Event("change", { bubbles: true }));
            }
            this.closeMenu();
          },
        },
        h("span", null, o.textContent.trim()),
        on ? icon("check", 16) : null
      );
      if (on) current = b;
      list.append(b);
    });
    // below the box when there is room, else above; never off screen
    const width = Math.max(220, Math.round(r.width));
    const room = window.innerHeight - r.bottom - 70;
    // wider than the field: a field on the right side opens its list to the left, so it ends with the field
    const x = width > r.width && r.left > window.innerWidth / 2 ? r.right - width : r.left;
    const style = { left: Math.max(12, Math.min(window.innerWidth - width - 12, Math.round(x))) + "px", width: width + "px" };
    if (room > 240 || room > r.top - 20) {
      style.top = Math.round(r.bottom + 6) + "px";
      style.maxHeight = Math.max(160, room) + "px";
    } else {
      style.bottom = Math.round(window.innerHeight - r.top + 6) + "px";
      style.maxHeight = Math.max(160, r.top - 20) + "px";
    }
    Object.assign(list.style, style);
    this.picker.append(list);
    this.pickerFor = select;
    this.picker.classList.remove("hidden");
    this.emitChange();
    const first = current || list.querySelector("button:not([disabled])");
    if (first) first.scrollIntoView({ block: "nearest" });
    return first;
  }

  get quickOpen() {
    return !this.quick.classList.contains("hidden");
  }

  /** the element that holds the open menu */
  get menuEl() {
    if (this.pickerOpen) return this.picker;
    return this.quickOpen ? this.quick : this.dropdown;
  }

  // ---------------------------------------------------------------- quick navigation (hold L2)

  /** true when it opened (only with sections to go to, i.e. in a career) */
  openQuick() {
    const sections = this.visibleSections();
    if (!sections.length || !this.chrome) return false;
    this.dropdown.classList.add("hidden");
    const t = this.t;
    const cur = this.activeTab();
    clear(this.quickTitle);
    this.quickTitle.append(h("b", null, t("quick.title")), h("span", null, t("quick.sub")));
    clear(this.quickKey);
    this.quickKey.append(...keys(this.mode, "tabs").slice(0, 1));
    clear(this.quickList);
    let focusEl = null;
    for (const s of sections) {
      const tabs = this.tabsOf(s.id);
      this.quickList.append(h("div", { class: "rlc-quick-sec" }, icon(s.icon, 16), t(s.title)));
      for (const tab of tabs) {
        const badge = this.tabBadge(tab);
        const on = cur && cur.id === tab.id;
        const b = h(
          "button",
          {
            class: ["rlc-quick-item", on && "active"],
            "data-focus-key": "quick/" + tab.id,
            onclick: () => {
              this.closeMenu();
              if (this.overlay && this.onLeaveOverlay) safe(() => this.onLeaveOverlay(), null);
              this.select(tab.id);
            },
          },
          h("span", { class: "name" }, t(tabs.length > 1 ? tab.title : s.title)),
          badgeEl(badge)
        );
        if (on) focusEl = b;
        this.quickList.append(b);
      }
    }
    this.quick.classList.remove("hidden");
    this.emitChange();
    return focusEl || this.quickList.querySelector("button");
  }

  // ---------------------------------------------------------------- hints

  /** @param {{ action: string, label: any }[]} list */
  setHints(list, left) {
    this.hintList = list;
    this.hintLeft = left;
    this.drawHints();
  }

  /**
   * Hints that depend on what is on screen, for example "□ Load" on the game's save list.
   * @param {string} source who owns the list (replaces that source's earlier list)
   * @param {{ action: "aux"|"aux2", label: any, key?: string, run: Function }[]} list
   */
  setContextHints(source, list) {
    if (list && list.length) this.contextHints.set(source, list);
    else this.contextHints.delete(source);
    this.drawHints();
  }

  /** runs a context hint bound to aux/aux2; true when one did */
  runContextHint(action) {
    for (const list of this.contextHints.values()) {
      const hint = list.find((x) => x.action === action);
      if (hint) {
        safe(() => hint.run(), null);
        return true;
      }
    }
    return false;
  }

  setInputMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.update();
    this.drawHints();
  }

  drawHints() {
    if (!this.hintsEl) return;
    clear(this.hintsEl);
    this.hintsEl.append(h("div", { class: "left" }, ...keys(this.mode, "move"), this.t(this.mode === "keyboard" ? "hint.moveKeys" : "hint.move")));
    const context = [...this.contextHints.values()].flat();
    for (const hint of context) {
      const glyphs = this.mode === "keyboard" && hint.key ? [h("span", { class: "rlc-key" }, hint.key)] : keys(this.mode, hint.action);
      this.hintsEl.append(h("button", { class: "rlc-hint context", tabindex: "-1", onclick: () => safe(() => hint.run(), null) }, ...glyphs, this.t(hint.label)));
    }
    for (const hint of this.hintList) {
      this.hintsEl.append(
        h(
          "button",
          { class: "rlc-hint", tabindex: "-1", onclick: () => this.onHint && this.onHint(hint.action) },
          ...keys(this.mode, hint.action),
          this.t(hint.label)
        )
      );
    }
  }

  // ---------------------------------------------------------------- misc

  get t() {
    return this.i18n.t;
  }

  /** what a page's render(el, api) gets as api: id = the tab id */
  pageApi(id) {
    return { id, h, icon, t: this.i18n.t, refresh: () => this.refresh(), toast: (m, k) => this.toast(m, k), close: () => this.closePage(), select: (id) => this.select(id) };
  }

  toast(message, kind) {
    const el = h("div", { class: ["rlc-toast", kind] }, message);
    this.toasts.append(el);
    setTimeout(() => el.remove(), kind === "error" ? 6000 : 3200);
  }

  emitChange() {
    for (const fn of this.listeners) safe(() => fn(), null);
  }
}

// --------------------------------------------------------------------------------------------

const GLYPHS = {
  ps: {
    confirm: [["✕", "round ps-cross"]],
    back: [["○", "round ps-circle"]],
    aux: [["□", "round ps-square"]],
    aux2: [["△", "round ps-triangle"]],
    sections: [["L1"], ["R1"]],
    tabs: [["L2"], ["R2"]],
    menu: [["≡", "round"]],
    move: [["@stick"], ["@dpad"]],
  },
  xbox: {
    confirm: [["A", "round xb-a"]],
    back: [["B", "round xb-b"]],
    aux: [["X", "round xb-x"]],
    aux2: [["Y", "round xb-y"]],
    sections: [["LB"], ["RB"]],
    tabs: [["LT"], ["RT"]],
    menu: [["≡", "round"]],
    move: [["@stick"], ["@dpad"]],
  },
  keyboard: {
    confirm: [["Enter"]],
    back: [["Esc"]],
    aux: [["Space"]],
    aux2: [["Tab"]],
    sections: [["Q"], ["E"]],
    tabs: [["1"], ["3"]],
    menu: [["F10"]],
    move: [["←"], ["↑"], ["↓"], ["→"]],
  },
};

/** the gold badge on a section, a tab or a quick-list entry */
function badgeEl(/** @type {any} */ b) {
  if (!b) return null;
  if (b === "dot") return h("span", { class: "badge dot" });
  return h("span", { class: "badge" }, b > 99 ? "99+" : String(b));
}

function keys(mode, action) {
  const set = GLYPHS[mode] || GLYPHS.keyboard;
  return (set[action] || [["?"]]).map(([label, cls]) => (label[0] === "@" ? pictureKey(label.slice(1)) : h("span", { class: ["rlc-key", cls] }, label)));
}

/* drawn controls: the left stick (a thumbstick seen from above, "L" on the cap) and the d-pad */
const PICTURES = {
  stick:
    '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
    '<circle cx="16" cy="16" r="15" fill="rgba(20,23,29,.82)" stroke="rgba(255,255,255,.22)" stroke-width="1"/>' +
    '<circle cx="16" cy="16" r="12.2" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="1"/>' +
    '<circle cx="16" cy="16.8" r="10" fill="rgba(0,0,0,.45)"/>' +
    '<circle cx="16" cy="15.6" r="9.6" fill="#2b3039" stroke="rgba(255,255,255,.38)" stroke-width="1.1"/>' +
    '<circle cx="16" cy="15.6" r="6.8" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1"/>' +
    '<text x="16" y="19.4" text-anchor="middle" font-size="10.5" font-weight="800" fill="#f3f3f5" font-family="Bahnschrift, Segoe UI, sans-serif">L</text>' +
    "</svg>",
  dpad:
    '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
    '<circle cx="16" cy="16" r="15" fill="rgba(20,23,29,.82)" stroke="rgba(255,255,255,.22)" stroke-width="1"/>' +
    '<path d="M12.6 5.5h6.8a.9.9 0 0 1 .9.9v5.3h5.3a.9.9 0 0 1 .9.9v6.8a.9.9 0 0 1-.9.9h-5.3v5.3a.9.9 0 0 1-.9.9h-6.8a.9.9 0 0 1-.9-.9v-5.3H6.4a.9.9 0 0 1-.9-.9v-6.8a.9.9 0 0 1 .9-.9h5.3V6.4a.9.9 0 0 1 .9-.9z" fill="#2b3039" stroke="rgba(255,255,255,.38)" stroke-width="1"/>' +
    '<path d="M16 7.6l2 2.6h-4zM16 24.4l2-2.6h-4zM7.6 16l2.6-2v4zM24.4 16l-2.6-2v4z" fill="rgba(243,243,245,.75)"/>' +
    "</svg>",
};

function pictureKey(name) {
  const el = h("span", { class: "rlc-key picture" });
  el.innerHTML = PICTURES[name] || "";
  return el;
}

function makeHost(id, z) {
  const old = document.getElementById(id);
  if (old) old.remove();
  const host = document.createElement("div");
  host.id = id;
  host.style.cssText = `position:fixed;inset:0;z-index:${z};pointer-events:none;`;
  document.documentElement.appendChild(host);
  return host;
}

function need(def, key) {
  if (!def || typeof def[key] !== "string" || !def[key]) throw new Error(`"${key}" is required`);
}

/** the ids a tab replaces (its `replaces`: one id or a list) */
function replacedIds(/** @type {any} */ t) {
  const r = t && t.replaces;
  return Array.isArray(r) ? r.map(String) : r ? [String(r)] : [];
}

function byOrder(a, b) {
  return a.order - b.order || String(a.id).localeCompare(String(b.id));
}

function safe(fn, fallback, log) {
  try {
    return fn();
  } catch (e) {
    if (log) log.error(e);
    return fallback;
  }
}

/** the plain labels of a button, e.g. ["L1", "R1"] (for keys drawn in the game's own screens) */
function keyLabels(mode, action) {
  const set = GLYPHS[mode] || GLYPHS.keyboard;
  return (set[action] || []).map(([label]) => label);
}

module.exports = { Shell, GLYPHS, keyLabels };
