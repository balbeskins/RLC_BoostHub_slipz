// @ts-check
"use strict";

/**
 * Career UI: the chat choices as a compact action menu.
 *
 * The game draws what you can say to your coach, your agent (player career) or a player (manager career) as big
 * buttons, two per row. Here they become a menu: a row of categories (Playing time, Team, Contract & pay, ...)
 * and below it slim rows with the actions of the picked category. The game's own buttons are moved, not copied:
 * their data-action stays, so the game's click handling sends the message as before. Other plugins add actions
 * the same way, as `.pc-opt` buttons in the game's `.pc-opts` with a `data-cat` of their own (squad-voice: "team").
 *
 * Controller and keys: left/right on the category row switches the category as soon as it is selected (no
 * extra press), down goes into its actions, A / Enter sends. Few choices (an answer he waits for, the reasons
 * for playing time) stay a flat list of slim rows.
 */
/** @param {any} ctx */
module.exports = function activate(ctx) {
  const L = (de, en) => ({ de, en });
  const { h } = ctx.dom;

  /** the categories, in this order; icons are the core's line icons */
  const CATS = [
    { id: "play", icon: "play", title: L("Spielzeit", "Playing time") },
    { id: "team", icon: "users", title: L("Team", "Team") },
    { id: "goals", icon: "target", title: L("Ziele", "Goals") },
    { id: "contract", icon: "coin", title: L("Vertrag & Geld", "Contract & pay") },
    { id: "market", icon: "globe", title: L("Markt", "Market") },
    { id: "future", icon: "exit", title: L("Zukunft", "Future") },
    { id: "agent", icon: "briefcase", title: L("Berater", "Agent") },
    { id: "more", icon: "menu", title: L("Weiteres", "More") },
  ];
  /** the game's message ids → category (manager: coach chat, agent: agent chat) */
  const BY_MSG = {
    playtime: "play",
    dropped: "play",
    target: "goals",
    payrise: "contract",
    leave: "future",
    find: "market",
    market: "market",
    renew: "contract",
    fire: "agent",
  };
  /** the picked category per conversation, kept while the game draws the chat again */
  const picked = new Map();

  const catOf = (/** @type {HTMLElement} */ b) => b.dataset.cat || BY_MSG[b.dataset.msg || ""] || (b.dataset.ask === "playtime" ? "play" : "more");
  const enabled = (/** @type {HTMLElement} */ b) => !(/** @type {HTMLButtonElement} */ (b).disabled);

  /** which conversation this is: coach / agent (player career) or the player id (manager career) */
  function threadKey(/** @type {HTMLElement} */ opts) {
    const pane = opts.closest(".pc-pane");
    const on = pane && pane.querySelector(".pc-row.on");
    return on ? String(/** @type {HTMLElement} */ (on).dataset.with || /** @type {HTMLElement} */ (on).dataset.pid || "") : "";
  }

  function iconOf(name) {
    try {
      return ctx.icon(name, 16);
    } catch (e) {
      return null;
    }
  }

  /** @param {HTMLElement} opts the game's .pc-opts */
  function build(opts) {
    if (opts.dataset.cuCmd) return;
    opts.dataset.cuCmd = "1";
    const buttons = /** @type {HTMLElement[]} */ ([...opts.querySelectorAll(":scope > .pc-opt")]);
    opts.classList.add("cu-cmd-host");
    // answers he waits for, the reasons for playing time, a player's few replies: a flat list is quicker
    const groups = new Map();
    for (const b of buttons) {
      const c = catOf(b);
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(b);
    }
    if (opts.querySelector(".cc-ask") || buttons.length <= 3 || groups.size < 2) {
      opts.classList.add("cu-cmd-flat");
      return;
    }
    const key = threadKey(opts);
    const cats = CATS.filter((c) => groups.has(c.id));
    const firstLive = cats.find((c) => groups.get(c.id).some(enabled)) || cats[0];
    let active = picked.get(key);
    if (!active || !groups.has(active)) active = firstLive.id;

    const list = h("div", { class: "cu-cmd-list", role: "group" });
    for (const b of buttons) list.append(b);
    const chips = cats.map((c) => {
      const all = groups.get(c.id);
      const live = all.filter(enabled).length;
      return h(
        "button",
        {
          type: "button",
          class: ["cu-cmd-cat", live ? null : "dead"],
          "data-cu-cat": c.id,
          "data-focus-key": `cu-cmd/${key}/${c.id}`,
          "aria-pressed": "false",
          onclick: (/** @type {Event} */ e) => {
            e.preventDefault();
            e.stopPropagation();
            select(c.id);
          },
        },
        iconOf(c.icon),
        h("span", { class: "cu-cmd-cat-t" }, ctx.t(c.title)),
        h("span", { class: "cu-cmd-cat-n" }, String(live || all.length))
      );
    });
    const bar = h("div", { class: "cu-cmd-cats", role: "tablist" }, ...chips);
    const menu = h("div", { class: "cu-cmd" }, bar, list);
    opts.prepend(menu);

    function select(/** @type {string} */ id) {
      active = id;
      picked.set(key, id);
      for (const chip of chips) {
        const on = chip.dataset.cuCat === id;
        chip.classList.toggle("on", on);
        chip.setAttribute("aria-pressed", on ? "true" : "false");
      }
      for (const b of buttons) b.hidden = catOf(b) !== id;
    }
    select(active);
  }

  function sync() {
    for (const opts of document.querySelectorAll("#office-root .pc-opts, #app .pc-opts")) build(/** @type {HTMLElement} */ (opts));
  }

  // with keys or a pad, selecting a category is picking it: left/right walks the categories
  ctx.focus.onMark((/** @type {any} */ target) => {
    const chip = target && target.closest && target.closest(".cu-cmd-cat");
    if (!chip || chip.classList.contains("on")) return;
    setTimeout(() => {
      if (chip.isConnected && ctx.focus.current === chip) chip.click();
    }, 0);
  });

  try {
    ctx.hooks.after("hub:render", () => sync());
  } catch (e) {
    ctx.log.warn("hub:render not found: chat menus are built when the office changes");
  }
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      sync();
    });
  };
  const watch = () => {
    const office = document.getElementById("office-root");
    if (!office) return false;
    new MutationObserver(queue).observe(office, { childList: true, subtree: true });
    return true;
  };
  if (!watch()) ctx.events.on("core:ui-ready", () => watch());
  sync();
};
