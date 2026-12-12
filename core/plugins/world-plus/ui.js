"use strict";

/**
 * World plus (game window): one dialog from the avatar menu with the installed packs, their sources and
 * licences (the attribution the packs ask for), problems in packs, and what a new career would get.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const say = (x) => (x && typeof x === "object" ? t(x) : String(x == null ? "" : x));

  ctx.i18n.add({ de: { "World plus": "Welt erweitern", Categories: "Kategorien", Events: "Turniere", "Pictures and Y": "Bilder und Y" } });

  ctx.ui.addStyle(`
.wp-list { display: grid; gap: 10px; }
.wp-pack { padding: 12px 14px; border-radius: 12px; border: 1px solid var(--rlc-line-2); background: rgba(255,255,255,.03); }
.wp-pack b { font-size: 15px; }
.wp-pack small, .wp-note { display: block; color: var(--rlc-text-dim); font-size: 13px; line-height: 1.45; margin-top: 3px; }
.wp-cats { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 12px; }
.wp-bad { border-color: rgba(232,102,95,.5); }
.wp-bad b { color: var(--rlc-bad); }
.wp-h { margin: 16px 0 8px; font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: var(--rlc-gold); font-weight: 700; }
`);

  const CAT = {
    "rl-active": L("Aktive Pros", "Active pros"),
    "rl-legends": L("Legenden", "Legends"),
    creators: L("Creator", "Creators"),
    fortnite: L("Fortnite", "Fortnite"),
    football: L("Fussball", "Football"),
    custom: L("Eigene", "Own"),
  };

  function packCard(p) {
    const s = p.source || {};
    return h(
      "div",
      { class: "wp-pack" },
      h("b", {}, `${say(p.name)} `),
      h("span", { class: "rlc-chip" }, say(CAT[p.category] || p.category)),
      h("small", {}, t(L("{orgs} Orgs · {players} Spieler · {staff} Staff · {pics} Bilder · Version {v}{date} · {where}", "{orgs} orgs · {players} players · {staff} staff · {pics} pictures · version {v}{date} · {where}"), {
        orgs: p.orgs,
        players: p.players,
        staff: p.staff,
        pics: p.photos,
        v: p.version,
        date: p.date ? `, ${p.date}` : "",
        where: p.origin === "user" ? t(L("dein Ordner", "your folder")) : t(L("mitgeliefert", "built in")),
      })),
      h("small", {}, `${t(L("Quelle", "Source"))}: ${s.name || "?"}${s.url ? ` (${s.url})` : ""} · ${t(L("Lizenz", "Licence"))}: ${s.licence || "?"}`),
      s.attribution ? h("small", {}, s.attribution) : null,
      p.description ? h("small", {}, say(p.description)) : null
    );
  }

  function problemCard(p) {
    const bad = p.errors && p.errors.length;
    return h(
      "div",
      { class: "wp-pack" + (bad ? " wp-bad" : "") },
      h("b", {}, p.file),
      h("small", {}, bad ? t(L("Nicht geladen:", "Not loaded:")) : t(L("Geladen, mit Hinweisen:", "Loaded, with notes:"))),
      ...[...(p.errors || []), ...(p.warnings || [])].slice(0, 12).map((i) => h("small", {}, `${i.where && i.where !== p.file ? i.where + ": " : ""}${say(i)}`)),
      p.more ? h("small", {}, t(L("… und {n} weitere", "… and {n} more"), { n: p.more })) : null
    );
  }

  function previewList(title, items) {
    if (!items || !items.length) return null;
    return h("div", {}, h("div", { class: "wp-h" }, say(title)), h("div", { class: "wp-note" }, items.slice(0, 60).join(", ") + (items.length > 60 ? " …" : "")));
  }

  async function showPreview() {
    let r;
    try {
      r = await ctx.invoke("preview");
    } catch (e) {
      ctx.ui.toast(String(e.message || e));
      return;
    }
    const rep = r && r.report;
    ctx.ui.overlay({
      kind: "wide",
      kicker: t(L("Welt erweitern", "World plus")),
      title: t(L("So sieht eine neue Karriere aus", "What a new career gets")),
      text: rep
        ? t(L("{c} Orgs korrigiert, {r} ersetzt, {a} neu, {f} vereinslose Spieler, {x} Creator aus Profi-Kadern.", "{c} orgs corrected, {r} replaced, {a} new, {f} free agents, {x} creators off pro rosters."), {
            c: rep.corrected.length,
            r: rep.replaced.length,
            a: rep.added.length,
            f: rep.freeAgents,
            x: rep.creators.length,
          })
        : t(L("Keine Kategorie mit Packs ist eingeschaltet.", "No category with packs is switched on.")),
      render(body) {
        if (!rep) return;
        const parts = [
          previewList(L("Ersetzt (gibt es nicht mehr)", "Replaced (no longer exist)"), rep.replaced.map((x) => `${x.from} → ${x.to}`)),
          previewList(L("Neue Orgs", "New orgs"), rep.added.map((x) => `${x.name} (${String(x.region).toUpperCase()})`)),
          previewList(L("Korrigiert", "Corrected"), rep.corrected.map((x) => `${x.name} (${x.changes.join(", ")})`)),
          previewList(L("Creator aus Profi-Kadern", "Creators off pro rosters"), rep.creators.map((x) => `${x.name} (${x.from})`)),
          previewList(L("Wechsel", "Moves"), rep.moved.map((x) => `${x.name}: ${x.from} → ${x.to}`)),
          previewList(L("Nicht mehr im Kader", "No longer on a roster"), rep.dropped.map((x) => `${x.name} (${x.from})`)),
          previewList(L("Kein Ersatz in den Packs", "No replacement in the packs"), rep.defunctKept),
        ].filter(Boolean);
        body.append(...parts);
      },
      buttons: [{ label: L("Schliessen", "Close"), kind: "primary" }],
    });
  }

  async function open() {
    let o;
    try {
      o = await ctx.invoke("overview");
    } catch (e) {
      ctx.ui.toast(String(e.message || e));
      return;
    }
    const dlg = ctx.ui.overlay({
      kind: "wide",
      kicker: t(L("Welt erweitern", "World plus")),
      title: t(L("Packs und Quellen", "Packs and sources")),
      text: t(
        L(
          "Packs gelten für neue Karrieren. Eigene Packs kommen in den Ordner {folder}. Kategorien schaltest du in den Einstellungen ein und aus.",
          "Packs apply to new careers. Own packs go into the folder {folder}. Switch categories on and off in the settings."
        ),
        { folder: o.folder || "data\\world-plus" }
      ),
      render(body) {
        body.append(
          h("div", { class: "wp-cats" }, ...o.categories.filter((c) => c.present).map((c) => h("span", { class: "rlc-chip" + (c.on ? " ok" : "") }, `${say(c.label)}: ${c.on ? t(L("an", "on")) : t(L("aus", "off"))}`))),
          h("div", { class: "wp-list" }, ...(o.packs.length ? o.packs.map(packCard) : [h("div", { class: "wp-note" }, t(L("Noch kein Pack da.", "No pack yet.")))]))
        );
        if (o.problems.length) body.append(h("div", { class: "wp-h" }, t(L("Probleme in Packs", "Problems in packs"))), h("div", { class: "wp-list" }, ...o.problems.map(problemCard)));
        if (o.career) {
          body.append(
            h("div", { class: "wp-h" }, t(L("Diese Karriere", "This career"))),
            h("div", { class: "wp-note" }, t(L("{a} neue Orgs, {c} korrigiert, {f} vereinslose Spieler aus den Packs.", "{a} new orgs, {c} corrected, {f} free agents from the packs."), { a: (o.career.added || []).length, c: o.career.corrected || 0, f: o.career.freeAgents || 0 }))
          );
        }
      },
      buttons: [
        { label: L("Vorschau neue Karriere", "Preview a new career"), onClick: () => (showPreview(), false) },
        { label: L("Ordner öffnen", "Open folder"), onClick: () => (ctx.invoke("openFolder").catch(() => null), false) },
        {
          label: L("Neu laden", "Reload"),
          onClick: async () => {
            try {
              await ctx.invoke("reload");
              dlg.close();
              open();
            } catch (e) {
              ctx.ui.toast(String(e.message || e));
            }
            return false;
          },
        },
        { label: L("Schliessen", "Close"), kind: "primary" },
      ],
    });
  }

  ctx.ui.addMenuItem({ id: "world-plus.packs", title: L("Welt erweitern", "World plus"), icon: "globe", order: 5, run: open });
};
