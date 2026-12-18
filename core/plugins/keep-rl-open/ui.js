"use strict";

/**
 * Rocket League's state in the hub's header (top right, before the date): a small chip with a dot.
 *   grey      closed (a click opens it the way every match needs it)
 *   gold      starting, or open and waiting for BakkesMod (pulsing)
 *   green     ready: our BakkesMod plugin answers from the menu, free play, training or a replay
 *   red       in a match
 * main.js (rlView) decides the state; it pushes "rl" when it changes and answers "rl" when the window asks.
 */
module.exports = function activate(ctx) {
  const ui = ctx.ui;
  const { h } = ctx.dom;
  const L = (de, en) => ({ de, en });
  const icon = (n, s) => (ctx.icon ? ctx.icon(n, s || 18) : null);

  ui.addStyle(`
    .kro-rl { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 10px; border-radius: 999px;
      border: 1px solid var(--rlc-line-2); background: rgba(0,0,0,.22); color: var(--rlc-text-2, var(--rlc-text)); font: inherit;
      font-size: 12.5px; font-weight: 700; letter-spacing: .02em; white-space: nowrap; cursor: default; }
    .kro-rl.can { cursor: pointer; }
    .kro-rl.can:hover { border-color: var(--rlc-gold); color: var(--rlc-text); }
    .kro-rl:focus-visible { outline: 2px solid var(--rlc-gold); outline-offset: 2px; }
    .kro-rl i { width: 9px; height: 9px; border-radius: 50%; background: rgba(255,255,255,.32); flex: none; }
    .kro-rl.s-ready i, .kro-rl.s-open i { background: var(--rlc-ok); box-shadow: 0 0 8px var(--rlc-ok); }
    .kro-rl.s-starting i, .kro-rl.s-waiting i { background: var(--rlc-gold); animation: kro-pulse 1.1s ease-in-out infinite; }
    .kro-rl.s-match i { background: #ff5a5a; box-shadow: 0 0 8px #ff5a5a; }
    @keyframes kro-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.75); } }
  `);

  const TEXT = {
    closed: L("Rocket League zu", "Rocket League closed"),
    launching: L("Rocket League startet …", "Rocket League starting …"),
    waiting: L("Wartet auf BakkesMod …", "Waiting for BakkesMod …"),
    open: L("Rocket League offen", "Rocket League open"),
    menu: L("Rocket League bereit", "Rocket League ready"),
    freeplay: L("Bereit · Freies Spiel", "Ready · free play"),
    training: L("Bereit · Training", "Ready · training"),
    replay: L("Bereit · Replay", "Ready · replay"),
    match: L("Rocket League · im Match", "Rocket League · in a match"),
  };
  const TIP = {
    closed: L("Rocket League ist zu. Klicken, um es zu öffnen (angemeldet, mit BakkesMod), damit das nächste Match ohne Wartezeit startet.", "Rocket League is closed. Click to open it (signed in, with BakkesMod) so the next match starts without the wait."),
    starting: L("Rocket League wird geöffnet. Sobald BakkesMod und das Karriere-Plugin da sind, wird der Punkt grün.", "Rocket League is opening. Once BakkesMod and the career plugin are in, the dot turns green."),
    waiting: L("Rocket League läuft, BakkesMod und das Karriere-Plugin sind noch nicht da.", "Rocket League runs; BakkesMod and the career plugin are not in yet."),
    open: L("Rocket League läuft (das BakkesMod-Plugin ist aus, mehr lässt sich nicht sagen).", "Rocket League runs (the BakkesMod plugin is off, nothing more to tell)."),
    ready: L("Rocket League ist bereit: BakkesMod und das Karriere-Plugin sind drin. Das nächste Match startet sofort.", "Rocket League is ready: BakkesMod and the career plugin are in. The next match starts right away."),
    match: L("Du bist in einem Match in Rocket League.", "You are in a match in Rocket League."),
  };

  let v = { state: "closed" };
  let asked = false;
  const set = (next) => {
    if (!next || typeof next.state !== "string") return;
    const before = JSON.stringify(v);
    v = next;
    if (JSON.stringify(v) !== before && ui.update) ui.update();
  };
  const ask = () =>
    ctx.invoke("rl").then(
      (r) => set(r),
      () => {}
    );
  ctx.on("rl", (m) => set(m));

  function label() {
    if (v.state === "starting") return TEXT[v.step === "waiting" ? "waiting" : "launching"];
    if (v.state === "waiting") return TEXT.waiting;
    if (v.state === "ready") return TEXT[v.where] || TEXT.menu;
    return TEXT[v.state] || TEXT.closed;
  }

  ui.addHeaderItem({
    id: "keep-rl-open.rl",
    order: 5,
    render: () => {
      if (!asked) {
        asked = true;
        ask();
      }
      const can = v.state === "closed";
      return h(
        "button",
        {
          class: ["kro-rl", "s-" + v.state, can && "can"],
          "data-focus-key": "keep-rl-open/rl",
          title: ctx.t(TIP[v.state] || TIP.closed),
          onclick: () => {
            if (!can) return;
            set({ state: "starting", step: "launching" });
            // the hub may decide not to open it (no BakkesMod set up yet, a match starting): the chip asks again
            ctx.invoke("open").then(
              () => setTimeout(ask, 2500),
              () => ask()
            );
          },
        },
        h("i"),
        icon("car", 16),
        ctx.t(label())
      );
    },
  });
};
