"use strict";

/**
 * Personal staff (game window): Team → Staff (where the manager's club staff is too).
 *  - Home: open decisions (the personal coach against the club coach), what the staff costs a week, one card per role
 *    (who, tier, manner, what they think of you, what they do), the social media manager from the Social Hub, and the
 *    latest messages.
 *  - One page per role: talk (advice, praise, a hard word, a raise, help a team-mate), let them go, and
 *    the candidates of this month.
 */
module.exports = function activate(ctx) {
  const kit = ctx.ui.kit;
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const TAB = "player-staff.staff";
  const ROLES = ["coach", "mental", "physio", "analyst"];

  const ROLE = {
    coach: L("Persönlicher Coach", "Personal coach"),
    mental: L("Mentalcoach", "Mental coach"),
    physio: L("Physio", "Physio"),
    analyst: L("Analyst", "Analyst"),
  };
  const ROLE_TEXT = {
    coach: L("Holt mehr aus deinem Training und trainiert mit deinen Mitspielern.", "Gets more out of your training and trains with your team-mates."),
    mental: L("Hält deinen Kopf ruhig, Niederlagen treffen dich weniger.", "Keeps your head calm, defeats hurt you less."),
    physio: L("Weniger Belastung, fitterer Körper, kürzere Verletzungen.", "Less load, a fitter body, shorter injuries."),
    analyst: L("Bericht vor jeder Serie, an Spieltagen etwas schärfer.", "A report before every series, a little sharper on match days."),
  };
  const ICON = { coach: "dumbbell", mental: "pulse", physio: "check", analyst: "chart" };
  const MANNER = { calm: L("ruhig", "calm"), demanding: L("fordernd", "demanding"), easy: L("locker", "easy-going"), analytical: L("analytisch", "analytical") };
  const TIER = ["", "I", "II", "III"];
  const TALK = {
    advice: L("Um Rat fragen", "Ask for advice"),
    praise: L("Loben", "Praise"),
    push: L("Klare Worte", "A hard word"),
    raise: L("Gehaltserhöhung (+10 %)", "Pay rise (+10 %)"),
  };
  const TALK_TEXT = {
    advice: L("Was gerade an dir auffällt.", "What stands out about you right now."),
    praise: L("Arbeitet dann lieber für dich.", "Makes working for you nicer."),
    push: L("Bei guter Meinung von dir: ein paar Wochen mehr Einsatz. Sonst nur gekränkt.", "With a good opinion of you: more effort for a few weeks. Otherwise only hurt."),
    raise: L("Kostet mehr, bringt deutlich mehr Wertschätzung.", "Costs more, earns a lot more goodwill."),
  };

  ctx.ui.addStyle(`
    .ps-bar { position: relative; height: 6px; border-radius: 3px; background: var(--rlc-line); overflow: hidden; margin: 8px 0 4px; }
    .ps-bar i { position: absolute; top: 0; bottom: 0; background: var(--rlc-gold, #e5b453); }
    .ps-bar i.neg { background: #e0605a; }
    .ps-bar span { position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--rlc-text-dim); opacity: .5; }
    .ps-line { color: var(--rlc-text-dim); font-size: 13px; line-height: 1.45; margin: 2px 0; }
    .ps-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .ps-msg { display: flex; flex-direction: column; gap: 2px; padding: 10px 0; border-top: 1px solid var(--rlc-line); }
    .ps-msg:first-child { border-top: 0; }
    .ps-msg b { font-size: 13px; }
    .ps-msg span { font-size: 14px; }
    .ps-msg small { color: var(--rlc-text-dim); font-size: 12px; }
    .ps-msg.unread b::after { content: " •"; color: var(--rlc-gold, #e5b453); }
  `);

  let data = null;
  let loading = null;
  const snap = () => ctx.snapshot();
  const money = (v) => ctx.ui.money(v, { full: true });

  function load(force) {
    if (loading && !force) return loading;
    loading = ctx.invoke("view").then(
      (v) => {
        data = v;
        loading = null;
        return v;
      },
      (e) => {
        loading = null;
        throw e;
      }
    );
    return loading;
  }
  const reload = () => load(true).then(() => ctx.ui.refresh(), (e) => fail(e));

  const ERR = {
    money: L("Nicht genug Geld auf dem Konto ({cost})", "Not enough money in your wallet ({cost})"),
    cooldown: L("Wieder in {n} Tag(en)", "Again in {n} day(s)"),
    gone: L("Dieser Kandidat ist nicht mehr da", "This candidate is no longer available"),
    mate: L("Wähle einen Mitspieler", "Pick a team-mate"),
  };
  function fail(e, r) {
    const msg = String((e && e.message) || e || "");
    if (msg.startsWith("locked:")) return ctx.ui.toast(L("Nicht während eines Matches", "Not during a match"), "error");
    if (r && ERR[r.error]) return ctx.ui.toast(t(ERR[r.error], { cost: money(r.cost || 0), n: r.left || 0 }), "error");
    ctx.log.warn("staff: " + msg);
    ctx.ui.toast(L("Das hat nicht geklappt", "That did not work"), "error");
  }
  /** run an action, then read everything again; `ok` gets the result */
  function act(name, payload, ok) {
    return ctx.invoke(name, payload).then(
      (r) => {
        if (r && r.ok === false) {
          fail(null, r);
          return;
        }
        if (ok) ok(r);
        reload();
      },
      (e) => fail(e)
    );
  }

  const opinionWord = (o) =>
    o >= 40 ? L("Sehr gut", "Very good") : o >= 10 ? L("Gut", "Good") : o > -10 ? L("Neutral", "Neutral") : o > -30 ? L("Angespannt", "Strained") : L("Kurz vor dem Absprung", "About to leave");
  function bar(o) {
    const v = Math.max(-100, Math.min(100, Number(o) || 0));
    const w = Math.abs(v) / 2;
    return h("div", { class: "ps-bar" }, h("i", { class: v < 0 ? "neg" : "", style: v < 0 ? `right:50%;width:${w}%` : `left:50%;width:${w}%` }), h("span"));
  }
  const pct = (x) => `${Math.round(x * 100)} %`;
  function effectText(p) {
    const e = p.effects || {};
    if (p.role === "coach") return t(L("+{x} aus dem Training", "+{x} from training"), { x: pct(e.training || 0) });
    if (p.role === "mental") return t(L("Kopf +{m} pro Tag, Moral-Verluste −{s}", "Head +{m} a day, morale losses −{s}"), { m: (e.mind || 0).toFixed(1), s: pct(e.soften || 0) });
    if (p.role === "physio") return t(L("Belastung −{f}, Körper +{b} pro Tag, Verletzungen −{s}", "Load −{f}, body +{b} a day, injuries −{s}"), { f: (e.fatigue || 0).toFixed(1), b: (e.fitness || 0).toFixed(1), s: pct(e.shorten || 0) });
    return t(L("+{r} Wertung an Spieltagen, Bericht vor jeder Serie", "+{r} rating on match days, a report before every series"), { r: (e.rating || 0).toFixed(1) });
  }
  const tierChip = (p) => t(L("Stufe {n}", "Tier {n}"), { n: TIER[p.tier] || p.tier });

  // ------------------------------------------------------------------ pages

  const nav = kit.subpages({
    tab: TAB,
    home(body) {
      if (!data) {
        body.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }));
        load().then(() => ctx.ui.refresh(), (e) => fail(e));
        return;
      }
      home(body);
    },
    pages: {
      role: {
        title: (p) => t(ROLE[p.role] || p.role),
        render: (body, p) => (data ? rolePage(body, p.role) : body.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }))),
      },
    },
  });

  ctx.ui.addTab({
    id: TAB,
    section: "team",
    order: 30,
    title: L("Staff", "Staff"),
    subtitle: L("Deine eigenen Leute: Coach, Mentalcoach, Physio, Analyst", "Your own people: coach, mental coach, physio, analyst"),
    visible: () => !!snap(),
    badge: () => {
      const s = snap();
      return s ? (s.pending ? s.pending : s.unread ? "dot" : 0) : 0;
    },
    activate: () => {
      load(true).then(() => ctx.ui.refresh(), () => {});
    },
    render: (el, api) => {
      const off = nav.render(el, api);
      // the messages are read once the page was open
      if (data && data.feed.some((x) => !x.read)) ctx.invoke("seen").catch(() => {});
      return off;
    },
  });

  function home(body) {
    for (const c of data.pending) {
      body.append(
        kit.banner(t(L("{name}: Dein Clubtrainer mag die Übungen deines Coaches nicht. Wem folgst du?", "{name}: your club coach doesn't like your coach's drills. Whom do you follow?"), { name: c.name }), {
          icon: "users",
          actions: [
            kit.button(L("Clubtrainer", "Club coach"), { small: true, key: `ps/clash/${c.id}/club`, onClick: () => act("decide", { id: c.id, side: "club" }) }),
            kit.button(L("Mein Coach", "My coach"), { small: true, kind: "gold", key: `ps/clash/${c.id}/own`, onClick: () => act("decide", { id: c.id, side: "own" }) }),
          ],
        })
      );
    }
    body.append(
      kit.stats([
        { label: L("Staff", "Staff"), value: `${ROLES.filter((r) => data.staff[r]).length}/4` },
        { label: L("Kosten pro Woche", "Cost a week"), value: money(data.weekly), tone: data.weekly > data.wage * 0.6 && data.weekly ? "bad" : "" },
        { label: L("Dein Lohn pro Woche", "Your wage a week"), value: money(data.wage) },
        { label: L("Konto", "Wallet"), value: money(data.wallet), tone: data.wallet < data.weekly * 2 ? "bad" : "ok" },
      ])
    );
    const cards = ROLES.map((role) => {
      const p = data.staff[role];
      if (!p)
        return kit.card({
          title: ROLE[role],
          icon: ICON[role],
          chip: L("Frei", "Open"),
          key: `ps/role/${role}`,
          onClick: () => nav.open("role", { role }),
          body: [h("p", { class: "ps-line" }, t(ROLE_TEXT[role])), h("p", { class: "ps-line" }, t(L("Kandidaten ansehen", "See the candidates")))],
        });
      return kit.card({
        title: p.name,
        kicker: ROLE[role],
        icon: ICON[role],
        chip: tierChip(p),
        chipKind: "gold",
        key: `ps/role/${role}`,
        onClick: () => nav.open("role", { role }),
        body: [
          h("p", { class: "ps-line" }, `${t(MANNER[p.manner] || p.manner)} · ${money(p.wage)} ${t(L("pro Woche", "a week"))}${p.unpaid ? ` · ${t(L("Lohn offen", "wage owed"))}` : ""}`),
          bar(p.opinion),
          h("p", { class: "ps-line" }, `${t(L("Meinung von dir", "Opinion of you"))}: ${t(opinionWord(p.opinion))}${p.focused ? ` · ${t(L("hoch konzentriert", "fully focused"))}` : ""}`),
          h("p", { class: "ps-line" }, effectText(p)),
        ],
      });
    });
    if (data.smm) {
      cards.push(
        kit.card({
          title: data.smm.name,
          kicker: L("Social-Media-Manager", "Social media manager"),
          icon: "chat",
          chip: tierChip(data.smm),
          key: "ps/smm",
          onClick: () => ctx.ui.select("creator-hub.hub"),
          body: h("p", { class: "ps-line" }, t(L("Im Social Hub angestellt: postet für dich und lässt deine Kanäle wachsen.", "Hired in the Social Hub: posts for you and grows your channels."))),
        })
      );
    }
    body.append(kit.grid(cards, { min: 280 }));
    if (!data.smm) body.append(h("p", { class: "ps-line" }, t(L("Einen Social-Media-Manager stellst du im Social Hub an.", "You hire a social media manager in the Social Hub."))));

    const feed = data.feed.slice(0, 15);
    body.append(
      kit.card({
        title: L("Nachrichten", "Messages"),
        body: feed.length
          ? feed.map((m) => h("div", { class: ["ps-msg", !m.read && "unread"] }, h("b", null, m.by === "me" ? `${t(L("Du an", "You to"))} ${m.name}` : `${m.name} · ${t(ROLE[m.role] || m.role)}`), h("span", null, m.text), h("small", null, m.date)))
          : kit.empty({ size: "inline", text: L("Noch nichts. Stell jemanden ein, dann kommen hier Nachrichten.", "Nothing yet. Hire someone and messages will show here.") }),
      })
    );
  }

  function rolePage(body, role) {
    const p = data.staff[role];
    if (p) {
      body.append(
        kit.card({
          title: p.name,
          kicker: ROLE[role],
          icon: ICON[role],
          chip: tierChip(p),
          chipKind: "gold",
          body: [
            kit.kv([
              [L("Art", "Manner"), t(MANNER[p.manner] || p.manner)],
              [L("Lohn", "Wage"), `${money(p.wage)} ${t(L("pro Woche", "a week"))}`],
              [L("Dabei seit", "With you since"), p.since],
              [L("Wirkung", "Effect"), effectText(p)],
            ]),
            bar(p.opinion),
            h("p", { class: "ps-line" }, `${t(L("Meinung von dir", "Opinion of you"))}: ${t(opinionWord(p.opinion))} (${p.opinion > 0 ? "+" : ""}${Math.round(p.opinion)})`),
          ],
        })
      );
      // talks
      const rows = Object.keys(TALK).map((k) => {
        const r = p.talks[k] || { ok: true, left: 0 };
        return kit.row({
          title: TALK[k],
          text: r.ok ? TALK_TEXT[k] : t(ERR.cooldown, { n: r.left }),
          key: `ps/talk/${role}/${k}`,
          disabled: !r.ok,
          onClick: r.ok ? () => act("talk", { role, talk: k }, (res) => res && res.text && ctx.ui.toast(`${p.name}: ${res.text}`)) : undefined,
        });
      });
      body.append(kit.list(rows, { title: L("Gespräch", "Talk") }));
      // work with a team-mate
      const w = p.talks.work || { ok: true, left: 0 };
      let mate = data.mates[0] ? data.mates[0].id : null;
      body.append(
        kit.card({
          title: L("Mit einem Mitspieler arbeiten", "Work with a team-mate"),
          body: [
            h(
              "p",
              { class: "ps-line" },
              t(
                L(
                  "Ein paar Tage Arbeit auch mit einem Mitspieler. Kostet einen Wochenlohn ({cost}); dein Mitspieler merkt sich, dass du geholfen hast.",
                  "A few days of work with a team-mate too. Costs a week's wage ({cost}); your team-mate remembers that you helped."
                ),
                { cost: money(p.wage) }
              )
            ),
            data.mates.length
              ? h(
                  "div",
                  { class: "ps-actions" },
                  kit.select({ value: mate, key: `ps/work/${role}/mate`, options: data.mates.map((m) => ({ value: m.id, label: m.name })), onChange: (v) => (mate = v) }),
                  kit.button(w.ok ? L("Losschicken", "Send") : t(ERR.cooldown, { n: w.left }), {
                    kind: "primary",
                    key: `ps/work/${role}/go`,
                    disabled: !w.ok,
                    onClick: () => act("talk", { role, talk: "work", mate }, (res) => res && res.text && ctx.ui.toast(`${p.name}: ${res.text}`)),
                  })
                )
              : h("p", { class: "ps-line" }, t(L("Du hast gerade keine Mitspieler.", "You have no team-mates right now."))),
          ],
        })
      );
      body.append(
        h(
          "div",
          { class: "ps-actions" },
          kit.button(t(L("Entlassen ({cost})", "Let go ({cost})"), { cost: money(p.wage) }), {
            icon: "exit",
            key: `ps/fire/${role}`,
            onClick: async () => {
              const ok = await kit.confirm({
                title: t(L("{name} entlassen?", "Let {name} go?"), { name: p.name }),
                text: t(L("Dafür ist noch ein Wochenlohn fällig ({cost}).", "One more week's wage is due for it ({cost})."), { cost: money(p.wage) }),
                yes: L("Entlassen", "Let go"),
                danger: true,
              });
              if (ok) act("fire", { role });
            },
          })
        )
      );
    } else {
      body.append(h("p", { class: "ps-line" }, t(ROLE_TEXT[role])));
    }
    // candidates
    const list = (data.market[role] || []).map((c) =>
      kit.row({
        title: `${c.name} · ${tierChip(c)}`,
        text: c.former
          ? `${t(L("War schon bei dir", "Worked for you before"))} · ${money(c.wage)} ${t(L("pro Woche", "a week"))}${c.ready ? "" : ` · ${t(L("wieder ab {date}", "again from {date}"), { date: c.back })}`}`
          : `${t(MANNER[c.manner] || c.manner)} · ${money(c.wage)} ${t(L("pro Woche", "a week"))} · ${t(L("Einstand", "signing"))} ${money(c.wage)}`,
        key: `ps/hire/${c.id}`,
        disabled: !!c.former && !c.ready,
        right: c.former && !c.ready ? kit.chip(t(L("Gesperrt · noch {n} Tg.", "Blocked · {n} d left"), { n: c.left }), "") : kit.chip(TIER[c.tier] || "", c.tier === 3 ? "gold" : ""),
        onClick: c.former && !c.ready ? undefined : async () => {
          const ok = await kit.confirm({
            title: t(L("{name} einstellen?", "Hire {name}?"), { name: c.name }),
            text: p
              ? t(L("Kostet jetzt {fee} Einstand und {sev} Abfindung für {old}, danach {wage} pro Woche.", "Costs {fee} to sign and {sev} severance for {old} now, then {wage} a week."), { fee: money(c.wage), sev: money(p.wage), old: p.name, wage: money(c.wage) })
              : t(L("Kostet jetzt {fee} Einstand, danach {wage} pro Woche aus deinem Konto.", "Costs {fee} to sign now, then {wage} a week from your wallet."), { fee: money(c.wage), wage: money(c.wage) }),
            yes: L("Einstellen", "Hire"),
          });
          if (ok) act("hire", { role, id: c.id }, () => ctx.ui.toast(t(L("{name} ist dabei", "{name} has joined"), { name: c.name })));
        },
      })
    );
    body.append(
      kit.list(list.length ? list : [kit.empty({ size: "inline", text: L("Diesen Monat keine weiteren Kandidaten.", "No more candidates this month.") })], {
        title: p ? t(L("Ersatz (neue Kandidaten ab {date})", "Replacements (new candidates from {date})"), { date: data.marketNext || "" }) : t(L("Kandidaten (neue ab {date})", "Candidates (new ones from {date})"), { date: data.marketNext || "" }),
      })
    );
  }

  // ------------------------------------------------------------------ messages that need you

  ctx.on("feed", (m) => {
    if (!m) return;
    if (ctx.ui.page === TAB) reload();
    if (m.key === "clash.ask" || m.key === "unpaid" || String(m.key).startsWith("quit.")) {
      ctx.ui.notify({
        kicker: t(ROLE[m.role] || m.role),
        title: m.name,
        text: m.key === "clash.ask" ? t(L("Dein Coach und der Clubtrainer sind sich uneinig.", "Your coach and the club coach disagree.")) : m.key === "unpaid" ? t(L("Ein Lohn ist offen.", "A wage is owed.")) : t(L("Hat aufgehört.", "Has left.")),
        action: { label: L("Ansehen", "View"), run: () => ctx.ui.select(TAB) },
      });
    }
    ctx.ui.update();
  });
};
