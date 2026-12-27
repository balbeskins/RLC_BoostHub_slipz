"use strict";

/**
 * The browser: Y, YouTube, Twitch and Boostcord as four tabs of one window, over the menu inside Rocket League and
 * over the hub's own window. A tab is made when it is first looked at and stays as it was left (its page, its place in
 * the list, what stands in a field), hidden with content-visibility so that it costs nothing meanwhile.
 *
 * The pages are the real ones: YouTube and Twitch come from the social hub (creator-hub: mount), the chats from social
 * (boostcord.js), and Y is the game's own Y window, framed by the browser: it lies in the game's part of the page, so
 * while its tab is open the browser steps out of the way of keys and controller and only keeps its bars.
 *
 * Keys: Alt+B opens and closes, L1/R1 (1/3, Q/E) the tabs, B / Esc one page back, on a tab's first page out of the browser.
 */
module.exports = function activate(ctx) {
  const A = ctx.browserAddress || (typeof require === "function" ? require("./address") : null);
  const B = ctx.browserBoostcord || (typeof require === "function" ? require("./boostcord") : null);
  if (!A || !B || typeof RLC === "undefined") return;
  // past the look of the menu inside Rocket League (ctx.ui.addStyle dresses every colour in it): the sites keep theirs
  for (const at of [RLC.shell, RLC.shell.overlays]) at.addStyle(ctx.browserStyle || (typeof require === "function" ? require("./style") : ""));
  const { h } = ctx.dom;
  const L = (de, en) => ({ de, en });
  const t = ctx.t;
  const de = document.documentElement;
  const ingame = de.classList.contains("rlc-ingame");
  const overlays = () => RLC.shell.overlays;
  const hub = () => RLC.creatorHub || null;
  const g = ctx.game;
  const safe = (fn, d) => {
    try {
      const v = fn();
      return v == null ? d : v;
    } catch (e) {
      ctx.log.warn("browser:", e);
      return d;
    }
  };

  /** @type {any} the open window: { ov, el, parked, tab, tabs, back } */
  let win = null;
  /** what outlives the window: every tab with its page and its way back */
  /** @type {Map<string, any>} */ const tabs = new Map();
  let last = "y";

  const me = () => {
    const c = (g.snapshot() || {}).career || {};
    const p = (c.players || []).find((/** @type {any} */ x) => x && x.id === c.userPlayerId) || (c.teams || []).find((/** @type {any} */ x) => x && x.id === c.userTeamId) || {};
    return { handle: p.name || "" };
  };
  const inCareer = () => !!(g.snapshot() || {}).career;

  // ------------------------------------------------------------------ the tabs

  const yWindow = () => /** @type {HTMLElement | null} */ (document.querySelector("#office-root .office-window.ow-x, #office-root .xs"));
  /** the page Y shows, from its own rail */
  const yPage = () => {
    const on = document.querySelector("#office-root .xs-nav.on[data-view]");
    const v = on && on.getAttribute("data-view");
    return v === "notifications" || v === "profile" ? v : "home";
  };

  const MAKE = {
    y: () => {
      const el = h("div", { class: "bb-view y" });
      return {
        el,
        first: { page: "home" },
        show(at, fresh) {
          if (yWindow() && !fresh) return;
          ctx.events.emit("y-social:open", { where: at.page === "notifications" ? "notifications" : "home" });
          // a career without that plugin: the game's window the game's way
          if (!yWindow()) safe(() => (g.set("xView", "home"), g.set("officeOpen", false), g.set("bigList", "x"), g.set("windowJustOpened", true), g.render()), null);
          if (!yWindow()) el.replaceChildren(none("chat", L("Y ist in dieser Karriere nicht da", "Y is not there in this career")));
        },
        unread: () => (hub() ? hub().newsCount("y") : 0),
      };
    },
    youtube: () => channel("youtube", { page: "" }, (at) => (at.page ? [at.page, at.params] : ["channel", { id: "youtube" }])),
    twitch: () => channel("twitch", { page: hub() && hub().live && hub().live() ? "stream" : "" }, (at) => (at.page ? [at.page, at.params] : ["channel", { id: "twitch" }])),
    discord: () => {
      const el = h("div", { class: "bb-view discord" });
      const drawDiscord = () => {
        const road = typeof RLC !== "undefined" ? RLC.road : null;
        if (!road || typeof road.renderDiscord !== "function") {
          el.replaceChildren(none("chat", L("Discord ist in Road to Pro verfügbar", "Discord is available in Road to Pro")));
          return;
        }
        if (!road.scene()) {
          el.replaceChildren(none("chat", L("Discord wird geladen …", "Loading Discord…")));
          if (typeof road.loadView === "function") road.loadView().then(() => { if (win && win.tab === "discord") drawDiscord(); });
          return;
        }
        const node = safe(() => road.renderDiscord(road.view), null);
        if (node) el.replaceChildren(node);
        else el.replaceChildren(none("chat", L("Discord ist in dieser Karriere nicht aktiv", "Discord is not active in this career")));
      };
      return {
        el,
        first: { page: "" },
        show: () => drawDiscord(),
        tick: () => drawDiscord(),
        unread: () => Number(safe(() => (RLC.road && RLC.road.scene && RLC.road.scene() && RLC.road.computeBadges ? RLC.road.computeBadges(RLC.road.scene()).total : 0), 0)) || 0,
      };
    },
    chats: () => {
      const bc = B.createBoostcord(ctx, { onGo: (page, params) => go({ page, params }) });
      return { el: h("div", { class: "bb-view chats boostcord" }, bc.root), first: { page: "" }, show: (at) => bc.show(at.page, at.params), unread: () => (RLC.social ? RLC.social.unread() + RLC.social.open() : 0), find: bc.find, bc, tick: () => bc.load() };
    },
  };
  function channel(id, first, pageOf) {
    const body = h("div", { class: "bb-page" });
    const el = h("div", { class: "bb-view " + id }, body);
    const m = hub() ? hub().mount(body, (page, params) => (page === "back" ? step(-1) : go({ page: page === "channel" && params && params.id === id ? "" : page, params }))) : null;
    const words = id === "youtube" ? L("YouTube ist gerade nicht da", "YouTube is not there right now") : L("Twitch ist gerade nicht da", "Twitch is not there right now");
    return {
      el,
      first,
      async show(at) {
        if (!m) return body.replaceChildren(none("play", words));
        el.scrollTop = 0;
        const [page, params] = pageOf(at);
        await m.show(page, params);
        hub().markSeen(id);
        if (win && win.tab === id) (drawBars(), focusIn(true));
      },
      late: true,
      use: () => m && m.use(),
      leave: () => m && m.leave(),
      unread: () => (hub() ? hub().newsCount(id) : 0),
      find: (words2) => {
        const tiles = [...body.querySelectorAll(".shb-vid")];
        const hit = tiles.find((x) => (x.textContent || "").toLowerCase().includes(String(words2).toLowerCase()));
        const key = hit && /video\/(\d+)$/.exec(hit.getAttribute("data-focus-key") || "");
        return key ? { page: "video", params: { id: Number(key[1]) } } : null;
      },
    };
  }
  const none = (icon, title) => ctx.ui.kit.empty({ icon, title });
  function tabNow(id) {
    let x = tabs.get(id);
    if (!x) {
      x = MAKE[/** @type {keyof typeof MAKE} */ (id)]();
      x.trail = A.trail(x.first);
      tabs.set(id, x);
    }
    return x;
  }

  // ------------------------------------------------------------------ the bars

  const strip = h("div", { class: "bb-strip", role: "tablist" });
  const bar = h("div", { class: "bb-bar" });
  let typed = false;
  const url = h("input", {
    class: "bb-url", type: "text", spellcheck: "false", maxlength: 120, "aria-label": t(L("Adresse", "Address")), "data-focus-key": "bb/url",
    onfocus: () => url.select(),
    oninput: () => (typed = true),
    onblur: () => ((typed = false), drawBars()),
    onkeydown: (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      typed = false;
      visit(url.value);
      url.blur();
    },
  });
  const views = h("div", { class: "bb-views" });
  const frame = h("div", { class: "bb-win", role: "dialog", "aria-label": "Browser" }, strip, bar, views);

  const keysOf = (a) => (RLC.ingame && RLC.ingame.keys ? safe(() => RLC.ingame.keys(a), []) : []);
  function drawBars() {
    if (!win) return;
    const at = tabNow(win.tab).trail.now();
    const page = win.tab === "y" && yWindow() ? yPage() : at.page;
    const sig = JSON.stringify([win.tab, A.TABS.map((x) => count(x.id)), RLC.shell.mode]);
    if (strip.dataset.sig !== sig) {
      strip.dataset.sig = sig;
      const [l, r] = keysOf("pages");
      ctx.dom.keepFocus(strip, () =>
        strip.replaceChildren(
          l || "",
          ...A.TABS.map((x) => {
            const n = count(x.id);
            return h("button", { class: ["bb-tab", x.id === win.tab && "on"], role: "tab", "aria-selected": String(x.id === win.tab), "data-focus-key": "bb/tab/" + x.id, onclick: () => open(x.id) }, h("span", { class: "bb-fav " + x.id, "aria-hidden": "true" }), h("span", null, x.name), n ? h("em", { class: "bb-badge" }, n > 99 ? "99+" : String(n)) : null);
          }),
          r || "",
          h("i", { class: "bb-gap" }),
          h("button", { class: "bb-x", "data-focus-key": "bb/close", title: t(L("Schliessen", "Close")), "aria-label": t(L("Browser schliessen", "Close the browser")), onclick: close }, ctx.icon("close", 20))
        )
      );
    }
    const tr = tabNow(win.tab).trail;
    const nav = (id, icon, label, off, run) => h("button", { class: "bb-nav", "data-focus-key": "bb/" + id, disabled: off || null, title: t(label), "aria-label": t(label), onclick: run }, ctx.icon(icon, 20));
    const forward = nav("forward", "chevron", L("Vor", "Forward"), !tr.canForward(), () => step(1));
    const sig2 = JSON.stringify([tr.canBack(), tr.canForward()]);
    if (bar.dataset.sig !== sig2) {
      bar.dataset.sig = sig2;
      const had = bar.contains(url) && url === (/** @type {any} */ (url.getRootNode()).activeElement);
      if (!had) bar.replaceChildren(nav("back", "back", L("Zurück", "Back"), !tr.canBack(), () => step(-1)), forward, nav("reload", "refresh", L("Neu laden", "Reload"), false, reload), h("label", { class: "bb-omni" }, h("span", { class: "bb-lock", "aria-hidden": "true" }), url));
      else bar.dataset.sig = "";
    }
    if (!typed) url.value = A.urlOf({ tab: win.tab, page, params: at.params }, me());
  }
  const count = (id) => Number(safe(() => (tabs.get(id) ? tabs.get(id).unread() : id === "chats" ? (RLC.social ? RLC.social.unread() + RLC.social.open() : 0) : id === "discord" ? (RLC.road && RLC.road.scene && RLC.road.scene() && RLC.road.computeBadges ? RLC.road.computeBadges(RLC.road.scene()).total : 0) : hub() ? hub().newsCount(id) : 0), 0)) || 0;
  const total = () => A.TABS.reduce((n, x) => n + count(x.id), 0);

  // ------------------------------------------------------------------ going somewhere

  /** the selection into the page; again: the page has only now come, and it stands on the bars @param {boolean} [again] */
  function focusIn(again) {
    if (!win || win.parked) return;
    if (ctx.input && ctx.input.pointer) return;
    requestAnimationFrame(() => {
      const view = tabNow(win ? win.tab : "y").el;
      const cur = ctx.focus.current;
      if (!win || win.parked || (cur && cur.isConnected && (view.contains(cur) || (!again && bar.contains(cur))))) return;
      const el = view.querySelector("[data-focus-default], button:not(:disabled), [tabindex='0']") || strip.querySelector(".bb-tab.on");
      if (el) ctx.focus.mark(el, true, true);
    });
  }
  function draw(fresh) {
    const x = tabNow(win.tab);
    for (const [id, y] of tabs) {
      if (!y.el.isConnected) views.append(y.el);
      y.el.classList.toggle("on", id === win.tab);
      y.el.inert = id !== win.tab;
    }
    park(win.tab === "y" && !!yWindow());
    if (x.use) x.use();
    if (fresh || !x.shown) {
      x.shown = true;
      x.show(x.trail.now(), fresh === "reload");
    } else if (x.tick) x.tick();
    else if (win.tab === "y" && !yWindow()) x.show(x.trail.now(), true);
    // (without Y in this career its tab has nothing of the game's: keys and controller stay here)
    if (win) park(win.tab === "y" && !!yWindow());
    drawBars();
    focusIn();
  }
  /** a page of the open tab */
  function go(to) {
    const x = tabNow(win ? win.tab : last);
    if (x.trail.go({ page: to.page || "", params: to.params || {} }) && win) draw(true);
  }
  function step(n) {
    const x = tabNow(win.tab);
    if (n < 0 ? x.trail.back() : x.trail.forward()) return draw(true), true;
    return false;
  }
  const reload = () => draw("reload");
  function visit(text) {
    const to = A.parse(text, win.tab);
    if (!to) return drawBars();
    if (to.tab !== win.tab) open(to.tab);
    const x = tabNow(to.tab);
    if (to.tab === "y") {
      if (to.page && yWindow()) press("x-go", { "data-view": to.page });
      return drawBars();
    }
    const hit = to.find && x.find ? x.find(to.find) : null;
    if (to.find && !hit) return ctx.ui.toast(t(L("«{q}» nicht gefunden", "\"{q}\" was not found"), { q: to.find }), "info"), drawBars();
    go(hit || to);
    drawBars();
  }
  function press(action, attrs) {
    const b = h("button", { type: "button", hidden: true, "data-action": action, ...attrs });
    (document.querySelector("#office-root .xs") || document.body).append(b);
    b.click();
    b.remove();
  }

  // ------------------------------------------------------------------ the window

  /** Y belongs to the game's part of the page: the browser's own layer lets keys and controller through to it */
  function park(on) {
    if (!win) return;
    const stack = overlays().stack;
    const i = stack.findIndex((/** @type {any} */ x) => x.el === win.el);
    if (on && i >= 0) (win.entry = stack[i]), stack.splice(i, 1);
    if (!on && i < 0 && win.entry) stack.unshift(win.entry);
    win.parked = on;
    win.el.classList.toggle("y", on);
    de.classList.toggle("bb-y", on);
  }
  const back = h("div", { id: "bb-back", "aria-hidden": "true" });
  document.body.append(back);

  /** a window of the game is open (a series being simulated, the report after a match, a contract): Y takes the same
   *  place in the game, and what stood there would be gone */
  const gameWindow = () => {
    const big = safe(() => (g.has("bigList") ? g.get("bigList") : null), null);
    return (!!big && big !== "x") || !!safe(() => (g.has("officeOpen") ? g.get("officeOpen") : false), false) || !!document.querySelector("#modal-root > *");
  };
  /** the page that is open when something inside the browser leads somewhere else: the browser goes, and stays away */
  function followed(was) {
    if (!win || win.tab !== was.tab) return;
    // (Y stays open behind the other tabs once it was looked at: only what this click opened counts)
    if (!was.y && yWindow()) return open("y");
    if (navNow() === was.seq && (was.game || !gameWindow())) return;
    win.was = null;
    close();
  }
  const navNow = () => (typeof ctx.ui.navSeq === "function" ? ctx.ui.navSeq() : 0);
  views.addEventListener("click", () => {
    if (!win || win.tab === "y") return;
    const was = { tab: win.tab, seq: navNow(), y: !!yWindow(), game: gameWindow() };
    for (const ms of [0, 250]) setTimeout(() => followed(was), ms);
  }, true);

  function open(id) {
    if (id === "boostcord") id = "chats";
    if (!win && gameWindow()) return ctx.ui.toast(L("Schliesse zuerst das offene Fenster", "Close the open window first"), "info");
    if (!inCareer()) return ctx.ui.toast(L("Öffne zuerst eine Karriere", "Open a career first"), "info");
    const to = id || last;
    if (!win) {
      const tab = RLC.shell.activeTab && RLC.shell.activeTab();
      const ov = ctx.ui.overlay({ kind: "full", className: "bb-ov", dismiss: true, render: (body) => body.append(frame), onClose: gone });
      const el = /** @type {HTMLElement} */ (frame.closest(".rlc-ov"));
      win = { ov, el, tab: to, was: tab ? tab.id : null, page: RLC.shell.page, parked: false, entry: null };
      de.classList.add("bb-open");
      de.classList.toggle("bb-flat", ctx.settings.get("blur") === false);
      win.timer = setInterval(pulse, 2500);
    }
    win.tab = last = to;
    draw(false);
    if (typeof ctx.ui.update === "function") ctx.ui.update();
  }
  /** what is new meanwhile; Y closed by its own way out ends the browser too */
  function pulse() {
    if (!win) return;
    if (win.tab === "chats") tabNow("chats").tick();
    drawBars();
  }
  function closeY() {
    if (yWindow()) safe(() => (g.set("bigList", null), g.set("xReply", null), g.render()), null);
  }
  function gone() {
    const w = win;
    if (!w) return;
    win = null;
    clearInterval(w.timer);
    de.classList.remove("bb-open", "bb-y", "bb-flat");
    for (const x of tabs.values()) if (x.leave) x.leave();
    // the pages stay as they are, but nothing of them goes on meanwhile (a stream asks for its chat every few seconds)
    for (const id of ["youtube", "twitch", "y"]) if (tabs.has(id)) tabs.get(id).shown = false;
    closeY();
    // Y left the page that was open behind it: back to that one
    if (w.was && RLC.shell.tabs.has(w.was) && (RLC.shell.activeTab() || {}).id !== w.was) safe(() => RLC.shell.select(w.was), null);
    if (typeof ctx.ui.update === "function") ctx.ui.update();
  }
  function close() {
    if (!win) return;
    park(false);
    win.ov.close(null);
  }
  const toggle = () => (win ? close() : open());

  // the game drew its window anew or closed it (Esc in Y, the cross in Y)
  let seenY = false;
  try {
    ctx.hooks.after("hub:render", () => {
      if (!win || win.tab !== "y") return void (seenY = false);
      const here = !!yWindow();
      if (seenY && !here) return setTimeout(() => win && win.tab === "y" && !yWindow() && close(), 0);
      seenY = here;
      drawBars();
    });
  } catch (e) {
    ctx.log.warn("hub:render not found: the address bar follows Y every few seconds only");
  }

  // ------------------------------------------------------------------ keys and controller

  const nested = () => {
    const top = overlays().top();
    return !!top && (!win || top !== win.el);
  };
  RLC.ui.onAction(
    (/** @type {string} */ action, /** @type {string} */ source) => {
      if (!win || nested() || RLC.shell.pickerOpen || RLC.shell.sideOpen) return false;
      if (action === "quick") return true; // the quick list would open unseen behind the browser
      // the tabs: L1/R1, on the keyboard 1/3 and Q/E; while Y is open Q/E are its own (For you / Following)
      const turn = action === "prev" || action === "next" ? (win.parked && source === "keyboard" ? 0 : action === "next" ? 1 : -1) : source === "keyboard" ? (action === "nextTab" ? 1 : action === "prevTab" ? -1 : 0) : 0;
      if (turn) {
        const i = A.TABS.findIndex((x) => x.id === win.tab);
        open(A.TABS[(i + turn + A.TABS.length) % A.TABS.length].id);
        return true;
      }
      if (win.parked) return false; // Y hears the rest itself, its way out too
      if (action === "back") {
        if (!step(-1)) close();
        return true;
      }
      // the core moves the selection; no page behind the browser hears a button
      return "core";
    },
    { first: true }
  );
  let alt = false;
  window.addEventListener("keydown", (e) => {
    if (e.key === "Alt" || e.key === "AltGraph") alt = true;
    else if ((e.code === "KeyB" || /^[bBиИ]$/.test(e.key || "")) && (e.altKey || alt) && !e.ctrlKey && !e.repeat && ctx.settings.get("shortcut") !== false && inCareer() && !nested()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggle();
    }
  }, true);
  window.addEventListener("keyup", (e) => (e.key === "Alt" || e.key === "AltGraph") && (alt = false), true);
  window.addEventListener("blur", () => (alt = false));
  ctx.events.on("road:changed", () => { if (win && win.tab === "discord") tabNow("discord").tick(); });

  // another career: nothing of the last one stays in the tabs
  ctx.events.on("game:career-loaded", () => {
    close();
    for (const x of tabs.values()) (x.leave && x.leave(), x.el.remove());
    tabs.clear();
  });
  ctx.events.on("core:language", () => (strip.dataset.sig = bar.dataset.sig = ""));

  // ------------------------------------------------------------------ the ways in

  ctx.ui.addTab({
    id: "browser.open", section: "career", order: 45, ingame: false, title: L("Browser", "Browser"), subtitle: L("Y, YouTube, Twitch, Discord und Chats", "Y, YouTube, Twitch, Discord and Chats"),
    action: true, badge: () => count("discord") + count("chats"), isActive: () => false, remember: false, visible: () => inCareer(), activate: () => open(),
  });
  ctx.ui.addHeaderItem({
    id: "browser.open", order: 60,
    render: () => {
      if (!inCareer()) return null;
      const n = total();
      if (ingame) {
        return h(
          "button",
          { class: "ig-ib ig-ib-browser rlc-no-focus", tabindex: "-1", title: "Browser (Alt+B)", "aria-label": "Browser", onclick: () => open() },
          ctx.icon("globe", 18),
          h("span", { class: "ig-ib-lbl" }, "Browser"),
          h("kbd", { class: "ig-kbd" }, "Alt+B"),
          n ? h("em", null, n > 99 ? "99+" : String(n)) : null
        );
      }
      return h("button", { class: "bb-head", tabindex: "-1", title: "Browser (Alt+B)", "aria-label": "Browser", onclick: () => open() }, ctx.icon("globe", 18), n ? h("em", null, n > 99 ? "99+" : String(n)) : null);
    },
  });
  RLC.browser = { open, close, toggle, isOpen: () => !!win, unread: total };
};
