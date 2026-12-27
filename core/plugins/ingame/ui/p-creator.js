"use strict";

/**
 * The creator career (creator-career) and the clips of Rocket League (clips): scenes to post, what is online, the week,
 * brand deals; the recording's switch, the clips as films, and cutting a montage. Blocks with ig.more come from
 * ui/p-career.js.
 */
module.exports = function activate(ctx) {
  const ig = ctx.ig;
  if (!ig || !ig.more) return;
  const { h, L, t } = ig;
  const { btns, chip, dial, dialKey, ask } = ig.more;
  const say = (r) => {
    if (!r || !r.ok) throw new Error((r && r.error) || t(L("Das hat nicht geklappt", "That did not work")));
    return r;
  };
  const num = (n) => ctx.ui.number(Math.round(n || 0));

  // ------------------------------------------------------------------ the creator career

  const CC = () => RLC.creatorCareer;
  let set = []; // the scenes of the next montage
  const send = (page, platform, moments) => page.do(async () => (say(await CC().call("post", { platform, moments })), (set = [])), L("Ist online", "It is online"));

  ig.own("creator-career.main", {
    place: "social",
    mid: true,
    title: L("Creator-Karriere", "Creator career"),
    when: () => !!ig.career() && !!CC(),
    load: async () => {
      const v = await CC().view();
      if (!v || !v.ok) return null;
      set = set.filter((id) => v.moments.some((m) => m.id === id));
      return v;
    },
    sig: (v) => [v, set],
    sub: (v) => (v ? t(L("{n} Follower auf allen Kanälen", "{n} followers on all channels"), { n: num(v.total) }) : ""),
    parts: (v) => [{ id: "scenes", title: L("Szenen", "Scenes"), badge: v.moments.length || null }, { id: "online", title: L("Online", "Online") }, { id: "week", title: L("Woche & Deals", "Week & deals"), badge: v.deals.filter((d) => d.status === "offer").length || null }, { id: "next", title: L("Meilensteine", "Milestones") }],
    view(v, part, page) {
      if (part === "online") return online(v);
      if (part === "week") return week(v, page);
      if (part === "next") return next(v);
      return scenes(v, page);
    },
  });

  function scenes(v, page) {
    if (!v.moments.length) return { left: { nodes: ig.empty("play", L("Noch keine Szenen", "No scenes yet"), L("Tore, Paraden und Titel aus deinen Matches erscheinen hier.", "Goals, saves and titles of your matches show up here.")) } };
    const many = set.length >= v.rules.montageMin;
    const pick = (m) => ((set = set.includes(m.id) ? set.filter((x) => x !== m.id) : set.length < v.rules.montageMax ? set.concat(m.id) : set), page.draw());
    const where = async (m) => {
      const to = await ctx.ui.choice({ title: m.title, text: L("Wo postest du die Szene?", "Where do you post the scene?"), options: [{ label: "TikTok", value: "tiktok", kind: "primary" }, { label: "YouTube Shorts", value: "shorts" }, { label: "Y", value: "y" }, { label: L("Zurück", "Back"), value: null }] });
      if (to) await send(page, to, [m.id]);
    };
    const barOf = (m) =>
      set.length
        ? { say: [t(L("{n} für eine Montage", "{n} for a montage"), { n: set.length })], cta: { key: "cc/make", icon: "play", title: L("Montage posten", "Post the montage"), off: !many, sub: many ? null : t(L("Mindestens {n}", "At least {n}"), { n: v.rules.montageMin }), run: () => send(page, "montage", set) }, more: [ig.btn2("cc/pick", set.includes(m.id) ? "close" : "plus", set.includes(m.id) ? L("Herausnehmen", "Take out") : L("Dazunehmen", "Add"), () => pick(m))] }
        : { say: [m.title], cta: { key: "cc/post", icon: "play", title: L("Posten", "Post"), run: () => where(m) }, more: [ig.btn2("cc/pick", "plus", L("Für eine Montage", "For a montage"), () => pick(m))] };
    const ld = ig.listDetail({
      id: "cc/scenes", items: v.moments, key: (m) => m.id,
      row: (m) => ({ cls: set.includes(m.id) ? "c-chosen" : "", art: ctx.icon(CC().ICON[m.kind] || "play", 30), title: m.title, sub: [m.event, m.dateText].filter(Boolean).join(" · "), side: set.includes(m.id) ? h("strong", null, String(set.indexOf(m.id) + 1)) : h("span", { class: "g-stars" }, CC().stars(m.stars)) }),
      detail: (m) => ig.panel(m.title, ig.kv([[L("Wie sehenswert", "How good to watch"), CC().stars(m.stars)], m.score ? [L("Spielstand", "Score"), `${m.score[0]}:${m.score[1]}`] : null, [L("Bleibt interessant", "Stays interesting"), t(m.daysLeft === 1 ? L("noch 1 Tag", "1 more day") : L("noch {n} Tage", "{n} more days"), { n: m.daysLeft })], m.clip ? [L("Als Video da", "There as a video"), t(L("Ja", "Yes")), "good"] : null]), ig.line(v.postsToday >= v.rules.perDay ? L("Heute hast du schon viel gepostet: Weitere Clips sehen nur noch wenige.", "You posted a lot today: few people will see another clip.") : L("Frisch gepostet bringt eine Szene am meisten.", "A scene brings the most when it is fresh."), "dim")),
      onPick: (m) => ig.barNow(barOf(m)),
      run: (m) => (set.length ? pick(m) : where(m)),
    });
    return { left: { nodes: ig.scroll("cc/scenes", ld.list) }, right: { nodes: ld.detail }, bar: barOf(ld.at()) };
  }

  function online(v) {
    if (!v.posts.length) return { left: { nodes: ig.empty("pulse", L("Noch nichts gepostet", "Nothing posted yet")) } };
    const ld = ig.listDetail({
      id: "cc/online", items: v.posts, key: (p) => p.id,
      row: (p) => ({ title: p.title, sub: `${p.where} · ${p.dateText}`, side: h("span", { class: "pt-up" }, h("b", null, num(p.views)), h("small", null, t(CC().FATE[p.fate] ? CC().FATE[p.fate][0] : L("Aufrufe", "views")))) }),
      detail: (p) => [ig.panel(p.title, ig.big([{ label: L("Aufrufe", "Views"), value: num(p.views) }, { label: L("Likes", "Likes"), value: num(p.likes) }, { label: L("Neue Follower", "New followers"), value: "+" + num(p.gained) }])), p.texts.length ? ig.panel(t(L("{n} Kommentare", "{n} comments"), { n: num(p.comments) }), p.texts.slice(0, 5).map((c) => ig.line(`${c.name}  ${c.text}`))) : null],
    });
    return { left: { nodes: ig.scroll("cc/online", ld.list) }, right: { nodes: ld.detail } };
  }

  function week(v, page) {
    const task = (k) => t(v.tasks[k]);
    const w = v.week;
    const answer = (d, yes) => page.do(async () => say(await CC().call("deal", { id: d.id, yes })), yes ? L("Abgemacht", "Agreed") : L("Abgelehnt", "Turned down"));
    const open = async (d) => {
      if (d.status !== "offer") return;
      const yes = await ctx.ui.choice({ title: d.brand, text: t(L("{money} für {n} {what} in {days} Tagen. Schaffst du es nicht, gibt es nichts, und andere Marken fragen eine Weile nicht an.", "{money} for {n} {what} in {days} days. If you do not make it there is nothing, and other brands will not ask for a while."), { money: ctx.ui.money(d.pay, { full: true }), n: d.n, what: task(d.task), days: d.days }), options: [{ label: L("Annehmen", "Accept"), value: 1, kind: "primary" }, { label: L("Ablehnen", "Decline"), value: 0 }, { label: L("Später", "Later"), value: null }] });
      if (yes != null) await answer(d, !!yes);
    };
    return {
      left: {
        title: L("Werbedeals", "Brand deals"),
        nodes: v.deals.length
          ? h("div", { class: "g-cards g-rows" }, v.deals.map((d, i) => ig.row({ key: "cc/d" + d.id, i, first: !i, art: ctx.icon("briefcase", 30), title: `${d.brand} · ${ctx.ui.money(d.pay, { full: true })}`, sub: d.status === "open" ? t(L("{a} von {b} {what}, bis {date}", "{a} of {b} {what}, until {date}"), { a: d.done, b: d.n, what: task(d.task), date: d.untilText }) : t(L("{n} {what} in {days} Tagen", "{n} {what} in {days} days"), { n: d.n, what: task(d.task), days: d.days }), side: d.status === "offer" ? chip(L("Anfrage", "Request"), "gold") : `${d.done} / ${d.n}`, run: d.status === "offer" ? () => open(d) : undefined })))
          : ig.empty("briefcase", L("Gerade keine Anfrage", "No request right now"), v.total < v.dealMin ? t(L("Marken fragen ab {n} Followern auf allen Kanälen an.", "Brands ask from {n} followers on all channels on."), { n: num(v.dealMin) }) : null),
      },
      right: {
        nodes: ig.panel(L("Diese Woche", "This week"), Object.keys(w.goals).map((k) => ig.meter(task(k), Math.min(1, (w.done[k] || 0) / w.goals[k]), `${Math.min(w.goals[k], w.done[k] || 0)} / ${w.goals[k]}`)), ig.line(w.paid ? L("Geschafft: Alle deine Kanäle wachsen.", "Done: every channel of yours grows.") : t(w.daysLeft === 1 ? L("Noch 1 Tag. Alles geschafft: Alle deine Kanäle wachsen.", "1 day left. All done: every channel of yours grows.") : L("Noch {n} Tage. Alles geschafft: Alle deine Kanäle wachsen.", "{n} days left. All done: every channel of yours grows."), { n: w.daysLeft }), "dim"), w.streak ? ig.line(t(w.streak === 1 ? L("1 Woche geschafft", "1 week done") : L("{n} Wochen am Stück geschafft", "{n} weeks in a row"), { n: w.streak })) : null, v.load && v.load.loss > 0 ? ig.line(t(L("Viel Content: Dein Training bringt {n} % weniger.", "A lot of content: your training brings {n}% less."), { n: Math.round(v.load.loss * 100) }), "g-warn") : null),
      },
    };
  }

  const next = (v) => ({
    left: { nodes: ig.panel(L("Als Nächstes", "Coming up"), v.next.map((m) => ig.meter(m.name, Math.min(1, m.now / m.at), `${num(m.now)} / ${num(m.at)}`))) },
    right: { nodes: ig.panel(L("Schon da", "You have"), v.have.length ? v.have.map((m) => ig.line(m.name)) : ig.line(L("Noch keiner. Der erste kommt schnell.", "None yet. The first one comes soon."), "dim")) },
  });

  // ------------------------------------------------------------------ clips and montages

  const X = () => RLC.clips;
  let list = [];
  const act = (page, name, p, ok) => page.do(async () => say(await X().call(name, p)), ok);

  ig.own("clips.main", {
    place: "social",
    mid: true,
    title: L("Clips", "Clips"),
    when: () => !!X(),
    every: 3000,
    load: async () => {
      const v = await X().view();
      if (!v || !v.ok) return null;
      list = list.filter((id) => v.clips.some((c) => c.id === id));
      return v;
    },
    // a film that plays must not start anew because of a number: only what is seen counts
    sig: (v, part) => [v.clips.map((c) => [c.id, c.star, !!c.thumb]), v.on, v.recording, v.problem, v.montages.map((m) => [m.id, m.there]), v.job && (part === "make" ? Math.round(v.job.p * 50) : v.job.id), list, X().opts],
    sub: (v) => (v ? (v.recording ? L("Die Aufnahme läuft", "Recording") : v.on ? L("Das nächste Match wird aufgenommen", "The next match is recorded") : L("Die Aufnahme ist aus", "Recording is off")) : ""),
    parts: (v) => [{ id: "clips", title: L("Clips", "Clips"), badge: v.clips.length || null }, { id: "make", title: L("Montage", "Montage"), badge: list.length || null }, { id: "films", title: L("Filme", "Films"), badge: v.montages.length || null }],
    view(v, part, page) {
      if (part === "make") return make(v, page);
      if (part === "films") return films(v, page);
      return clips(v, page);
    },
    action: (a) => dialKey(a),
  });

  const recordRow = (v, page) => ig.row({ key: "cl/on", first: !v.clips.length, art: ctx.icon("pulse", 30), title: L("Matches aufnehmen", "Record matches"), sub: v.problem || (v.on ? L("Nur Rocket League, nur Matches des Hubs", "Only Rocket League, only the hub's matches") : L("Tore und Paraden werden zu Clips", "Goals and saves become clips")), side: h("i", { class: ["c-switch", v.on && "on"] }), off: !v.available, run: () => act(page, "record", { on: !v.on }) });
  const film = (parts) => h("div", { class: "g-panel g-glass cc-film" }, X().player(parts));

  function clips(v, page) {
    if (!v.clips.length) return { left: { nodes: h("div", { class: "g-cards g-rows" }, recordRow(v, page)) }, right: { nodes: ig.empty("play", L("Noch keine Clips", "No clips yet"), v.on ? L("Spiel ein Match: Deine Tore und Paraden landen hier.", "Play a match: your goals and saves land here.") : L("Schalte die Aufnahme ein und spiel ein Match.", "Switch the recording on and play a match.")) } };
    const take = (c) => ((list = list.includes(c.id) ? list.filter((x) => x !== c.id) : list.length < v.limits.max ? list.concat(c.id) : list), page.draw());
    const del = async (c) => (await ask(L("Clip löschen?", "Delete the clip?"), L("Er ist dann weg.", "It is gone then."), L("Löschen", "Delete"), "danger")) && act(page, "delete", { id: c.id }, L("Gelöscht", "Deleted"));
    const ld = ig.listDetail({
      id: "cl/clips", items: v.clips, key: (c) => c.id,
      row: (c) => ({ cls: list.includes(c.id) ? "cc-clip c-chosen" : "cc-clip", art: c.thumb ? h("span", { class: "cc-thumb", style: { backgroundImage: `url("${c.thumb}")` } }) : ctx.icon("play", 30), title: [c.star ? "★" : null, c.name, c.player].filter(Boolean).join(" · "), sub: X().lineOf(c), side: list.includes(c.id) ? h("strong", null, String(list.indexOf(c.id) + 1)) : null }),
      detail: (c) => [film(c.parts), btns(ig.btn2("cl/star", "star", c.star ? L("Markierung weg", "Unmark") : L("Markieren", "Mark"), () => act(page, "star", { id: c.id })), ig.btn2("cl/del", "close", L("Löschen", "Delete"), () => del(c)))],
      run: take,
    });
    return {
      left: { nodes: [h("div", { class: "g-cards g-rows" }, recordRow(v, page)), ig.scroll("cl/clips", ld.list)] },
      right: { nodes: ld.detail },
      bar: { say: [list.length ? t(L("{n} für die Montage gewählt", "{n} chosen for the montage"), { n: list.length }) : t(L("Clips wählen", "Choose clips"))], cta: { key: "cl/next", icon: "forward", title: L("Zur Montage", "To the montage"), off: list.length < v.limits.min, run: () => page.go("make") }, more: [ig.btn2("cl/best", "star", L("Beste wählen", "Choose the best"), () => ((list = v.best.slice()), page.draw()))] },
    };
  }

  function make(v, page) {
    if (v.job) return { left: { nodes: ig.panel(v.job.title, ig.meter(L("Wird geschnitten", "Being cut"), v.job.p), ig.line(L("Das dauert so lange, wie der Film lang ist. Du kannst weiterspielen.", "It takes as long as the film is. You can go on playing."), "dim")) }, bar: { say: [v.job.title], cta: { key: "cl/stop", icon: "close", title: L("Abbrechen", "Cancel"), run: () => act(page, "cancel", {}) } } };
    const o = X().opts;
    const turn = (key, label, values, names, k, first) => {
      const i = Math.max(0, values.indexOf(o[k]));
      return dial({ key, first, label, value: names[i], step: (n) => ((o[k] = values[(i + n + values.length) % values.length]), page.draw()) });
    };
    const flip = (key, title, k) => ig.row({ key, title, side: h("i", { class: ["c-switch", o[k] && "on"] }), run: () => ((o[k] = !o[k]), page.draw()) });
    const ready = list.length >= v.limits.min;
    return {
      left: {
        nodes: h("div", { class: "g-cards g-rows" },
          turn("cl/size", L("Auflösung", "Resolution"), [0, ...v.sizes], [t(L("Automatisch ({n}p)", "Automatic ({n}p)"), { n: v.auto.size }), ...v.sizes.map((s) => (s === 2160 ? "4K" : `${s}p`))], "size", true),
          turn("cl/fps", L("Bilder pro Sekunde", "Frames per second"), [0, ...v.rates], [t(L("Automatisch ({n})", "Automatic ({n})"), { n: v.auto.fps }), ...v.rates.map(String)], "fps"),
          turn("cl/music", L("Musik", "Music"), ["", ...v.music.map((m) => m.id)], [t(L("Keine", "None")), ...v.music.map((m) => m.title)], "music"),
          flip("cl/slow", L("Zeitlupe im besten Moment", "Slow motion at the best moment"), "slow"),
          flip("cl/cinema", L("Kinoformat", "Cinema picture"), "cinema"),
          v.sound ? flip("cl/sound", L("Ton der Clips", "Sound of the clips"), "sound") : null),
      },
      right: { nodes: ig.panel(t(L("{n} Clips", "{n} clips"), { n: list.length }), list.length ? list.map((id, i) => ((c) => ig.line(`${i + 1}. ${[c.name, c.player].filter(Boolean).join(" · ")}  ${X().mmss(c.dur)}`))(v.clips.find((c) => c.id === id))) : ig.line(t(L("Wähle bei den Clips mindestens {n} aus.", "Choose at least {n} among the clips."), { n: v.limits.min }), "dim")) },
      bar: { say: [t(L("Kommt in deine Videos", "Goes to your videos"))], cta: { key: "cl/make", icon: "play", title: L("Montage schneiden", "Cut the montage"), off: !ready || !v.available, run: () => page.do(async () => (say(await X().call("montage", { ...o, clips: list })), (list = [])), L("Wird geschnitten", "Being cut")) }, more: [ig.btn2("cl/best", "star", L("Beste wählen", "Choose the best"), () => ((list = v.best.slice()), page.draw()))] },
    };
  }

  function films(v, page) {
    if (!v.montages.length) return { left: { nodes: ig.empty("play", L("Noch keine Montage", "No montage yet")) } };
    const ld = ig.listDetail({
      id: "cl/films", items: v.montages, key: (m) => m.id,
      row: (m) => ({ art: ctx.icon("play", 30), title: m.title, sub: m.there ? `${X().mmss(m.seconds)} · ${m.mb} MB` : L("Verschoben oder gelöscht", "Moved or deleted") }),
      detail: (m) => (m.there ? [film([{ src: m.src }]), ig.line(m.file, "dim"), btns(ig.btn2("cl/show", "forward", L("Im Ordner zeigen", "Show in folder"), () => act(page, "folder", { id: m.id })))] : ig.line(L("Die Datei wurde verschoben oder gelöscht.", "The file was moved or deleted."), "dim")),
    });
    return { left: { nodes: ig.scroll("cl/films", ld.list) }, right: { nodes: ld.detail } };
  }
};
