"use strict";

/**
 * Bots & Teamchemie (game window): a "Teamchemie" panel on the match preview, under the form panel:
 * each team-mate with a bar (-100..100 around the middle) and a word, and a line when your rival is in the other team.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });

  const TIER = {
    close: L("Blind eingespielt", "In sync"),
    good: L("Gute Chemie", "Good chemistry"),
    neutral: L("Neutral", "Neutral"),
    tense: L("Angespannt", "Strained"),
    broken: L("Zerstritten", "At odds"),
  };

  const $ = (sel, root) => (root || document).querySelector(sel);

  let cache = null; // { board, key, data }
  let asking = null;

  function keyFor() {
    return [ctx.game.get("previewFx"), t(L("de", "en"))].join("|");
  }

  function effectText(m) {
    if (!m.rating && !m.steady) return t(L("Kein Einfluss", "No effect"));
    const parts = [];
    if (m.rating) parts.push(`${m.rating > 0 ? "+" : "−"}${Math.abs(m.rating)} ${t(L("Pkt.", "pts"))}`);
    if (m.steady > 0) parts.push(t(L("ruhiger", "calmer")));
    else if (m.steady < 0) parts.push(t(L("fahriger", "more erratic")));
    return parts.join(" · ");
  }

  function bar(chem) {
    const v = Math.max(-100, Math.min(100, Number(chem) || 0));
    const w = Math.abs(v) / 2; // half the track each way
    return h(
      "div",
      { class: "bt-bar" },
      h("i", { class: ["bt-fill", v < 0 ? "neg" : "pos"], style: v < 0 ? `right:50%;width:${w}%` : `left:50%;width:${w}%` }),
      h("span", { class: "bt-mid" })
    );
  }

  function draw(board, key, data) {
    const old = board.querySelector(":scope > .bt-mp");
    if (old) old.remove();
    if (!data || !data.show || !data.mates || !data.mates.length) return;
    const rows = data.mates.map((m) =>
      h(
        "div",
        { class: "bt-row" },
        h("div", { class: "bt-row-top" }, h("b", { class: "bt-name" }, m.name), h("span", { class: ["bt-word", m.tier] }, t(TIER[m.tier] || TIER.neutral))),
        bar(m.chem),
        h("div", { class: "bt-effect" }, effectText(m))
      )
    );
    board.append(
      h(
        "aside",
        { class: "bt-mp", "data-key": key },
        h("div", { class: "bt-mp-h" }, t(L("Teamchemie", "Team chemistry"))),
        rows,
        data.rival ? h("div", { class: "bt-rival" }, t(L("Dein Rivale {name} spielt mit: sein Team gibt alles.", "Your rival {name} is playing: his team goes all out."), { name: data.rival.name })) : null
      )
    );
  }

  function sync() {
    const board = $("#office-root .ow-preview .mp-board") || $("#office-root .mp-board:not(.mp-lineup)");
    if (!board) return;
    const key = keyFor();
    const have = board.querySelector(":scope > .bt-mp");
    if (have && have.dataset.key === key) return;
    // the same window and match: draw again from what we have (the game redrew the board)
    if (cache && cache.board === board && cache.key === key) {
      if (!have && cache.data && cache.data.show) draw(board, key, cache.data);
      return;
    }
    if (asking && asking.board === board && asking.key === key) return;
    const id = ctx.game.get("previewFx");
    if (id == null) return;
    asking = { board, key };
    ctx.invoke("preview", { fixtureId: id }).then(
      (data) => {
        asking = null;
        cache = { board, key, data };
        if (board.isConnected && keyFor() === key) draw(board, key, data);
      },
      (e) => {
        asking = null;
        cache = { board, key, data: null };
        ctx.log.warn("preview: " + (e && e.message));
      }
    );
  }

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      try {
        sync();
      } catch (e) {
        ctx.log.warn("preview: " + (e && e.message));
      }
    });
  };

  ctx.events.on("settings:changed", () => {
    cache = null;
    const old = $("#office-root .bt-mp");
    if (old) old.remove();
    queue();
  });
  ctx.i18n.onChange(() => queue());

  const root = document.getElementById("office-root") || document.body;
  new MutationObserver(queue).observe(root, { childList: true, subtree: true });
  queue();
};
