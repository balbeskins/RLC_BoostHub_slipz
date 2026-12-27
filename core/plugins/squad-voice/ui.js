// @ts-check
"use strict";

/**
 * Squad voice (window): where the user makes a proposal.
 *
 *   the coach chat   four actions in the "Team" category of the chat menu (career-ui's chat.js): the game's
 *                    manager chat gets them as `.pc-opt` buttons with data-cat="team"
 *   player profile   the game's player window ("Spielerprofil") gets a row "Your proposal" for a teammate
 *                    (start / bench, let go) or another club's player (sign)
 *
 * Picking who (and for whom) uses the core's choice dialogs, so it works with a controller. The main part
 * decides; the answer lands in the coach chat (and, from the profile, as a notification).
 */
/** @param {any} ctx */
module.exports = function activate(ctx) {
  const L = (de, en) => ({ de, en });
  const t = (/** @type {any} */ x, /** @type {any} */ v) => ctx.t(x, v);
  const esc = (/** @type {any} */ v) => String(v == null ? "" : v).replace(/[&<>"']/g, (ch) => /** @type {any} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const view = () => {
    const v = ctx.snapshot();
    return v && v.on ? v : null;
  };

  const ACTIONS = {
    start: {
      label: L("Spieler für die Startformation vorschlagen", "Suggest a player to start"),
      detail: L("Wer von der Bank soll spielen? Der Trainer entscheidet nach Vertrauen, Chemie und Form.", "Who on the bench should play? The coach decides by trust, chemistry and form."),
    },
    bench: {
      label: L("Spieler für die Bank vorschlagen", "Suggest benching a player"),
      detail: L("Wer aus den drei soll pausieren? Erfährt er es, merkt er sich, von wem es kam.", "Who of the three should sit out? If he hears of it, he remembers who it was."),
    },
    sign: {
      label: L("Der Org eine Verpflichtung vorschlagen", "Suggest a signing to the org"),
      detail: L("Ein Spieler, der euch besser macht. Die Org antwortet in ein paar Tagen.", "A player who makes you better. The org answers in a few days."),
    },
    release: {
      label: L("Der Org einen Abgang vorschlagen", "Suggest letting a player go"),
      detail: L("Wer nicht mehr passt. Seine Freunde im Team sehen das nicht gern.", "Who does not fit any more. His friends in the squad will not like it."),
    },
  };

  // ------------------------------------------------------------------ the coach chat: four more actions

  const chatButton = (/** @type {string} */ kind, /** @type {any} */ v) => {
    const why = v.why && v.why[kind];
    const a = /** @type {any} */ (ACTIONS)[kind];
    return (
      `<button type="button" class="pc-opt sv-opt" data-sv="${kind}" data-cat="team" data-focus-key="sv/chat/${kind}"${why ? " disabled" : ""}>` +
      `<span class="pc-opt-label">${esc(t(a.label))}</span><span class="pc-opt-detail">${esc(why || t(a.detail))}</span></button>`
    );
  };
  try {
    ctx.hooks.around("hub:ccManagerHtml", (/** @type {Function} */ next, /** @type {any[]} */ ...args) => {
      const html = next(...args);
      try {
        const v = view();
        // not while he waits for an answer or the reasons for playing time are open
        if (!v || typeof html !== "string" || html.includes("cc-ask") || !html.includes('<div class="pc-opts">')) return html;
        const chat = args[0] && args[0].manager;
        if (!chat || chat.pending) return html;
        const extra = ["start", "bench", "sign", "release"].map((k) => chatButton(k, v)).join("");
        return html.replace('<div class="pc-opts">', () => `<div class="pc-opts">${extra}`);
      } catch (e) {
        ctx.log.warn("coach chat:", e);
        return html;
      }
    });
  } catch (e) {
    ctx.log.warn("game window part not found: hub:ccManagerHtml (no team actions in the coach chat)");
  }

  // ------------------------------------------------------------------ the player profile

  /** @param {any} p the game's player @param {any} v our view */
  function profileRow(p, v) {
    const mate = (v.mates || []).find((m) => m.id === p.id);
    const buttons = [];
    const btn = (/** @type {string} */ kind, /** @type {any} */ label) => {
      const why = v.why && v.why[kind];
      buttons.push(
        `<button type="button" class="btn sv-pp-btn" data-sv="${kind}" data-sv-id="${esc(p.id)}" data-focus-key="sv/pp/${kind}"${why ? ` disabled title="${esc(why)}"` : ""}>${esc(t(label))}</button>`
      );
    };
    let line = "";
    if (mate) {
      if (mate.starter) btn("bench", L("Auf die Bank vorschlagen", "Suggest benching him"));
      else btn("start", L("Für die Startformation vorschlagen", "Suggest him to start"));
      btn("release", L("Abgang vorschlagen", "Suggest letting him go"));
      line = t(L("Chemie mit dir {c} · Moral {m} · Vertrauen des Trainers {tr}", "Chemistry with you {c} · Morale {m} · Coach's trust {tr}"), {
        c: signed(mate.chem),
        m: mate.morale,
        tr: Math.round(v.trust),
      });
    } else if (p.teamId !== v.teamId && !p.isUser && !p.retired && p.rlcCoop == null) {
      btn("sign", L("Der Org vorschlagen", "Suggest him to the org"));
      line = t(L("Die Org entscheidet nach Budget, Rating und wie gut ihr euch versteht.", "The org decides by budget, rating and how well you get on."));
    } else return "";
    const whyLine = (v.why && Object.values(v.why).find((w) => w)) || "";
    return (
      `<div class="sv-pp"><div class="sv-pp-k">${esc(t(L("Dein Vorschlag an Trainer und Org", "Your proposal to the coach and the org")))}</div>` +
      `<div class="sv-pp-row">${buttons.join("")}</div><div class="sv-pp-note">${esc(line)}</div>` +
      (buttons.every((b) => b.includes(" disabled")) && whyLine ? `<div class="sv-pp-note dim">${esc(whyLine)}</div>` : "") +
      `</div>`
    );
  }
  const signed = (/** @type {number} */ n) => (n > 0 ? "+" : "") + Math.round(n || 0);

  try {
    ctx.hooks.around("hub:playerModalHtml", (/** @type {Function} */ next, /** @type {any} */ p, /** @type {any[]} */ ...rest) => {
      const html = next(p, ...rest);
      try {
        const v = view();
        // a national team's profile is not about the club
        if (!v || !p || rest[0] || p.id === v.userId || typeof html !== "string") return html;
        const row = profileRow(p, v);
        if (!row) return html;
        const at = html.lastIndexOf('<div class="btnrow"');
        return at < 0 ? html : html.slice(0, at) + row + html.slice(at);
      } catch (e) {
        ctx.log.warn("player profile:", e);
        return html;
      }
    });
  } catch (e) {
    ctx.log.warn("game window part not found: hub:playerModalHtml (no proposals in the player profile)");
  }

  // ------------------------------------------------------------------ the flow: pick who, ask, show the answer

  /** @param {any} m a mate of the view */
  const mateHint = (m) =>
    t(L("{r} · Chemie {c} · Moral {m}", "{r} · Chemistry {c} · Morale {m}"), { r: m.rating, c: signed(m.chem), m: m.morale }) +
    (m.available ? "" : " · " + t(L("nicht fit", "not fit"))) +
    (m.fav ? " · " + t(L("Liebling des Trainers", "the coach's favourite")) : "");

  /** @param {string} kind @param {number|null} id @param {"chat"|"profile"} from */
  async function run(kind, id, from) {
    const v = view();
    if (!v) return;
    const why = v.why && v.why[kind];
    if (why) {
      ctx.ui.toast(why, "error");
      return;
    }
    const mates = v.mates || [];
    const q = /** @type {any} */ ({ kind });
    if (kind === "start") {
      const bench = mates.filter((m) => !m.starter && m.available);
      q.in =
        id != null
          ? id
          : await ctx.ui.choice({
              title: t(L("Wer soll spielen?", "Who should play?")),
              text: t(L("Wähle einen Spieler von der Bank.", "Pick a player from the bench.")),
              options: bench.map((m) => ({ label: m.name, value: m.id, hint: mateHint(m) })),
            });
      if (q.in == null) return;
      const starters = mates.filter((m) => m.starter);
      const out = await ctx.ui.choice({
        title: t(L("Für wen?", "Instead of whom?")),
        text: t(L("Wen soll er ersetzen? Oder lass den Trainer entscheiden.", "Whom should he replace? Or let the coach decide.")),
        options: [
          ...starters.map((m) => ({ label: m.name, value: m.id, hint: mateHint(m) })),
          { label: t(L("Der Trainer soll entscheiden", "Let the coach decide")), value: -1, hint: t(L("Er nimmt seinen schwächsten Starter raus.", "He takes out his weakest starter.")) },
        ],
      });
      if (out == null) return;
      q.out = out === -1 ? null : out;
    } else if (kind === "bench" || kind === "release") {
      const pool = kind === "bench" ? mates.filter((m) => m.starter) : mates;
      q.out =
        id != null
          ? id
          : await ctx.ui.choice({
              title: kind === "bench" ? t(L("Wer soll auf die Bank?", "Who should sit out?")) : t(L("Wen soll die Org abgeben?", "Whom should the org let go?")),
              options: pool.map((m) => ({ label: m.name, value: m.id, hint: mateHint(m) })),
            });
      if (q.out == null) return;
    } else if (kind === "sign") {
      if (id != null) q.in = id;
      else {
        let list = [];
        try {
          list = (await ctx.invoke("candidates")) || [];
        } catch (e) {
          ctx.ui.toast(String((e && e.message) || e), "error");
          return;
        }
        if (!list.length) {
          ctx.ui.toast(t(L("Gerade passt niemand, der euch besser macht und bezahlbar ist.", "Nobody affordable who would make you better right now.")));
          return;
        }
        q.in = await ctx.ui.choice({
          title: t(L("Wen soll die Org holen?", "Whom should the org sign?")),
          text: t(L("Spieler, die euch besser machen würden, die besten Kandidaten zuerst.", "Players who would make you better, the best fits first.")),
          options: list.map((c) => ({
            label: c.name,
            value: c.id,
            hint:
              `${c.rating} · ${c.club || t(L("vereinslos", "free agent"))}` +
              (c.value ? ` · ${ctx.ui.money(c.value)}` : "") +
              ` · ${t(L("Chemie", "Chemistry"))} ${signed(c.chem)}`,
          })),
        });
        if (q.in == null) return;
      }
    }
    let res = null;
    try {
      res = await ctx.invoke("ask", q);
    } catch (e) {
      const msg = String((e && e.message) || e);
      ctx.ui.toast(msg.startsWith("locked:") ? t(L("Nicht während eines Spiels.", "Not during a match.")) : msg, "error");
      return;
    }
    if (!res || !res.ok) {
      ctx.ui.toast((res && res.error) || t(L("Das ging nicht durch.", "That did not go through.")), "error");
      return;
    }
    if (from === "profile") {
      const close = ctx.game.get("closeModal");
      if (typeof close === "function") close();
    }
    await ctx.game.refresh();
    if (from === "profile") {
      const title =
        res.outcome === "yes"
          ? t(L("Der Trainer sagt ja", "The coach says yes"))
          : res.outcome === "trial"
            ? t(L("Eine Serie zum Testen", "One series to try"))
            : res.outcome === "pending"
              ? t(L("Die Org prüft es", "The org is looking at it"))
              : t(L("Der Trainer sagt nein", "The coach says no"));
      ctx.ui.notify({ kicker: t(L("Trainer-Chat", "Coach chat")), title, text: res.reply || "" });
    }
  }

  // our buttons live in the game's screens: catch their clicks (window, capture) before any game handler looks at them
  window.addEventListener(
    "click",
    (e) => {
      const el = /** @type {HTMLElement|null} */ (e.target && /** @type {any} */ (e.target).closest ? /** @type {any} */ (e.target).closest("[data-sv]") : null);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      if (/** @type {HTMLButtonElement} */ (el).disabled) return;
      const kind = String(el.dataset.sv || "");
      const id = el.dataset.svId != null && el.dataset.svId !== "" ? Number(el.dataset.svId) : null;
      run(kind, id, el.closest(".sv-pp") ? "profile" : "chat").catch((err) => ctx.log.error("squad voice:", err));
    },
    true
  );
};
