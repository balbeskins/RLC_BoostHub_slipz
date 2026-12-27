"use strict";

/**
 * Creator career (window): Career > Creator. Left the scenes of the last matches and what to do with the chosen one,
 * in the middle what is online, right the week, the deals and the next milestones.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const kit = ctx.ui.kit;
  const L = (de, en) => ({ de, en });
  const t = (x, vars) => ctx.t(x, vars);
  const nice = (n) => ctx.ui.number(Math.round(n || 0));
  const TAB = "creator-career.main";

  const WHERE = { tiktok: "TikTok", shorts: "YouTube Shorts", y: "Y", montage: L("Montage", "Montage") };
  const ICON = { title: "trophy", otGoal: "star", zeroGoal: "clock", lateGoal: "clock", hatTrick: "star", epicSave: "target", wall: "target", goal: "play", save: "target", demo: "pulse", funny: "chat" };
  const FATE = { viral: [L("Viral", "Viral"), "gold"], flop: [L("Kaum gesehen", "Hardly seen"), ""] };

  let cache = null;
  /** the scenes picked for a montage, in their order */
  let picked = [];
  let busy = false;
  let openPost = null;

  async function load() {
    try {
      const v = await ctx.invoke("view");
      cache = v && v.ok ? v : null;
    } catch (e) {
      ctx.log.warn("creator career view failed:", e);
    }
    if (cache) picked = picked.filter((id) => cache.moments.some((m) => m.id === id));
    return cache;
  }
  async function act(name, payload, ok) {
    if (busy) return null;
    busy = true;
    let r = null;
    try {
      r = await ctx.invoke(name, payload);
      if (r && r.ok) ctx.ui.toast(ok(r));
      else ctx.ui.toast((r && r.error) || t(L("Das hat nicht geklappt.", "That did not work.")), "error");
    } catch (e) {
      ctx.ui.toast(e.message, "error");
    }
    busy = false;
    await load();
    ctx.ui.refresh();
    return r;
  }
  const post = (platform, ids) => act("post", { platform, moments: ids }, (r) => (picked = [], t(L("Online: {title}", "Online: {title}"), { title: r.title })));
  const deal = (d, yes) => act("deal", { id: d.id, yes }, () => (yes ? t(L("Abgemacht mit {b}", "Agreed with {b}"), { b: d.brand }) : t(L("Abgelehnt", "Turned down"))));
  const toggle = (id) => (picked = picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < cache.rules.montageMax ? picked.concat(id) : picked);
  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);

  // ------------------------------------------------------------------ the parts of the page

  function scenes(v) {
    const rows = v.moments.map((m) =>
      h(
        "button",
        { class: ["cc-row", picked.includes(m.id) && "on"], "data-focus-key": `cc/m/${m.id}`, onclick: () => (toggle(m.id), ctx.ui.refresh()) },
        h("span", { class: "cc-ic" }, ctx.icon(ICON[m.kind] || "play", 20)),
        h("span", { class: "cc-t" }, h("b", null, m.title), h("small", null, [m.event, m.dateText, m.daysLeft <= 5 ? t(m.daysLeft === 1 ? L("noch 1 Tag", "1 day left") : L("noch {n} Tage", "{n} days left"), { n: m.daysLeft }) : null].filter(Boolean).join(" · "))),
        m.clip ? h("span", { class: "rlc-chip ok" }, t(L("Video", "Video"))) : null,
        h("span", { class: "cc-stars", title: t(L("Wie sehenswert", "How good to watch")) }, stars(m.stars))
      )
    );
    const one = picked.length === 1 ? picked : null;
    const many = picked.length >= v.rules.montageMin;
    const hint = !picked.length
      ? L("Wähle eine Szene zum Posten, oder mehrere für eine Montage.", "Choose a scene to post, or several for a montage.")
      : picked.length > 1 && !many
        ? t(L("Noch {n} für eine Montage.", "{n} more for a montage."), { n: v.rules.montageMin - picked.length })
        : v.postsToday >= v.rules.perDay
          ? L("Heute hast du schon viel gepostet: Weitere Clips sehen nur noch wenige.", "You posted a lot today: few people will see another clip.")
          : L("Ein guter Moment, frisch gepostet, bringt am meisten.", "A good moment, posted fresh, brings the most.");
    return kit.card({
      title: L("Szenen aus deinen Matches", "Scenes of your matches"),
      icon: "play",
      chip: String(v.moments.length),
      className: "cc-scenes",
      body: v.moments.length
        ? [
            h("div", { class: "cc-list" }, rows),
            h(
              "div",
              { class: "cc-act" },
              kit.button("TikTok", { small: true, key: "cc/tiktok", kind: one ? "gold" : "", disabled: busy || !one, onClick: () => post("tiktok", one) }),
              kit.button("YouTube Shorts", { small: true, key: "cc/shorts", disabled: busy || !one, onClick: () => post("shorts", one) }),
              kit.button("Y", { small: true, key: "cc/y", disabled: busy || !one, onClick: () => post("y", one) }),
              kit.button(t(L("Montage auf YouTube ({n})", "Montage on YouTube ({n})"), { n: picked.length }), { small: true, key: "cc/montage", kind: many ? "gold" : "", disabled: busy || !many, onClick: () => post("montage", picked) })
            ),
            h("p", { class: "cc-hint" }, t(hint)),
          ]
        : kit.empty({ size: "inline", text: L("Noch keine Szenen. Tore, Paraden und Titel aus deinen Matches erscheinen hier.", "No scenes yet. Goals, saves and titles of your matches show up here.") }),
    });
  }

  function online(v) {
    return kit.card({
      title: L("Online", "Online"),
      icon: "pulse",
      className: "cc-online",
      body: v.posts.length
        ? h(
            "div",
            { class: "cc-list" },
            v.posts.map((p) =>
              h(
                "div",
                { class: "cc-post" },
                h(
                  "button",
                  { class: "cc-row", "data-focus-key": `cc/p/${p.id}`, "aria-expanded": String(openPost === p.id), onclick: () => ((openPost = openPost === p.id ? null : p.id), ctx.ui.refresh()) },
                  h("span", { class: "cc-t" }, h("b", null, p.title), h("small", null, `${p.where} · ${p.dateText}`)),
                  FATE[p.fate] ? h("span", { class: ["rlc-chip", FATE[p.fate][1]] }, t(FATE[p.fate][0])) : null,
                  h("span", { class: "cc-n" }, h("b", { class: "num" }, nice(p.views)), h("small", null, t(L("Aufrufe", "views"))))
                ),
                openPost === p.id
                  ? h(
                      "div",
                      { class: "cc-more" },
                      h("p", null, t(L("{l} Likes · {c} Kommentare · +{f} Follower", "{l} likes · {c} comments · +{f} followers"), { l: nice(p.likes), c: nice(p.comments), f: nice(p.gained) })),
                      p.texts.map((c) => h("p", { class: "cc-c" }, h("b", null, c.name), " ", c.text, h("small", null, ` ♥ ${nice(c.likes)}`)))
                    )
                  : null
              )
            )
          )
        : kit.empty({ size: "inline", text: L("Noch nichts gepostet.", "Nothing posted yet.") }),
    });
  }

  function side(v) {
    const task = (k) => t(v.tasks[k]);
    const w = v.week;
    const week = kit.card({
      title: L("Diese Woche", "This week"),
      icon: "calendar",
      chip: w.paid ? L("Geschafft", "Done") : t(w.daysLeft === 1 ? L("noch 1 Tag", "1 day left") : L("noch {n} Tage", "{n} days left"), { n: w.daysLeft }),
      chipKind: w.paid ? "ok" : "",
      body: [
        Object.keys(w.goals).map((k) => h("div", { class: "cc-goal" }, h("span", null, task(k)), h("b", { class: "num" }, `${Math.min(w.goals[k], w.done[k] || 0)} / ${w.goals[k]}`), kit.progress(Math.min(1, (w.done[k] || 0) / w.goals[k])))),
        h("p", { class: "cc-hint" }, w.streak ? t(w.streak === 1 ? L("1 Woche geschafft. Mit jeder weiteren am Stück wachsen deine Kanäle stärker.", "1 week done. Every further one in a row makes your channels grow more.") : L("{n} Wochen am Stück geschafft. Mit jeder weiteren wachsen deine Kanäle stärker.", "{n} weeks in a row. Every further one makes your channels grow more."), { n: w.streak }) : t(L("Schaffst du alle Ziele, wachsen alle deine Kanäle.", "Reach all of them and every channel of yours grows."))),
        v.load && v.load.loss > 0 ? h("p", { class: "cc-warn" }, t(L("Viel Content diese Woche: Dein Training bringt {n} % weniger.", "A lot of content this week: your training brings {n}% less."), { n: Math.round(v.load.loss * 100) })) : null,
      ],
    });
    const deals = kit.card({
      title: L("Werbedeals", "Brand deals"),
      icon: "briefcase",
      body: v.deals.length
        ? v.deals.map((d) =>
            h(
              "div",
              { class: "cc-deal" },
              h("div", { class: "cc-t" }, h("b", null, `${d.brand} · ${ctx.ui.money(d.pay, { full: true })}`), h("small", null, d.status === "open" ? t(L("{a} von {b} {what} · bis {date}", "{a} of {b} {what} · until {date}"), { a: d.done, b: d.n, what: task(d.task), date: d.untilText }) : t(L("{n} {what} in {days} Tagen · Anfrage bis {date}", "{n} {what} in {days} days · request until {date}"), { n: d.n, what: task(d.task), days: d.days, date: d.untilText }))),
              d.status === "offer" ? h("div", { class: "cc-act" }, kit.button(L("Annehmen", "Accept"), { small: true, key: `cc/d/${d.id}/yes`, disabled: busy, onClick: () => deal(d, true) }), kit.button(L("Ablehnen", "Decline"), { small: true, kind: "ghost", key: `cc/d/${d.id}/no`, disabled: busy, onClick: () => deal(d, false) })) : kit.progress(d.done / d.n)
            )
          )
        : h("p", { class: "cc-hint" }, v.total < v.dealMin ? t(L("Marken fragen ab {n} Followern auf allen Kanälen an.", "Brands ask from {n} followers on all channels on."), { n: nice(v.dealMin) }) : t(L("Gerade keine Anfrage.", "No request right now."))),
    });
    const next = kit.card({
      title: L("Nächste Meilensteine", "Next milestones"),
      icon: "medal",
      body: [
        v.next.map((m) => h("div", { class: "cc-goal" }, h("span", null, t(m.name)), h("b", { class: "num" }, `${nice(m.now)} / ${nice(m.at)}`), kit.progress(Math.min(1, m.now / m.at)))),
        v.have.length ? h("p", { class: "cc-hint" }, t(L("Schon da: {list}", "You have: {list}"), { list: v.have.map((m) => t(m.name)).join(", ") })) : null,
      ],
    });
    return h("div", { class: "cc-side" }, week, deals, next);
  }

  function draw(el, v, api) {
    if (api && api.head) api.head({ sub: t(L("{n} Follower auf allen Kanälen · TikTok {t}", "{n} followers on all channels · TikTok {t}"), { n: nice(v.total), t: nice(v.reach.tiktok) }) });
    el.append(h("div", { class: "cc-stage" }, scenes(v), online(v), side(v)));
  }

  ctx.ui.addTab({
    id: TAB,
    section: "career",
    order: 41,
    title: L("Creator", "Creator"),
    pageTitle: L("Creator-Karriere", "Creator career"),
    subtitle: L("Clips posten, wachsen, Werbedeals.", "Post clips, grow, brand deals."),
    visible: () => !!(ctx.game.snapshot() || {}).career && !!ctx.snapshot(),
    badge: () => (ctx.snapshot() || {}).offers || 0,
    render(el, api) {
      const root = h("div", { class: "cc-root" });
      el.append(root);
      const before = JSON.stringify(cache);
      if (cache) draw(root, cache, api);
      else root.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }));
      load().then((v) => {
        if (!root.isConnected || (v && JSON.stringify(v) === before)) return;
        ctx.dom.keepFocus(root, () => {
          root.textContent = "";
          if (v) draw(root, v, api);
          else root.append(kit.empty({ size: "inline", text: L("Dafür braucht es das Plugin Social Hub.", "This needs the Social Hub plugin.") }));
        });
      });
    },
  });
  ctx.on("changed", () => ctx.ui.page === TAB && ctx.ui.refresh());
  ctx.ui.addStyle(CSS);

  // the menu inside Rocket League draws it its own way
  if (typeof RLC !== "undefined") RLC.creatorCareer = { view: () => ctx.invoke("view"), call: (name, p) => ctx.invoke(name, p), ICON, WHERE, FATE, stars };
};

const CSS = `
.cc-stage { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) minmax(300px, 380px); gap: 22px; align-items: start; }
.cc-stage .rlc-card { margin: 0; }
.cc-side { display: flex; flex-direction: column; gap: 22px; min-width: 0; }
.cc-list { display: flex; flex-direction: column; max-height: max(320px, calc(100vh - 430px)); overflow: auto; }
.cc-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px; border: 0; border-top: 1px solid var(--rlc-line); border-radius: 10px; background: none; color: var(--rlc-text); font: inherit; text-align: left; }
.cc-row:hover, .cc-row:focus-visible, .cc-row.gp-focus { background: var(--rlc-gold-soft); }
.cc-row.on { background: rgba(229,180,83,.12); box-shadow: inset 3px 0 0 var(--rlc-gold); }
.cc-ic { flex: none; color: var(--rlc-text-dim); }
.cc-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cc-t b { font-size: 14.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cc-t small, .cc-n small { color: var(--rlc-text-dim); font-size: 12.5px; }
.cc-stars { flex: none; color: var(--rlc-gold); font-size: 12px; letter-spacing: .08em; }
.cc-n { flex: none; display: flex; flex-direction: column; align-items: flex-end; }
.cc-act { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.cc-hint { margin: 10px 0 0; color: var(--rlc-text-faint); font-size: 13px; line-height: 1.45; }
.cc-warn { margin: 10px 0 0; color: var(--rlc-warn); font-size: 13px; line-height: 1.45; }
.cc-more { padding: 4px 10px 12px; color: var(--rlc-text-dim); font-size: 13.5px; }
.cc-more p { margin: 4px 0; }
.cc-c b { color: var(--rlc-text); font-weight: 600; }
.cc-c small { color: var(--rlc-text-faint); }
.cc-goal { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 7px 0; font-size: 14px; }
.cc-goal .rlc-progress { grid-column: 1 / -1; }
.cc-deal { padding: 9px 0; border-top: 1px solid var(--rlc-line); }
.cc-deal:first-child { border-top: 0; }
@media (max-width: 1500px) { .cc-stage { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .cc-side { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); } }
@media (max-width: 1000px) { .cc-stage { grid-template-columns: 1fr; } }
`;
