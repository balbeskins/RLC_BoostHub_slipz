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
 *
 * The list of conversations on the left also says who each contact is: a small role label next to the name
 * (Coach, Agent, Player, ...). The game marks its rows with data-with (player career: "manager", "agent") or
 * data-pid (manager career: a player); a plugin that adds a row of its own sets data-role to one of ROLES.
 */
const L = (de, en) => ({ de, en });

/** the roles a contact can have; keys are the game's data-with values and the staff plugin's role keys */
const ROLES = {
  coach: L("Trainer", "Coach"),
  agent: L("Berater", "Agent"),
  player: L("Spieler", "Player"),
  teammate: L("Mitspieler", "Team-mate"),
  org_manager: L("Org-Manager", "Org manager"),
  social_media: L("Social-Media-Manager", "Social media manager"),
  scout: L("Scout", "Scout"),
  assistant_coach: L("Co-Trainer", "Assistant coach"),
  mental_coach: L("Mentaltrainer", "Mental coach"),
  playstyle_coach: L("Spielstil-Coach", "Playstyle coach"),
  physio: L("Physiotherapeut", "Physiotherapist"),
  media_trainer: L("Medientrainer", "Media trainer"),
  financial_director: L("Finanzdirektor", "Financial director"),
  data_analyst: L("Datenanalyst", "Data analyst"),
  youth_coach: L("Nachwuchstrainer", "Youth coach"),
  // your own staff (plugin player-staff) and the people social adds to the list
  personal_coach: L("Persönlicher Coach", "Personal coach"),
  analyst: L("Analyst", "Analyst"),
  creator: L("Creator", "Creator"),
  friend: L("Freund", "Friend"),
  rival: L("Rivale", "Rival"),
};
/** the game's data-with → role (in a player career the game calls the coach "manager") */
const WITH_ROLE = { manager: "coach", coach: "coach", agent: "agent" };

/**
 * The role key of a conversation row, from its data attributes, or null when nobody knows.
 * @param {{ role?: string, with?: string, pid?: string }} data
 */
function chatRole(data) {
  const d = data || {};
  if (d.role && ROLES[d.role]) return d.role;
  if (d.with) return WITH_ROLE[d.with] || (ROLES[d.with] ? d.with : null);
  if (d.pid != null && d.pid !== "") return "player";
  return null;
}

/** @param {any} ctx */
module.exports = function activate(ctx) {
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

  /** the role label next to the name in each conversation row; rows without a known role stay as they are */
  function labelRows() {
    for (const row of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("#office-root .pc-row, #app .pc-row"))) {
      const name = /** @type {HTMLElement | null} */ (row.querySelector(".pc-row-name"));
      if (!name) continue;
      const key = chatRole({ role: row.dataset.role, with: row.dataset.with, pid: row.dataset.pid });
      const old = /** @type {HTMLElement | null} */ (name.querySelector(".cu-role"));
      const text = key ? ctx.t(ROLES[key]) : "";
      if (old && old.dataset.role === key && old.textContent === text) continue;
      if (old) old.remove();
      if (!key) continue;
      // right after the name, before the game's unread count or "left" tag
      const after = name.querySelector(".nav-badge, .pc-gone");
      name.insertBefore(h("span", { class: "cu-role", "data-role": key }, text), after);
    }
  }

  function sync() {
    for (const opts of document.querySelectorAll("#office-root .pc-opts, #app .pc-opts")) build(/** @type {HTMLElement} */ (opts));
    labelRows();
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

module.exports.chatRole = chatRole;
module.exports.ROLES = ROLES;
