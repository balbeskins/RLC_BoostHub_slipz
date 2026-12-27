"use strict";

/**
 * The frame of the menu inside Rocket League: which screen is up, the slides between them, the way back with the
 * title, the panel from the left (hold L2) with every page, the friends from the right (R2), the key hints.
 *
 * A "front" screen (title, main menu, the career's menu) covers the page; everything else is a page of the core, of
 * a plugin or of the game, shown on glass under the frame's title.
 */
/**
 * The way back between pages: a button on one page that opens another (Leaderboard in Ranked, the headquarters in
 * Staff) leads back to it, not to the menu the other page stands in. Opened from a menu there is no such way.
 */
function createTrail() {
  /** @type {[string, string][]} */
  let list = [];
  const top = (/** @type {string} */ at) => {
    const x = list[list.length - 1];
    return x && x[1] === at ? x[0] : null;
  };
  return {
    /** @param {string|null} from the page the button is on; null: from a menu @param {string} to */
    go(from, to) {
      if (!from) list = [];
      else if (from !== to) list = [...list, /** @type {[string, string]} */ ([from, to])].slice(-12);
    },
    /** where Back leads from this page; null: to its menu */
    from: top,
    /** goes there */
    back(/** @type {string} */ at) {
      const to = top(at);
      list = to ? list.slice(0, -1) : [];
      return to;
    },
    clear: () => void (list = []),
  };
}

module.exports = function activate(ctx) {
  const ig = ctx.ig;
  if (!ig) return;
  const { h, L, t, $, safe, keys, hint, root } = ig;
  const shell = RLC.shell;
  const de = document.documentElement;

  /** front screens by id: { draw(el), back?(), action?(a), hints?(), sig?(), shot } */
  const screens = new Map();
  const state = { front: "", el: /** @type {any} */ (null), sig: "", page: "", from: /** @type {string|null} */ (null), drawer: false, window: false, level: "", tabWas: "", walked: "" };

  const scrim = h("div", { id: "ig-scrim" });
  document.body.prepend(scrim);
  const stage = h("div", { class: "ig-stage" });
  const right = h("div", { class: "ig-top g-glass" });
  const head = h("div", { class: "ig-frame-head" });
  const edge = h("button", { class: "ig-edge g-glass rlc-no-focus", tabindex: "-1", onclick: () => drawer(true) });
  const hints = h("div", { class: "ig-hints" });
  const panel = h("aside", { class: "ig-drawer" });
  const veil = h("div", { class: "ig-veil", onclick: () => drawer(false) });
  root.append(stage, head, right, edge, hints);
  // the panel lies over the pages and the game's dialogs, under the friends panel
  const over = h("div", { id: "ig-over" }, veil, panel);
  document.body.append(over);

  // ------------------------------------------------------------------ the groups of pages

  const GROUPS = [
    { id: "play", icon: "play", title: L("Spielen", "Play") },
    { id: "road-to-pro", icon: "target", title: L("Road to Pro", "Road to Pro"), sub: L("6Mans, Team, Cups, RLCS", "6Mans, team, cups, RLCS") },
    { id: "career", icon: "trophy", title: L("Karriere", "Career"), sub: L("Verein, Verträge, Leben", "Club, contracts, life") },
    { id: "team", icon: "users", title: L("Team & Kader", "Team & roster"), tag: true, sub: L("Kader, Transfers, Staff", "Squad, transfers, staff") },
    { id: "garage", icon: "car", title: L("Garage", "Garage"), sub: L("Dein Auto, dein Titel", "Your car, your title") },
    { id: "competitions", icon: "bracket", title: L("Wettbewerbe", "Competitions"), sub: L("Saison, Majors, Turniere", "Season, Majors, tournaments") },
    { id: "wealth", icon: "coin", title: L("Vermögen & Sponsoren", "Wealth & sponsors"), sub: L("Geld, Sponsoren, Lebensstil", "Money, sponsors, lifestyle") },
    { id: "stats", icon: "chart", title: L("Statistiken", "Stats"), sub: L("Rekorde, Preise, Archiv", "Records, awards, archive") },
  ];
  /** which group a section of the hub belongs to; an unknown one (a community plugin) is a group of its own */
  const HOME_OF = { ranked: "play", lifestyle: "wealth" };
  /** pages that belong somewhere else than the rest of their section */
  const PAGE_OF = { "ranked.boards": "stats", "club-business.main": "wealth" };
  /** pages moved strictly into the Browser (hidden from main/road-to-pro menus) */
  const BROWSER_ONLY = new Set(["creator-hub.hub", "browser.open", "hub.inbox", "road-to-pro.discord"]);
  /** pages of the hub that are a part of another page here: never listed, and whatever opens one lands on that part */
  const INSTEAD = { "tournaments.season": ["hub.season", "events"], "historical.season": ["hub.season", "events"] };
  /** one line per page, where the page has none of its own */
  const SUBS = {
    "club-offers.main": L("Angebote anderer Vereine", "Offers from other clubs"),
    "club-business.main": L("Sponsoren, Budget, Fans", "Sponsors, budget, fans"),
    "wellbeing.main": L("Form, Schlaf, Erholung", "Form, sleep, recovery"),
    "creator-hub.hub": L("Y, Videos und dein Stream", "Y, videos and your stream"),
    "browser.open": L("Y, YouTube, Twitch und Boostcord", "Y, YouTube, Twitch and Boostcord"),
    "creator-career.main": L("Szenen posten, Werbedeals", "Post scenes, brand deals"),
    "clips.main": L("Deine Tore als Video", "Your goals as videos"),
    "hub.inbox": L("Mails und Entscheidungen", "Mails and decisions"),
    "hub.objectives": L("Was der Vorstand erwartet", "What the board expects"),
    "hub.agency": L("Dein Vertrag und dein Agent", "Your contract and your agent"),
    "hub.squad": L("Aufstellung und Spieler", "Line-up and players"),
    "career-ui.training": L("Drills in Rocket League", "Drills in Rocket League"),
    "hub.transfers": L("Suchen, verhandeln, kaufen", "Search, negotiate, sign"),
    "profiles.moves": L("Wer wohin wechselt", "Who goes where"),
    "profiles.wiki": L("Spieler, Clubs und Coaches", "Players, clubs and coaches"),
    "staff.overview": L("Coach, Analyst, Manager", "Coach, analyst, manager"),
    "youth-academy.main": L("Talente von morgen", "Tomorrow's talents"),
    "car-presets.editor": L("Karosserie, Lack, Räder, Boost", "Body, paint, wheels, boost"),
    "titles.pick": L("Steht unter deinem Namen", "Shows below your name"),
    "clan-tag.garage": L("Vor deinem Namen im Spiel", "In front of your name in the game"),
    "hub.season": L("Kalender, Tabelle, Turnierbaum", "Calendar, table, bracket"),
    "ewc.view": L("Das grosse Sommerturnier", "The big summer event"),
    "tournaments.main": L("Cups und LANs, auch eigene", "Cups and LANs, your own too"),
    "road-to-pro.page": L("Was als Nächstes ansteht", "What comes next"),
    "road-to-pro.duo": L("Du und dein Freund", "You and your friend"),
    "road-to-pro.discord": L("Server, Nachrichten, Team-Chat", "Servers, messages, team chat"),
    "road-to-pro.sixmans": L("Zu sechst um deinen Rang", "Six players, one rank"),
    "road-to-pro.stack": L("Mitspieler, Tryouts, Abmachungen", "Teammates, tryouts, agreements"),
    "road-to-pro.cups": L("Vom offenen Cup bis zur RLCS", "From the open cup to the RLCS"),
    "road-to-pro.career": L("Ansehen, Angebote, Geld", "Standing, offers, money"),
    "ranked.play": L("1v1, 2v2 oder 3v3", "1v1, 2v2 or 3v3"),
    "ranked.boards": L("Die besten Spieler der Welt", "The best players in the world"),
    "stats.me": L("Deine Zahlen, Saison und Karriere", "Your numbers, season and career"),
    "career-history.main": L("Jede Saison, jeder Verein", "Every season, every club"),
    "archives.main": L("Alle Turniere und Sieger", "Every tournament and winner"),
    "awards.history": L("MVPs und Auszeichnungen", "MVPs and awards"),
    "records.main": L("Bestmarken der Karriere", "Best marks of the career"),
    "region-stats.main": L("Regionen im Vergleich", "Regions compared"),
    "core.settings": L("Spiel, Steuerung, Rocket League", "Game, controls, Rocket League"),
    "hub.setup": L("Rocket League, Bots und Ordner", "Rocket League, bots and folders"),
    "bot-tuning.presets": L("Wie deine Gegner spielen", "How your opponents play"),
    "core.plugins": L("Erweiterungen an und aus", "Extensions on and off"),
    "editor.main": L("Jeden Spieler, Club und ganze Regionen ändern", "Change every player, club and whole regions"),
    "core.system": L("Versionen und Protokoll", "Versions and log"),
    "addon-guide.main": L("Was BoostHub für deine Addons hat", "What BoostHub has for your add-ons"),
  };
  /** pages whose name only makes sense under their section */
  const NAMES = { "ranked.play": L("Ranked", "Ranked"), "ranked.boards": L("Bestenliste", "Leaderboard") };
  /** where and how a plugin's own page stands in this menu: the `ingame` of its tab (sdk/docs/ingame.md) @returns {any} */
  const wish = (x) => (x && x.ingame && typeof x.ingame === "object" ? x.ingame : {});
  const nameOf = (tab) => t(NAMES[/** @type {keyof typeof NAMES} */ (tab.id)] || wish(tab).title || tab.title);
  const subOf = (tab) => SUBS[/** @type {keyof typeof SUBS} */ (tab.id)] || wish(tab).sub || tab.subtitle || null; // the short one: it is one line in a button
  const groupOf = (section) => HOME_OF[/** @type {keyof typeof HOME_OF} */ (section)] || section;
  /** @returns {{ id: string, icon: string, title: any, sub?: any, tabs: any[] }[]} */
  function groups(withSettings) {
    const out = GROUPS.map((g) => ({ ...g, tabs: /** @type {any[]} */ ([]) }));
    for (const s of shell.visibleSections()) {
      if (s.id === "home" || (s.id === "settings" && !withSettings)) continue;
      for (const tab of shell.tabsOf(s.id)) {
        // a page of this menu that has nothing to show now (its plugin is off): not the hub's old one instead
        const own = screens.get("tab/" + tab.id);
        if (own && own.when && ig.career() && !safe(own.when, true)) continue;
        if (INSTEAD[/** @type {keyof typeof INSTEAD} */ (tab.id)]) continue;
        if (tab.ingame === false || BROWSER_ONLY.has(tab.id)) continue; // a plugin's page that is not for this menu or lives in Browser
        const id = PAGE_OF[/** @type {keyof typeof PAGE_OF} */ (tab.id)] || wish(tab).group || groupOf(s.id);
        if (id === "social") continue;
        let g = out.find((x) => x.id === id);
        if (!g) out.push((g = { id, icon: wish(s).icon || s.icon, title: wish(s).title || s.title, sub: wish(s).sub, place: wish(s).place, order: wish(s).order, tabs: [] }));
        // after the road is done the same section has another name
        if (id === "road-to-pro") g.title = s.title;
        g.tabs.push(tab);
      }
    }
    // training belongs to playing too
    const training = out.flatMap((g) => g.tabs).find((x) => x.id === "career-ui.training");
    if (training) out[0].tabs.push(training);
    // a plugin's group stands where it asks to (the menu's own are 10, 20, 30 ...), else after them
    return out
      .map((g, i) => ({ g, at: /** @type {any} */ (g).order || (i + 1) * 10 }))
      .sort((a, b) => a.at - b.at)
      .map((x) => x.g)
      .filter((g) => g.tabs.length || g.id === "play" || ig.entriesOf(g.id).length > 0);
  }
  /** does this group have a list of its own (more than one page, or an entry of a plugin)? one page opens at once */
  const listed = (g) => g.tabs.length > 1 || ig.entriesOf(g.id).length > 0;
  /** a page's badge, with the one of a page that is a part of it here */
  const tabBadge = (tab) => {
    let b = shell.tabBadge(tab);
    for (const [from, to] of Object.entries(INSTEAD)) {
      const x = to[0] === tab.id && shell.tabs.has(from) ? shell.tabBadge(shell.tabs.get(from)) : 0;
      if (x) b = b === "dot" || x === "dot" ? b || x : b + x;
    }
    return b;
  };
  const badgeOf = (tabs) => {
    let n = 0;
    let dot = false;
    for (const x of tabs) {
      const b = tabBadge(x);
      if (b === "dot") dot = true;
      else n += b;
    }
    return n || (dot ? "dot" : 0);
  };
  shell.standIn = (id) => {
    const s = screens.get("tab/" + id);
    return !!(s && s.alone && (!s.when || s.when()));
  };
  // The game draws its own screen anew with every change, also while this menu covers it, and measures it three times
  // for that (where lists stand, stripes, a slide): each one lays the whole hidden page out at once, up to 20 ms.
  // Covered, it gets the places from when it was covered, and the rest waits until it shows again.
  let places = null;
  let striped = true;
  const hidden = () => document.documentElement.classList.contains("ig-front");
  for (const [name, fn] of /** @type {[string, (next: any, ...a: any[]) => any][]} */ ([
    ["captureScroll", (next, ...a) => (hidden() ? places || (places = next(...a)) : ((places = null), next(...a)))],
    ["alignStripes", (next, ...a) => (hidden() ? void (striped = false) : next(...a))],
    ["playPanelSlide", (next, ...a) => (hidden() ? undefined : next(...a))],
  ])) safe(() => ctx.hooks.around("hub:" + name, fn), null);
  /** the game's screen shows again: what waited */
  const uncovered = () => {
    if (striped || hidden()) return;
    striped = true;
    const f = ctx.game.has("alignStripes") && ctx.game.get("alignStripes");
    if (typeof f === "function") safe(() => f(), null);
  };
  const trail = createTrail();
  /**
   * Another page comes: where Back leads from it. The page one was on is the last one drawn: a page of the hub that is
   * a part of another one here (INSTEAD) is never on screen, and Back to it would lead forward again.
   * @param {string} id @param {any} [menu] out of a menu, not by a button of a page
   */
  function walked(id, menu) {
    // (the settings keep a way back of their own, and the one of the page behind them stays as it is)
    const settled = (/** @type {string} */ x) => (shell.tabs.get(x) || { section: "" }).section === "settings";
    if (!settled(state.tabWas) && !settled(id)) trail.go(menu || !state.front.startsWith("tab/") ? null : state.tabWas || null, id);
    state.walked = id;
  }
  /** @param {string} id @param {string} [part] one of its parts to begin on @param {boolean} [menu] out of a menu, not by a button of a page */
  const openPage = (id, part, menu) => {
    const to = INSTEAD[/** @type {keyof typeof INSTEAD} */ (id)];
    if (to) [id, part] = to;
    if ((shell.tabs.get(id) || {}).action) return shell.select(id); // opens over the page that is there (the browser)
    walked(id, menu || state.drawer);
    drawer(false);
    ig.over = "";
    if (state.front.startsWith("home/")) state.level = state.front.slice(5);
    const a = shell.activeTab();
    const s = part && screens.get("tab/" + id);
    if (s && s.page) s.page.part = part;
    if (a && a.id === id && (!state.front || state.front === "tab/" + id)) return;
    shell.select(id);
    ctx.focus.unmark();
    sync();
  };

  // ------------------------------------------------------------------ what is on screen

  const dialog = () => !!(ctx.focus.findModal && ctx.focus.findModal()) || !!$("#modal-root > *, #office-root > *");
  /** the menu a page belongs to; one that stands in two of them (Training: Play and Team) to the one it was opened from */
  const menuOf = (/** @type {string} */ id) => {
    const has = groups(true).filter((x) => x.tabs.some((y) => y.id === id));
    return has.find((x) => x.id === state.level) || has[0];
  };
  /** the page on screen, for the title */
  function pageNow() {
    const tab = shell.activeTab();
    if (!tab) return ig.prePage ? ig.prePage() : { id: "", title: "", kicker: "" };
    const g = menuOf(tab.id);
    const own = shell.page && !tab.full && shell.head && shell.head.title.isConnected ? shell.head.title.textContent : "";
    const sub = shell.page && !tab.full && shell.head && shell.head.sub.isConnected ? shell.head.sub.textContent : "";
    return { id: tab.id, section: tab.section, group: g ? g.id : tab.section, title: own || (tab.pageTitle ? t(tab.pageTitle) : nameOf(tab)), kicker: g ? t(g.title) : t(L("Einstellungen", "Settings")), sub };
  }

  /** where the screen over everything was opened: it goes when that changes */
  const overAt = () => `${!!ig.career()}/${(shell.activeTab() || { id: "" }).id}`;
  ig.showOver = (id) => {
    drawer(false);
    state.overFrom = state.front;
    state.overAt = overAt();
    ig.over = id;
    ctx.focus.unmark();
    sync();
  };
  ig.leaveOver = () => {
    ig.over = "";
    ig.back = state.overFrom;
    ctx.focus.unmark();
    sync();
  };

  function sync() {
    const c = ig.career();
    const win = safe(dialog, false);
    if (!c && ig.level) ig.level("root"); // the next career starts at its first page, not where the last one was left
    // a mail or a card of the hub opened a page that is a part of another one here
    const moved = c && INSTEAD[/** @type {keyof typeof INSTEAD} */ ((shell.activeTab() || { id: "" }).id)];
    if (moved) return openPage(moved[0], moved[1]);
    let front = "";
    if (ig.wantFront) front = ig.wantFront({ career: c, page: shell.page, win }) || "";
    // a page a plugin opened by itself (Road to Pro's own buttons): the same way back
    const at = (shell.activeTab() || { id: "" }).id;
    if (at !== state.tabWas) {
      if (at && state.tabWas && state.walked !== at) walked(at);
      state.tabWas = at;
    }
    state.walked = "";
    // a page this menu draws itself. The settings are there without a career too (F10 in the main menu showed an empty
    // page: only the title of the hub's own one was left of it)
    const open = win ? null : shell.activeTab();
    const tab = c || (open && open.section === "settings") ? open : null;
    // the game's own window, drawn by us (match.js)
    if (win && ig.winFront && front !== "title") front = safe(ig.winFront, "") || front;
    const run = c && !win && ig.matchFront ? safe(ig.matchFront, "") : "";
    const own = !run && tab && screens.get("tab/" + tab.id);
    if (run) front = run;
    if (own && (!own.when || own.when())) front = "tab/" + tab.id;
    // a screen of this menu that is no page of the hub, over whatever is there (backups): until its back, or another page
    if (ig.over && (state.overAt !== overAt() || front === "title")) ig.over = "";
    if (ig.over && !win && screens.has(ig.over)) front = ig.over;
    const now = front ? screens.get(front) : null;
    state.window = win;
    if (front !== state.front) showFront(front, ig.back === front ? "back" : "on");
    else if (front) {
      const s = screens.get(front);
      const sig = sigOf(front, s);
      // not under the player's hand: a slider that is held, an open list
      if (sig !== state.sig && !ig.dragging && !shell.pickerOpen) redraw();
    }
    ig.back = "";
    de.classList.toggle("ig-front", !!front);
    uncovered();
    de.classList.toggle("ig-title", front === "title");
    de.classList.toggle("ig-running", front === "match/running");
    de.classList.toggle("ig-bare", !!(now && front.startsWith("tab/")));
    de.classList.toggle("ig-page", !front && !win);
    de.classList.toggle("ig-window", !front && win);
    const y = !front && !!document.querySelector("#office-root .ow-x"); // Y: an app over the arena (css/y.css)
    de.classList.toggle("ig-y", y);
    de.classList.toggle("ig-career", !!c);
    drawRight(c);
    drawHead(front, win);
    drawHints(front, win);
    if (!front) ig.shot(y ? "social" : ig.pageShot ? ig.pageShot(pageNow(), win) : "page");
  }

  // ------------------------------------------------------------------ front screens

  const lite = () => de.classList.contains("rlc-lite");
  /** what a screen shows now, in one text: another one means draw again (a plugin that draws on it counts too) */
  const sigOf = (id, s) => (s && s.sig ? String(safe(() => s.sig(), "")) : "") + safe(() => JSON.stringify(ig.decoratedSig(id)), "");
  /** @param {string} id @param {any} s @param {any} el */
  const paint = (id, s, el) => {
    s.draw(el);
    ig.decorated(id, el);
  };
  /** where the selection stood on every screen (and on every page inside a page): going back returns there */
  const stood = new Map();
  function spot() {
    const p = (screens.get(state.front) || {}).page;
    const sub = p && p.sub;
    return [state.front, p ? p.part : "", sub && typeof sub === "object" ? [sub.kind, sub.pid, sub.id, sub.role].join() : sub || ""].join("|");
  }
  ctx.focus.onMark((/** @type {any} */ el) => {
    const key = el && state.el && state.el.contains(el) && el.getAttribute("data-focus-key");
    if (key) stood.set(spot(), key);
  });
  /** what a screen starts on: on the way back the button that was pressed, else its own start @param {any} el @param {boolean} [back] */
  ig.startOf = (el, back) => {
    const key = back && stood.get(spot());
    return (key && el.querySelector(`[data-focus-key="${CSS.escape(key)}"]:not(:disabled)`)) || el.querySelector("[data-focus-default]");
  };

  /** what the screen that shows is to stand on when the player comes back to it @param {string} key */
  ig.stand = (key) => stood.set(spot(), key);

  function showFront(id, dir) {
    if (shell.pickerOpen) shell.closeMenu();
    const old = state.el;
    // a window of the game that closes gives the screen below it back
    const back = dir === "back" || /^win\//.test(state.front || "");
    if (old) {
      old.classList.add("out", dir === "back" ? "to-right" : "to-left");
      old.inert = true;
      setTimeout(() => old.remove(), lite() ? 0 : 420);
    }
    state.front = id;
    state.el = null;
    const s = screens.get(id);
    ctx.focus.unmark();
    if (!s) return;
    const el = h("section", { class: ["ig-screen", "in", dir === "back" ? "from-left" : "from-right", s.cls], "data-screen": id });
    state.el = el;
    state.sig = sigOf(id, s);
    stage.append(el);
    paint(id, s, el);
    aim();
    setTimeout(() => el.classList.remove("in"), 900);
    if (ctx.input.pointer) return;
    // what slides in is still invisible: the screen's own start is taken by name, not searched
    requestAnimationFrame(() => {
      const first = el.isConnected && ig.startOf(el, back);
      if (first) ctx.focus.mark(first, true, true);
      else ctx.focus.ensure();
    });
  }
  /** the car's place for the screen that shows */
  function aim() {
    const s = screens.get(state.front);
    if (!s || !s.shot) return;
    const mid = typeof s.mid === "function" ? s.mid() : s.mid;
    ig.shot(typeof s.shot === "function" ? s.shot() : s.shot, mid ? { mid } : null);
  }
  ig.aim = aim;
  /** the same screen with new data: no slide, the selection stays */
  function redraw() {
    const s = screens.get(state.front);
    if (!s || !state.el) return;
    state.sig = sigOf(state.front, s);
    const el = state.el;
    const on = /** @type {any} */ (document.activeElement && el.contains(document.activeElement) ? document.activeElement : null);
    const was = on ? on.getAttribute("data-focus-key") : null;
    // somebody is writing: the new field takes over the text as it stands there and the place of the cursor
    const typed = on && /^(INPUT|TEXTAREA)$/.test(on.tagName) ? { text: on.value, from: on.selectionStart, to: on.selectionEnd, dir: on.selectionDirection } : null;
    const tops = new Map([...el.querySelectorAll("[data-scroll]")].map((x) => [x.getAttribute("data-scroll"), x.scrollTop]));
    el.classList.add("still");
    el.replaceChildren();
    paint(state.front, s, el);
    for (const x of el.querySelectorAll("[data-scroll]")) {
      const top = tops.get(x.getAttribute("data-scroll")) || 0;
      if (top) x.scrollTop = top; // (setting 0 would have the whole page laid out for nothing)
      if (top && x.__window) x.__window.sync();
    }
    const again = was && el.querySelector(`[data-focus-key="${CSS.escape(was)}"]`);
    if (again) ctx.focus.mark(again, true, true);
    else if (!ctx.input.pointer) ctx.focus.ensure();
    if (again && typed) keepTyping(again, typed);
  }
  /** @param {any} field @param {{ text: string, from: number | null, to: number | null, dir: any }} was */
  function keepTyping(field, was) {
    // (a page keeps its search without the space at the end; any other text was changed on purpose: a chat line that is sent)
    if (field.value !== was.text && field.value.trim() === was.text.trim()) field.value = was.text;
    if (document.activeElement !== field) field.focus({ preventScroll: true });
    if (was.from == null) return; // a number field has no cursor to set
    const end = field.value.length;
    field.setSelectionRange(Math.min(was.from, end), Math.min(was.to == null ? was.from : was.to, end), was.dir || "none");
  }
  // names and handles are no spelling mistakes: no red lines under them
  document.documentElement.setAttribute("spellcheck", "false");

  // ------------------------------------------------------------------ title and way back

  let headSig = "";
  function drawHead(front, win) {
    const p = front || win ? null : pageNow();
    const sig = JSON.stringify([p, shell.mode, front, win]);
    if (sig === headSig) return;
    headSig = sig;
    head.replaceChildren();
    if (!p) return;
    head.append(
      ig.head(p.title, p.sub || (p.kicker !== p.title ? p.kicker : ""), () => goBack(), ig.career() ? null : L("Zurück", "Back"))
    );
  }

  // ------------------------------------------------------------------ top right: who, when, how much; friends, settings

  /** Resolve player's current affiliation (Club / Road to Pro Stack / Free Agent) for the top bar */
  function affiliationOf(f, there) {
    if (there) return { kind: "club", label: there.club || t(L("Ohne Verein", "Free Agent")), badge: "", logo: "" };
    const clubName = f && f.club ? String(f.club).trim() : "";
    const isFaName = !clubName || /^(free agent|ohne verein|independent)$/i.test(clubName);
    if (!isFaName) return { kind: "club", label: clubName, badge: f.tag || "", logo: f.crest || "" };
    const rsc = typeof RLC !== "undefined" && RLC.road && typeof RLC.road.scene === "function" ? safe(() => RLC.road.scene(), null) : null;
    if (rsc && Array.isArray(rsc.stack) && rsc.stack.length > 0 && rsc.teamName && !/^(free agent|independent)$/i.test(rsc.teamName)) {
      const logo = ctx.ui && typeof ctx.ui.teamLogoSrc === "function"
        ? safe(() => ctx.ui.teamLogoSrc({ name: rsc.teamName, region: rsc.region, customLogo: rsc.customLogo, logoSeed: rsc.logoSeed, mmr: rsc.mmr3 || rsc.mmr2 || rsc.mmr }), "")
        : "";
      return { kind: "stack", label: rsc.teamName, badge: t(L("STACK", "STACK")), logo };
    }
    return { kind: "fa", label: t(L("Ohne Verein", "Free Agent")), badge: "FA", logo: "" };
  }

  /** Format event title ensuring Season & stage/edition are visible */
  function formatEventTitle(raw, seasonNo, stage) {
    let title = String(raw || "").trim();
    if (!title) return "";
    const hasSeason = /\b(s\d+|season\s*\d+|20\d{2}\/\d{2})\b/i.test(title);
    if (!hasSeason && seasonNo) title = `${title} S${seasonNo}`;
    if (stage && !title.toLowerCase().includes(String(stage).toLowerCase())) title = `${title} · ${stage}`;
    return title;
  }

  /** Broadcast motorsport top-left context strip: shows ONLY registered or auto-registered upcoming events with Season & Stage */
  function topContext(c, f) {
    const road = typeof RLC !== "undefined" ? RLC.road : null;
    const rb = road && typeof road.board === "function" ? safe(() => road.board(), null) : null;
    const rsc = road && typeof road.scene === "function" ? safe(() => road.scene(), null) : null;
    const seasonNo = (rb && rb.season) || (c && c.season) || 1;
    const splitNo = rb && rb.chronicle && rb.chronicle.now && rb.chronicle.now.split;
    const stageTag = splitNo ? `SEASON ${seasonNo} · SPLIT ${splitNo}` : `SEASON ${seasonNo}`;
    const today = (c && c.currentDate) || (rb && rb.day) || "";
    const dayDiff = (iso) => (today && iso ? Math.max(0, Math.round((Date.parse(iso) - Date.parse(today)) / 864e5)) : 999);

    /** @type {{ title: string, start: string, days: number, live: boolean, suffix?: string }[]} */
    const candidates = [];

    // 1. Road to Pro actively entered / auto-entered cups (already carry Season & Stage/Edition in title)
    if (rb && Array.isArray(rb.mine)) {
      for (const cup of rb.mine) {
        if (!cup || !cup.title) continue;
        const days = typeof cup.days === "number" ? Math.max(0, cup.days) : dayDiff(cup.start);
        const fullEv = (rsc && Array.isArray(rsc.events) ? rsc.events.find((x) => x && x.id === cup.id) : null) || null;
        candidates.push({
          id: cup.id,
          source: "road",
          title: formatEventTitle(cup.title, seasonNo),
          start: cup.start || "9999-12-31",
          days,
          live: !!(cup.due || cup.live || days === 0),
          ev: fullEv || { name: cup.title, kind: cup.kind, tier: cup.tier, mode: cup.mode, prize: fullEv && fullEv.prize, prizeBreakdown: fullEv && fullEv.prizeBreakdown },
        });
      }
    }

    // 2. Road to Pro auto-registered upcoming events not yet in mine
    const rEvents = (rsc && Array.isArray(rsc.events) ? rsc.events : []) || [];
    for (const ev of rEvents) {
      if (!ev || !ev.auto || ev.eligibility || (ev.state && ev.state.code === "done")) continue;
      if (today && ev.end && ev.end < today) continue;
      const days = dayDiff(ev.start);
      candidates.push({
        id: ev.id,
        source: "road-auto",
        title: formatEventTitle(ev.title || ev.name, ev.season || seasonNo),
        start: ev.start || "9999-12-31",
        days,
        live: !!(today && ev.start && ev.start <= today && (!ev.end || ev.end >= today)),
        ev,
      });
    }

    // 3. Hosted / Circuit tournaments (e.g. Mixed Duos, Invitationals) where user is entered / auto-registered
    const snap = ctx.game && typeof ctx.game.snapshot === "function" ? safe(() => ctx.game.snapshot(), null) : null;
    const tourSnap = snap && snap.rlcCore && snap.rlcCore.plugins && snap.rlcCore.plugins.tournaments;
    if (tourSnap && Array.isArray(tourSnap.list)) {
      for (const tr of tourSnap.list) {
        if (!tr || (tr.status !== "announced" && tr.status !== "running")) continue;
        const entered = !!(tr.userIn || tr.userInvite === "accepted" || tr.own || (tr.mixed && tr.mixed.me));
        if (!entered) continue;
        const days = dayDiff(tr.startDate);
        const stage = tr.stage && tr.stage !== "announced" ? String(tr.stage) : "";
        candidates.push({
          id: tr.id,
          source: "tournaments",
          title: formatEventTitle(tr.name, tr.season || seasonNo, stage),
          start: tr.startDate || "9999-12-31",
          days,
          live: tr.status === "running" || days === 0,
          ev: { name: tr.name, kind: tr.preset || tr.kind, tier: tr.tier, mode: tr.teamSize || 3, prize: tr.prize },
        });
      }
    }

    // 4. Career 1v1 / 2v2 Duels auto-registered events
    if (c && c.duels && Array.isArray(c.duels.events)) {
      const mySideIds = new Set((c.duels.sides || []).filter((s) => s && s.entry).map((s) => s.id));
      for (const deEv of c.duels.events) {
        if (!deEv || deEv.stage === "done" || !deEv.startDate) continue;
        if (today && deEv.endDate && deEv.endDate < today) continue;
        const inField = !mySideIds.size || !Array.isArray(deEv.teamIds) || deEv.teamIds.some((id) => mySideIds.has(id));
        if (!inField) continue;
        const label = deEv.name || `${deEv.mode || 2}v${deEv.mode || 2} ${deEv.kind === "worlds" ? "Worlds" : "Open"}`;
        candidates.push({
          id: deEv.id || label,
          source: "duels",
          title: formatEventTitle(label, c.duels.season || seasonNo),
          start: deEv.startDate,
          days: dayDiff(deEv.startDate),
          live: !!(today && deEv.startDate <= today),
          ev: { name: `RLCS ${deEv.mode || 2}v${deEv.mode || 2}`, kind: deEv.kind || "open", mode: deEv.mode || 2, tier: "A" },
        });
      }
    }

    // 5. Career scheduled fixture (club matches, auto-entered season events like Mixed Duos / RLCS Open)
    if (f && f.next && f.next.event) {
      candidates.push({
        id: "next-fixture",
        source: "fixture",
        title: formatEventTitle(f.next.event, seasonNo),
        start: f.next.iso || "9999-12-30",
        days: typeof f.next.days === "number" ? Math.max(0, f.next.days) : 0,
        live: f.next.days === 0,
        suffix: f.next.days === 0 ? t(L("HEUTE", "TODAY")) : f.next.tag ? `vs ${f.next.tag}` : "",
        ev: { name: f.next.event, kind: /rlcs/i.test(f.next.event) ? "open" : undefined },
      });
    }

    candidates.sort((a, b) => Number(b.live) - Number(a.live) || a.days - b.days || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    const best = candidates[0] || null;
    let rightTag = "";
    if (best) {
      const whenPart = best.suffix || (best.live ? t(L("HEUTE", "TODAY")) : best.days < 999 ? t(L("IN {n}T", "IN {n}D"), { n: best.days }) : "");
      rightTag = `${t(L("NÄCHSTES", "NEXT"))}: ${best.title}${whenPart ? ` · ${whenPart}` : ""}`;
    } else {
      rightTag = t(L("KEIN TURNIER GEMELDET", "NO EVENT REGISTERED"));
    }
    return { stageTag, rightTag, best, seasonNo, splitNo };
  }

  /** Short crisp labels for Broadcast OS horizontal master top navigation */
  const TOP_SHORT = {
    play: L("Spielen", "Play"),
    "road-to-pro": L("Road to Pro", "Road to Pro"),
    career: L("Karriere", "Career"),
    team: L("Team", "Team"),
    garage: L("Garage", "Garage"),
    competitions: L("Turniere", "Competitions"),
    wealth: L("Finanzen", "Wealth"),
    stats: L("Stats", "Stats"),
  };

  /** things in the window's header that have another place here: the home screen, and Rocket League itself */
  const HEADER_OF_THE_WINDOW = /^(career-ui\.|keep-rl-open\.|road-to-pro\.|coop\.)/;
  const bhIconUrl = safe(() => ctx.ui.asset("boosthub.png"), "");
  let discordArmed = false;
  let discordTimer = null;
  let rightSig = "";
  function armDiscordBtn() {
    if (discordArmed) {
      discordArmed = false;
      if (discordTimer) clearTimeout(discordTimer);
      discordTimer = null;
      ctx.invoke("openDiscord").catch(() => {});
      rightSig = "";
      drawRight(ig.career());
      return;
    }
    discordArmed = true;
    if (discordTimer) clearTimeout(discordTimer);
    discordTimer = setTimeout(() => {
      discordArmed = false;
      discordTimer = null;
      rightSig = "";
      drawRight(ig.career());
    }, 7000);
    rightSig = "";
    drawRight(ig.career());
  }
  function drawRight(c) {
    // in a friend's career: who one is there, not at home
    const there = ig.abroad ? ig.abroad() : null;
    const own = c ? ig.facts() : null;
    // (the crest is the own club's: never beside a friend's club)
    const f = there ? { avatar: "", ...own, crest: "", ...there } : own;
    const side = shell.sideAvailable ? shell.sideBadgeTotal() : 0;
    const mail = shell.tabs.has("hub.inbox") ? safe(() => shell.tabBadge(shell.tabs.get("hub.inbox")), 0) : 0;
    const browserUnread = typeof RLC !== "undefined" && RLC.browser && typeof RLC.browser.unread === "function" ? safe(() => RLC.browser.unread(), 0) : 0;
    const aff = f ? affiliationOf(f, there) : null;
    const grpList = c ? groups(false) : [];
    const curGroup = state.front === "home/root" ? "home" : state.front.startsWith("home/") ? state.front.slice(5) : pageNow().group || "";
    const navMeta = grpList.map((g) => [g.id, g.id === "play" ? 0 : badgeOf(g.tabs)]);
    const clubOn = !!(c && ig.clubOn && ig.clubOn());
    const clubBadge = clubOn && ig.clubBadge ? ig.clubBadge() : 0;
    const sig = JSON.stringify([f && [f.name, f.ovr, f.avatar.slice(-40), f.date, f.money, f.crest], aff && [aff.kind, aff.label, aff.logo.slice(-30)], there && [there.club, there.moneyIs], !!c, side, mail, browserUnread, shell.mode, state.front, curGroup, navMeta, clubOn, clubBadge, discordArmed]);
    if (sig === rightSig) return;
    rightSig = sig;
    right.replaceChildren();
    const s = state.front ? screens.get(state.front) : null;
    right.style.display = state.front === "title" || (s && s.bare) || !f ? "none" : "";
    if (right.style.display) return;
    const extra = [...shell.headerItems.values()].filter((x) => !HEADER_OF_THE_WINDOW.test(x.id)).sort((a, b) => a.order - b.order);
    const nodes = extra.map((x) => safe(() => x.render(), null)).filter(Boolean);
    const btn = (icon, key, label, run, badge) => h("button", { class: "ig-ib rlc-no-focus", tabindex: "-1", title: label, "aria-label": label, onclick: run }, ...keys(key), ctx.icon(icon, 19), badge ? h("em", null, badge === "dot" ? "" : String(badge)) : null);
    const affEl = aff
      ? h(
          "div",
          { class: ["ig-top-team", aff.kind === "fa" && "fa", aff.kind === "stack" && "stack"] },
          aff.logo ? h("img", { src: aff.logo, alt: "" }) : aff.badge ? h("em", null, aff.badge) : null,
          h("span", null, aff.label)
        )
      : null;

    // Broadcast OS Horizontal Master Navigation Bar
    const navTabs = [];
    navTabs.push(
      h(
        "button",
        { class: ["bos-nav-tab rlc-no-focus", curGroup === "home" && "on"], tabindex: "-1", onclick: () => home("root") },
        h("span", null, t(L("Start", "Home")))
      )
    );
    if (clubOn) {
      navTabs.push(
        h(
          "button",
          { class: ["bos-nav-tab rlc-no-focus", state.front === "club" && "on"], tabindex: "-1", onclick: () => ig.club && ig.club() },
          h("span", null, t(L("Club", "Club"))),
          clubBadge ? h("em", null, clubBadge === "dot" ? "" : String(clubBadge)) : null
        )
      );
    }
    for (const g of grpList) {
      const b = g.id === "play" ? 0 : badgeOf(g.tabs);
      const lbl = TOP_SHORT[/** @type {keyof typeof TOP_SHORT} */ (g.id)] ? t(TOP_SHORT[/** @type {keyof typeof TOP_SHORT} */ (g.id)]) : t(g.title);
      navTabs.push(
        h(
          "button",
          {
            class: ["bos-nav-tab rlc-no-focus", curGroup === g.id && "on"],
            tabindex: "-1",
            onclick: () => {
              ig.lastGroup = g.id;
              if (g.id !== "play" && g.tabs.length === 1 && !listed(g)) return openPage(g.tabs[0].id);
              home(g.id);
            },
          },
          h("span", null, lbl),
          b ? h("em", null, b === "dot" ? "" : b > 99 ? "99+" : String(b)) : null
        )
      );
    }

    right.append(
      h(
        "div",
        { class: "ig-top-brand" },
        h(
          "button",
          {
            class: ["bos-logo-btn rlc-no-focus", discordArmed && "discord-arm"],
            tabindex: "-1",
            title: discordArmed ? "Open https://discord.gg/XFDXQyVcUx" : "Join BoostHub Discord",
            onclick: armDiscordBtn,
          },
          bhIconUrl ? h("img", { class: "ig-top-logo", src: bhIconUrl, alt: "" }) : h("span", { class: "ig-top-mark" }, "BH"),
          discordArmed ? h("span", { class: "bos-join-dc" }, t(L("Discord beitreten!", "Join our Discord!"))) : null
        ),
        h("nav", { class: "bos-top-nav", "aria-label": "Main navigation" }, ...navTabs)
      ),
      h(
        "div",
        { class: "ig-top-right" },
        affEl,
        h("button", { class: "g-cell ig-top-user rlc-no-focus", tabindex: "-1", onclick: () => c && ig.system && ig.system() }, h("span", { class: "g-pic", style: f.avatar ? { backgroundImage: `url("${f.avatar}")` } : null }, f.avatar ? null : f.crest ? h("img", { src: f.crest, alt: "" }) : ctx.icon("user", 18)), h("span", null, h("b", null, f.name), h("small", null, f.ovr ? "OVR " + f.ovr : aff ? aff.label : ""))),
        h("div", { class: "g-cell ig-top-date" }, ctx.icon("calendar", 17), h("span", null, h("small", null, t(L("Datum", "Date"))), h("b", null, f.date))),
        typeof f.money === "number" ? h("div", { class: "g-cell coin" }, ctx.icon("coin", 17), h("span", null, h("small", null, t(there ? there.moneyIs : f.player ? L("Vermögen", "Wealth") : L("Budget", "Budget"))), h("b", null, ctx.ui.money(f.money, { full: true })))) : "",
        !c ? "" : h(
          "div",
          { class: "end" },
          ...nodes,
          shell.sideAvailable ? h("button", { class: "ig-ib rlc-no-focus", tabindex: "-1", onclick: () => side2() }, "+ " + t(L("Einladen", "Invite"))) : "",
          shell.sideAvailable ? btn("users", "menuR", t(L("Freunde und Nachrichten", "Friends and messages")), () => side2(), side) : "",
          btn("gear", "options", t(L("Einstellungen", "Settings")), () => settings())
        )
      )
    );
  }
  const side2 = () => {
    if (shell.sideOpen) return shell.closeMenu();
    const first = shell.openSide();
    if (first && !ctx.input.pointer) ctx.focus.mark(first, true);
  };
  function settings() {
    if (ig.over) return ig.leaveOver();
    const tab = shell.activeTab();
    if (tab && tab.section === "settings") return goBack();
    // a page by its id, a list of pages by its screen ("home/team")
    state.from = state.front.startsWith("tab/") ? (tab ? tab.id : null) : state.front || (tab ? tab.id : null);
    openPage(shell.tabs.has("ingame.settings") ? "ingame.settings" : "core.settings");
  }

  // ------------------------------------------------------------------ key hints

  let hintSig = "";
  function drawHints(front, win) {
    const s = front ? screens.get(front) : null;
    const list = state.drawer
      ? [["confirm", L("Öffnen", "Open")], ["back", L("Schliessen", "Close")]]
      : s && s.hints
        ? s.hints()
        : win
          ? [["confirm", L("Auswählen", "Select")], ["back", L("Zurück", "Back")]]
          : pageHints();
    const own = !front.startsWith("home/") && front ? [] : [...shell.contextHints.values()].flat().filter((x, i, all) => all.findIndex((y) => y.action === x.action && t(y.label) === t(x.label)) === i);
    const sig = JSON.stringify([shell.mode, front, win, state.drawer, list.map((x) => [x[0], t(x[1])]), own.map((x) => [x.action, t(x.label)])]);
    if (sig === hintSig) return;
    hintSig = sig;
    hints.replaceChildren(
      ...own.map((x) => hint(x.action, x.label, () => x.run())),
      ...list.map(([a, text, run]) => hint(a, text, run || (() => handle(a === "pages" ? "pageNext" : a, "mouse") || RLC.shell.onHint(a))))
    );
    edge.replaceChildren(...keys("menuL"), h("i", null));
  }
  function pageHints() {
    const list = [["confirm", L("Auswählen", "Select")], ["back", ig.career() && !(ig.cameFrom && ig.cameFrom()) ? L("Menü", "Menu") : L("Zurück", "Back"), () => goBack()]];
    const n = siblings();
    if (n.length > 1) list.push(["pages", L("Nächste Seite", "Next page"), () => step(1)]);
    return list;
  }

  // ------------------------------------------------------------------ the panel from the left (L2)

  let picked = "";
  function drawer(on) {
    if (on === state.drawer) return;
    if (on && (!ig.career() || state.front === "title")) return;
    state.drawer = on;
    de.classList.toggle("ig-drawer-on", on);
    if (on) {
      picked = state.front && !state.front.startsWith("tab/") ? state.front.slice(5) : pageNow().group;
      drawDrawer();
    }
    ctx.focus.unmark();
    if (!ctx.input.pointer)
      setTimeout(() => {
        const at = on && panel.querySelector(".ig-dr-page.now, .ig-dr-group.on");
        if (at) ctx.focus.mark(at, true);
        else ctx.focus.ensure();
      }, 30);
    drawHints(state.front, state.window);
  }
  function drawDrawer() {
    const all = groups(true);
    all.push({ id: "settings", icon: "gear", title: L("Einstellungen", "Settings"), tabs: all.filter((g) => g.id === "settings").flatMap((g) => g.tabs) });
    const list = [{ id: "home", icon: "home", title: L("Hauptmenü", "Main menu"), tabs: [] }, ...all.filter((g, i) => g.id !== "settings" || i === all.length - 1)];
    if (!list.some((g) => g.id === picked)) picked = "play";
    const cur = state.front && !state.front.startsWith("tab/") ? "" : pageNow().id;
    const pages = h("div", { class: "ig-dr-pages g-glass" });
    const fill = () => {
      const g = list.find((x) => x.id === picked);
      pages.replaceChildren();
      if (!g || !g.tabs.length) return;
      pages.append(h("h2", null, t(g.title)));
      g.tabs.forEach((tab, i) => {
        const sub = subOf(tab);
        const b = tabBadge(tab);
        pages.append(h("button", { class: ["ig-dr-page", tab.id === cur && "now"], style: { "--i": i }, "data-focus-key": "ig/dr/" + tab.id, "data-focus-default": tab.id === cur ? "1" : null, onclick: () => openPage(tab.id) }, h("b", null, nameOf(tab)), sub ? h("small", null, t(sub)) : null, b ? h("em", null, b === "dot" ? "" : String(b)) : null));
      });
    };
    const rail = h(
      "div",
      { class: "ig-dr-rail" },
      list.map((g) => {
        const b = g.id === "home" ? 0 : badgeOf(g.tabs);
        const go = () => {
          if (g.id === "home") return home();
          // one page only: straight there. Else the first of its pages is selected
          if (g.tabs.length === 1) return openPage(g.tabs[0].id);
          choose();
          const first = pages.querySelector(".now, .ig-dr-page");
          if (first) ctx.focus.mark(first, true);
        };
        const choose = () => {
          if (picked === g.id && pages.childNodes.length) return;
          picked = g.id;
          for (const x of rail.children) x.classList.toggle("on", x === el);
          fill();
        };
        const el = h("button", { class: ["ig-dr-group", g.id === picked && "on"], "data-focus-key": "ig/dg/" + g.id, onclick: go, onfocus: choose, onmouseenter: () => ctx.input.pointer && choose() }, ctx.icon(g.icon, 26), h("span", null, t(g.title)), b ? h("em", null, b === "dot" ? "" : String(b)) : null);
        return el;
      })
    );
    const foot = h("div", { class: "ig-dr-foot" });
    for (const def of [...shell.quickFoots.values()].sort((a, b) => a.order - b.order)) {
      const row = h("div", { class: "rlc-quick-foot-row" });
      safe(() => def.render(row, { h, icon: ctx.icon, t, refresh: () => state.drawer && drawDrawer(), close: () => drawer(false) }), null);
      if (row.childNodes.length) foot.append(row);
    }
    panel.replaceChildren(rail, pages, foot);
    fill();
  }

  // ------------------------------------------------------------------ moving around

  const siblings = () => {
    const tab = shell.activeTab();
    if (!tab || shell.overlay) return [];
    const g = menuOf(tab.id);
    return g ? g.tabs : [];
  };
  function step(n) {
    if (ig.over) return false;
    const list = siblings().filter((x) => !(shell.tabs.get(x.id) || {}).action); // (the browser opens over a page, it is none)
    const tab = shell.activeTab();
    if (!tab || list.length < 2) return false;
    const i = list.findIndex((x) => x.id === tab.id);
    openPage(list[(i + n + list.length) % list.length].id, "", true);
    return true;
  }
  /** to the career's menu; with a group, straight to its list */
  function home(level) {
    trail.clear();
    state.walked = (shell.tabsOf("home")[0] || { id: "" }).id;
    drawer(false);
    ig.over = "";
    if (ig.level) ig.level(level || "root");
    const first = shell.tabsOf("home")[0];
    if (first) shell.select(first.id);
    else shell.closePage();
    ctx.focus.unmark();
    sync();
  }
  function goBack() {
    const p = pageNow();
    if (!ig.career()) {
      if (shell.page) shell.closePage();
      else if (!ig.preBack || !ig.preBack()) ctx.game.sendKey("Escape");
      ctx.focus.unmark();
      return sync();
    }
    // out of the settings: where they were opened from
    if (p.section === "settings") {
      const from = state.from;
      state.from = null;
      if (from && shell.tabs.has(from) && shell.tabs.get(from).section !== "settings") return (ig.back = "tab/" + from), openPage(from);
      if (from && from.startsWith("home/")) return (ig.back = from), home(from.slice(5));
      ig.back = "home/root";
      return home("root");
    }
    // out of a page that a button on another one opened: to that one, as it was left
    const from = trail.back(p.id);
    const tab = from && shell.tabs.get(from);
    if (tab && (!tab.visible || tab.visible())) {
      ig.back = "tab/" + from;
      state.walked = from;
      shell.select(from);
      ctx.focus.unmark();
      return sync();
    }
    const g = groups(true).find((x) => x.id === p.group);
    const level = g && listed(g) ? g.id : "root";
    ig.back = "home/" + level;
    home(level);
  }

  /** does the page on screen say at the bottom what this button does? */
  const offers = (/** @type {string} */ button) => {
    const s = state.front ? screens.get(state.front) : null;
    return !!(s && s.hints && s.hints().some((/** @type {any[]} */ x) => x && x[0] === button));
  };
  /** @returns {boolean} true when the menu used the button */
  function handle(action, source) {
    const keyboard = source === "keyboard" || source === "mouse";
    const over2 = shell.overlays && shell.overlays.open;
    // a window with tabs of its own (the editor's list of clubs) turns them
    if (over2 && !shell.pickerOpen && ig.layKeys && ig.layKeys(action)) return true;
    if (over2 || shell.pickerOpen) return false;
    let a = action;
    if (a === "quick") a = "menuL";
    else if (!state.window) {
      if (a === "prev") a = keyboard ? "menuL" : "pagePrev";
      else if (a === "next") a = keyboard ? "menuR" : "pageNext";
      else if (a === "prevTab") a = keyboard ? "pagePrev" : "menuL";
      else if (a === "nextTab") a = keyboard ? "pageNext" : "menuR";
    }
    // on the keyboard Tab is the button for what the page offers ("Tab  Orange team"); the friends have E there. Without
    // such an offer it opens them, as in the hub's window
    if (a === "social") a = source === "keyboard" && !shell.sideOpen && !state.drawer && !state.window && offers("aux2") ? "aux2" : "menuR";
    if (shell.sideOpen) {
      // the panel shows Q and E beside its tabs: they turn them (the core does it). Tab, Esc or the button that opened
      // it on the controller closes it
      if ((action === "nextTab" && !keyboard) || a === "options") {
        shell.closeMenu();
        return true;
      }
      return false;
    }
    if (state.front === "title") return ig.start(source);
    if (state.front.startsWith("win/")) {
      const w = screens.get(state.front);
      const map = { prev: "pagePrev", next: "pageNext", prevTab: "pagePrev", nextTab: "pageNext" };
      const b = map[/** @type {keyof typeof map} */ (action)] || action;
      if (w.action && w.action(b, source)) return true;
      if (b === "back") w.back();
      return !["up", "down", "left", "right", "confirm", "aux"].includes(b);
    }
    if (state.drawer) {
      if (a === "back" || a === "menuL") drawer(false);
      else if (a === "menuR") (drawer(false), side2());
      else if (a === "menu") (drawer(false), settings());
      else return false;
      return true;
    }
    if (a === "menuR") {
      if (!shell.sideAvailable) return true;
      side2();
      return true;
    }
    if (a === "menuL") {
      if (ig.career()) drawer(true);
      return true;
    }
    if (a === "menu") {
      if (state.window) return true;
      settings();
      return true;
    }
    const s = state.front ? screens.get(state.front) : null;
    if (s) {
      if (s.action && s.action(a, source)) return true;
      if (a === "back") {
        if (s.back) s.back();
        return true;
      }
      if (a === "pagePrev" || a === "pageNext") return (state.front.startsWith("tab/") && step(a === "pageNext" ? 1 : -1)) || true;
      return false;
    }
    if (state.window) return false;
    if (a === "pagePrev" || a === "pageNext") return step(a === "pageNext" ? 1 : -1) || true;
    if (a === "back") {
      // the page's own step back first (a sub-page, a list that is open)
      if (shell.runBack(source)) {
        ctx.focus.unmark();
        return true;
      }
      if (!ig.career() && !shell.page) return false;
      goBack();
      return true;
    }
    return false;
  }

  // A screen of this menu lies over a page of the hub that is still there and still listens (the creator hub takes
  // L1/R1, the garage the right stick): while one is up it hears every button first, and the page under it none.
  const modalUp = () => (ctx.focus.modals || []).some((/** @type {Element} */ x) => x.isConnected);
  const covers = () => !!(state.front || state.drawer) && !(shell.overlays && shell.overlays.open) && !shell.pickerOpen && !shell.sideOpen && !modalUp();
  RLC.ui.onAction((/** @type {string} */ action, /** @type {string} */ source, /** @type {any} */ e) => {
    // something covers everything and wants the buttons for itself (joining a friend's career: back gives up)
    if (ig.grab) return ig.grab(action) !== false;
    if (!covers()) return false;
    if (action === "scroll") return ig.scrollBy && e && ig.scrollBy(e.dx || 0, e.dy || 0) ? true : "stop";
    if (handle(action, source)) return true;
    if (state.front.startsWith("home/") && !state.drawer) return false; // the home shows the hub's own hints: they work
    return action === "aux" || action === "aux2" ? "stop" : "core";
  }, { first: true });
  // (a window of its own over everything, the awards' ceremony: the keys are its own. Back turned the pages behind it, so
  // the ceremony could not be skipped)
  RLC.ui.onAction((/** @type {string} */ action, /** @type {string} */ source) => (covers() || modalUp() ? false : handle(action, source)));

  // the holds: the light on the edge fills while L2 is held
  ctx.input.onHold((e) => {
    if (e.action === "prevTab") {
      edge.style.setProperty("--ms", e.ms + "ms");
      edge.classList.toggle("holding", e.phase === "start");
    }
    if (e.action === "aux") {
      de.style.setProperty("--ig-hold", e.ms + "ms");
      de.classList.toggle("ig-holding", e.phase === "start");
    }
  });
  const canHold = ctx.input.canHold;
  ctx.input.canHold = (a) => {
    if (a === "aux") {
      const s = state.front ? screens.get(state.front) : null;
      return !!(s && s.holdAux && s.holdAux());
    }
    // L2 opens at once: there is nothing else it does here
    if (a === "prevTab") return state.window;
    return canHold(a);
  };
  ctx.focus.setFront(() => (state.drawer ? panel : state.front && state.el ? state.el : null));

  shell.onChange(() => queue());
  let queued = false;
  function queue(records) {
    if (ig.away || queued) return;
    if (Array.isArray(records) && records.length) {
      let ownOnly = true;
      for (const m of records) {
        if (!m.target || (!root.contains(m.target) && !over.contains(m.target))) {
          ownOnly = false;
          break;
        }
      }
      if (ownOnly) return;
    }
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      safe(sync, null);
    });
  }
  const appRoot = $("#app");
  new MutationObserver(queue).observe(appRoot || document.body, { childList: true, subtree: true });
  /** the page is not on the screen (a match runs over it): everything that only draws rests, and a look every 2 s is enough */
  ig.away = false;
  let rests = 0;
  const look = () => {
    try {
      sync();
    } catch (e) {
      ctx.log.error("menu:", e);
    }
  };
  setInterval(() => {
    if (ig.away && ++rests % 4) return;
    look();
  }, 1500);
  window.addEventListener("rlc-shown", (/** @type {any} */ e) => {
    ig.away = e.detail === false;
    rests = 0;
    if (!ig.away) look();
  });

  /** does Back lead to another page (not to the menu)? */
  const cameFrom = () => !!trail.from((shell.activeTab() || { id: "" }).id);
  Object.assign(ig, { cameFrom, screens, state, groups, listed, badgeOf, tabBadge, subOf, nameOf, openPage, home, goBack, drawer, settings, side: side2, sync, redraw, pageNow, handle, front: showFront, topContext: () => topContext(ig.career(), ig.facts()), affiliation: () => affiliationOf(ig.facts(), ig.abroad ? ig.abroad() : null) });
};

module.exports.createTrail = createTrail;
