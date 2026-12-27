"use strict";

/**
 * The garage: the player's real car stands in the arena, every part under the selection is on it at once, and the
 * camera goes to the part. Left the parts (one deeper: the items), right the preset.
 * Everywhere else in the menu the car wears the active preset: the one driven in career matches, free play and drills.
 * The preset you build is the active one: a new one or a changed one that was not came off again behind the garage.
 */
module.exports = function activate(ctx) {
  const ig = ctx.ig;
  if (!ig) return;
  const { h, L, t, safe, text } = ig;
  const TAB = "car-presets.editor";
  const cp = () => RLC.carPresets;
  const call = (action, p) => RLC.invoke("car-presets", action, p);

  const st = {
    /** @type {any} */ cat: null,
    /** @type {any} */ v: null, // { data: { active, presets }, own, club, clubKit, useBody, drivenBody, wear }
    edit: -1,
    team: "blue",
    query: "",
    /** @type {any} */ peek: null, // what is only looked at: { slot, id, paint } | { field, hex } | { preset }
    /** @type {any[] | null} */ pros: null,
    /** @type {any} */ pro: null,
    shown: 0,
    saving: 0,
  };
  const presets = () => st.v.data.presets;
  const preset = () => presets()[st.edit] || presets()[0];
  const slotOf = (key) => st.cat.slots.find((s) => s.key === key);
  const name = (key, id) => cp().itemName((slotOf(key) || { list: key }).list, id);
  /** the player's own decals (car-presets/decals-ui.js) */
  const own = () => cp().own;
  const wrapNow = (p, side) => (own() ? own().wrapOf(p, side) : "");
  /** the club's look is worn: its decal, not the player's own */
  const kitOn = () => !!(st.v && st.v.clubKit && st.v.club);
  const pic = (key, id, cls) => cp().withPic(h("i", { class: ["gr-pic", cls] }), (slotOf(key) || { list: key }).list, id, true);

  // ------------------------------------------------------------------ the presets

  async function save() {
    const seq = ++st.saving;
    try {
      const v = await call("save", { active: st.v.data.active, presets: presets() });
      if (seq === st.saving && v && v.data) st.v = v;
    } catch (e) {
      ctx.ui.toast(t(L("Speichern hat nicht geklappt", "Could not save")), "error");
    }
  }
  /** what the preset has for a part on the team on screen @returns {{ id: number, paint: number, own: boolean }} */
  function current(key) {
    const p = preset();
    const o = st.team === "orange" && p.orange ? p.orange[key] : null;
    if (o) return { id: o.id || 0, paint: o.paint || 0, own: true };
    const b = p.items[key];
    return { id: b ? b.id : 0, paint: b ? b.paint || 0 : 0, own: st.team === "blue" };
  }
  /** the garage's own rule: orange keeps only what differs from blue */
  function setItem(key, id, paint) {
    const p = preset();
    const slot = slotOf(key);
    const keep = (old) => (slot.paint ? (paint != null ? paint : (old && old.paint) || 0) : 0);
    if (st.team === "orange") {
      const blue = p.items[key];
      const o = { ...(p.orange || {}) };
      if (id === "same" || (!id && !blue)) delete o[key];
      else if (!id) o[key] = { id: 0, paint: 0 };
      else {
        const next = { id, paint: keep(o[key] && o[key].id ? o[key] : blue) };
        if (blue && blue.id === next.id && (blue.paint || 0) === next.paint) delete o[key];
        else o[key] = next;
      }
      p.orange = Object.keys(o).length ? o : null;
    } else {
      if (!id) delete p.items[key];
      else p.items[key] = { id, paint: keep(p.items[key]) };
      const o = p.orange && p.orange[key];
      const b = p.items[key];
      if (o && ((b && o.id === b.id && (o.paint || 0) === b.paint) || (!o.id && !b))) {
        delete p.orange[key];
        if (!Object.keys(p.orange).length) p.orange = null;
      }
    }
    st.v.data.active = st.edit;
    save();
  }

  // ------------------------------------------------------------------ on the real car

  let sent = "";
  let sendTimer = 0;
  /** the preset with what is looked at on top, as one team's look */
  function lookNow(p, side, peek) {
    const { LOOK } = cp();
    const x = peek || {};
    if (x.preset) p = x.preset;
    if (x.field && x.field !== "accent") side = x.field;
    // looking at a decal of Rocket League's: without the own one
    const wrap = x.wrap != null ? x.wrap : x.slot === "decal" ? (x.id === "same" ? wrapNow(p, "blue") : "") : wrapNow(p, side);
    const items = LOOK.sideItems(p, side);
    if (x.slot) {
      const old = items[x.slot];
      if (x.id === "same") {
        const b = LOOK.sideItems(p, "blue")[x.slot];
        if (b) items[x.slot] = b;
        else delete items[x.slot];
      } else if (x.id === 0) delete items[x.slot];
      else if (x.id) items[x.slot] = { id: x.id, paint: slotOf(x.slot).paint && old ? old.paint || 0 : 0 };
      if (x.paint != null && items[x.slot]) items[x.slot] = { ...items[x.slot], paint: x.paint };
    }
    const colors = { ...(p.colors || {}) };
    if (x.field) {
      if (x.hex) colors[x.field] = x.hex;
      else delete colors[x.field];
    }
    return { preset: { name: p.name, items, orange: null, colors, ...(wrap && !kitOn() ? { wrap: { blue: wrap } } : {}) }, team: side };
  }
  function wear(look, wait) {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => {
      const key = JSON.stringify(look);
      if (key === sent) return;
      sent = key;
      call("live", look).then((r) => r && r.ok === false && (sent = ""), () => (sent = ""));
    }, wait || 0);
  }
  const onCar = () => st.v && st.cat && wear(lookNow(preset(), st.team, st.peek), 120);
  const peek = (x) => {
    st.peek = x;
    onCar();
  };
  const here = () => ig.state.front === "tab/" + TAB;
  // outside the garage: the active preset. The plugin puts it on every new car itself; asked now and then all the same
  // (a new plugin, Rocket League opened again), and at once when a career opens
  let dressing = false;
  async function dress() {
    if (dressing) return;
    dressing = true;
    try {
      await dressNow();
    } finally {
      dressing = false;
    }
  }
  async function dressNow() {
    if (here() || !ig.career() || document.hidden || !cp()) return;
    const s = await call("bmState").catch(() => null);
    if (!s || !s.alive || !s.liveAllowed || s.where !== "freeplay") return void (sent = "");
    if (!(s.live && s.live.on)) sent = "";
    if (!st.cat) st.cat = await cp().catalogue().catch(() => null);
    const v = await call("state").catch(() => null);
    if (!st.cat || !v || !v.data || here()) return;
    if (!v.data.presets.length) return;
    wear(lookNow(v.data.presets[v.data.active] || v.data.presets[0], "blue", null));
  }
  let dressedAt = 0;
  let dressedFor = "";
  setInterval(() => {
    const c = ig.career();
    const who = c ? String(c.id || c.userTeamId || "career") : "";
    if (who === dressedFor && Date.now() - dressedAt < 5000) return;
    if (who !== dressedFor) sent = "";
    dressedFor = who;
    dressedAt = Date.now();
    dress();
  }, 400);

  const CAMERA = { wheels: "garageSide", boost: "garageRear", trail: "garageRear", engine: "garageRear", goal: "garageRear", topper: "garageTop", antenna: "garageTop" };
  const cameraTo = (key) => ig.shot(CAMERA[/** @type {keyof typeof CAMERA} */ (key)] || "garage", null);

  // ------------------------------------------------------------------ the page

  const garage = ig.own(TAB, {
    place: "garage",
    alone: true,
    title: L("Garage", "Garage"),
    when: () => !!ig.career() && !!cp(),
    every: 8000,
    async load() {
      if (!st.cat) st.cat = await cp().catalogue();
      if (own()) await own().load();
      const seq = st.saving;
      const v = await call("state");
      if (seq === st.saving || !st.v) st.v = v;
      if (!v || !v.data) throw new Error(t(L("Keine Karriere offen", "No career open")));
      if (st.edit < 0 || st.edit >= presets().length) st.edit = Math.max(0, Math.min(st.v.data.active, presets().length - 1));
      return st.v;
    },
    sig: () => [st.v, st.edit, st.team, st.pros && st.pros.length, st.pro],
    parts: () => (garage.sub ? [] : [{ id: "car", title: L("Auto", "Car") }, { id: "presets", title: L("Presets", "Presets"), badge: null }, ...(st.v && st.v.crew && st.v.crew.squad.length ? [{ id: "crew", title: L("Mein Team", "My team") }] : []), { id: "pros", title: L("Pro-Looks", "Pro looks") }]),
    view(v, part, page) {
      onCar();
      if (page.sub === "colors") return colours(page);
      if (page.sub && page.sub.pro) return looks(page);
      if (page.sub) return items(page, page.sub);
      if (part === "presets") return all(page);
      if (part === "crew" && v.crew) return crew(page, v.crew);
      if (part === "pros") return pros(page);
      return parts(page);
    },
    back(page) {
      st.peek = null;
      if (st.query) return (st.query = ""), page.draw(), true;
      st.edit = -1;
      return false;
    },
    action(a, page) {
      if (a === "aux2" && !(page.sub && page.sub.pro)) return team(page), true;
      if (a === "aux" && searchBox()) return searchBox().focus(), true;
      if (a === "back" && page.sub) {
        st.peek = null;
        st.query = "";
        st.pro = page.sub.pro ? null : st.pro;
        cameraTo("");
        return false;
      }
      if (page.sub && !page.sub.pro && page.sub !== "colors" && (a === "pagePrev" || a === "pageNext")) return jump(a === "pageNext" ? 1 : -1), true;
      return false;
    },
    hints: (v, part) => [
      ...(garage.sub && !garage.sub.pro && garage.sub !== "colors" ? [["pages", L("Buchstabe", "Letter")]] : []),
      ...((garage.sub && !garage.sub.pro && garage.sub !== "colors") || (!garage.sub && part === "pros") ? [["aux", L("Suchen", "Search"), () => searchBox() && searchBox().focus()]] : []),
      ...(garage.sub && garage.sub.pro ? [] : [["aux2", st.team === "blue" ? L("Oranges Team", "Orange team") : L("Blaues Team", "Blue team"), () => team(garage)]]),
    ],
  });
  const searchBox = () => ig.root.querySelector(".ig-screen:not(.out) .gr-find");
  const team = (page) => {
    st.team = st.team === "blue" ? "orange" : "blue";
    st.peek = null;
    page.draw();
  };
  const open = (page, x) => {
    st.query = "";
    st.shown = 0;
    st.peek = null;
    page.open(x);
    cameraTo(typeof x === "string" ? x : "");
  };
  const dot = (hex) => h("i", { class: "gr-dot", style: { background: hex || "#6d7f93" } });
  const sw = (on) => h("i", { class: ["s-switch", on && "on"] });
  const isActive = (i) => i === st.v.data.active;

  /** the player's own items in Rocket League, as far as they are known */
  const mine = () => {
    const own = st.v.own && ((st.team === "orange" && st.v.own.orange) || st.v.own.blue);
    return (own && own.items) || {};
  };

  // ------------------------------------------------------------------ the parts of the car

  function parts(page) {
    const { ORDER, slotLabel, paintHex, presetName } = cp();
    const p = preset();
    const look = cp().LOOK.lookOf(p, { side: st.team, own: st.v.own, clubKit: st.v.clubKit && st.v.club ? st.v.club : null, useBody: st.v.useBody !== false, drivenBody: st.v.drivenBody || 0, name, paints: st.cat.paints });
    const theirs = mine();
    const tiles = ORDER.filter(slotOf).map((key, i) => {
      const c = current(key);
      const w = key === "decal" && own() && !kitOn() ? own().get(wrapNow(p, st.team)) : null;
      if (w) return h("button", { class: "gr-part g-glass", style: { "--i": i }, "data-focus-key": "gr/" + key, onclick: () => open(page, key), onfocus: () => cameraTo(key) }, own().pic(w, "gr-pic gr-own"), h("span", null, h("small", null, slotLabel(key), p.wrap && p.wrap.orange != null ? h("i", { class: "gr-diff" }) : null), h("b", null, h("span", null, w.name))));
      const o = !c.id && theirs[key] && theirs[key].id ? theirs[key] : null;
      const diff = p.orange && p.orange[key];
      return h(
        "button",
        { class: "gr-part g-glass", style: { "--i": i }, "data-focus-key": "gr/" + key, "data-focus-default": i ? null : "1", onclick: () => open(page, key), onfocus: () => cameraTo(key) },
        c.id || o ? pic(key, c.id || o.id) : h("i", { class: "gr-pic none" }),
        h("span", null, h("small", null, slotLabel(key), diff ? h("i", { class: "gr-diff" }) : null), h("b", { class: c.id ? "" : "own" }, c.id && slotOf(key).paint && c.paint ? dot(paintHex(c.paint)) : null, h("span", null, c.id ? name(key, c.id) || "#" + c.id : (o && name(key, o.id)) || t(L("Dein eigenes", "Your own")))))
      );
    });
    tiles.push(
      h("button", { class: "gr-part g-glass", style: { "--i": tiles.length }, "data-focus-key": "gr/colors", onclick: () => open(page, "colors"), onfocus: () => cameraTo("") }, h("i", { class: "gr-pic two", style: { "--a": look.primary, "--b": look.secondary } }), h("span", null, h("small", null, slotLabel("colors")), h("b", null, t(st.v.clubKit && st.v.club ? L("Vereinsfarben", "Club colours") : look.ownColours ? L("Deine eigenen", "Your own") : L("Eigene Wahl", "Chosen")))))
    );
    const on = isActive(st.edit);
    return {
      sub: L("Jedes Teil siehst du sofort an deinem Auto", "Every part shows on your car right away"),
      left: { nodes: h("div", { class: "gr-parts" }, tiles) },
      right: {
        nodes: [
          ig.panel(L("Preset", "Preset"), h("div", { class: "gr-name" }, h("b", null, presetName(p)), on ? ig.tag(L("Aktiv", "Active")) : null), h("p", { class: "g-line dim" }, t(on ? L("Fährst du in Karriere-Spielen, im Freeplay und in Drills", "You drive it in career matches, free play and drills") : L("Noch nicht aktiv", "Not active yet")))),
          h(
            "div",
            { class: "g-cards g-rows" },
            ig.row({ key: "gr/team", i: 1, title: L("Team", "Team"), side: [dot(st.team === "blue" ? "#3f8cff" : "#ff8a3c"), t(st.team === "blue" ? L("Blau", "Blue") : L("Orange", "Orange"))], run: () => team(page) }),
            st.v.club ? ig.row({ key: "gr/kit", i: 2, title: L("Vereinsfarben tragen", "Wear club colours"), side: sw(st.v.clubKit), run: () => set(page, "clubKit", !st.v.clubKit) }) : null,
            ig.row({ key: "gr/wear", i: 3, title: L("In Karriere-Spielen", "In career matches"), side: sw(st.v.wear !== false), run: () => set(page, "wear", st.v.wear === false) }),
            ig.row({ key: "gr/more", i: 4, title: L("Preset bearbeiten", "Edit preset"), side: ctx.icon("chevron", 24), run: () => menu(page) })
          ),
          on ? null : cta("gr/use", L("Aktivieren", "Activate"), () => use(page)),
        ],
      },
    };
  }
  // ------------------------------------------------------------------ decals of your own

  /** the car the decals are for, as the editor wants it */
  function studioLook() {
    const l = cp().LOOK.lookOf(preset(), { side: st.team, own: st.v.own, clubKit: st.v.clubKit && st.v.club ? st.v.club : null, useBody: st.v.useBody !== false, drivenBody: st.v.drivenBody || 0, name, paints: st.cat.paints });
    const body = l.bodyId || 23;
    return { body, bodyName: name("body", body) || "#" + body, primary: l.primary, secondary: l.secondary };
  }
  function wearWrap(page, id) {
    own().setWrap(preset(), st.team, id);
    st.v.data.active = st.edit;
    st.peek = null;
    save();
    ig.car("boost");
    page.draw();
  }
  async function ownDecal(page, id) {
    const wearing = !!id && wrapNow(preset(), st.team) === id;
    if (id && !wearing) return wearWrap(page, id);
    const look = studioLook();
    const r = id ? await own().menu(id, look, wearing) : await own().create(look).then((d) => d && { did: "new", decal: d });
    if (!r) return page.draw();
    await own().load();
    if (r.did === "removed") return page.load();
    if (r.decal.body === look.body) return wearWrap(page, r.decal.id);
    ctx.ui.toast(t(L("Gespeichert. Du findest ihn bei {car}.", "Saved. You find it with {car}."), { car: name("body", r.decal.body) }), "success");
    page.draw();
  }
  /** the rows above Rocket League's own decals */
  function ownRows(page, about) {
    const q = cp().fold(st.query).trim();
    const on = wrapNow(preset(), st.team);
    const mine = own().forBody(studioLook().body).filter((d) => !q || cp().fold(d.name).includes(q));
    if (q && !mine.length) return [];
    return [
      h("h3", { class: "gr-group" }, t(L("Eigene Aufkleber", "Your own decals"))),
      q ? null : ig.row({ key: "gr/own/new", i: 0, title: L("Neuer Aufkleber", "New decal"), sub: L("Malen, hochladen oder von einer KI machen lassen", "Paint one, upload one or have an AI make it"), cls: "gr-item", art: h("span", { class: "gr-plus" }, "+"), run: () => ownDecal(page, null) }),
      ...mine.map((d, i) => {
        const look = () => {
          peek({ wrap: d.id });
          about(d);
        };
        const r = ig.row({ key: "gr/own/" + d.id, i: i + 1, first: d.id === on, title: d.name, sub: d.id === on ? L("Nochmal drücken: bearbeiten, weitergeben", "Press again: edit, hand on") : null, cls: "gr-item", art: own().pic(d, "gr-pic gr-own"), side: d.id === on ? ctx.icon("check", 26) : null, run: () => ownDecal(page, d.id) });
        r.addEventListener("focus", look);
        r.addEventListener("mouseenter", () => ctx.input.pointer && look());
        return r;
      }),
      h("h3", { class: "gr-group" }, "Rocket League"),
    ].filter(Boolean);
  }

  // ------------------------------------------------------------------ what the team drives

  function crew(page, c) {
    const by = (id) => presets().find((p) => p.id === id);
    const bodyPic = (p) => (p && p.items.body ? pic("body", p.items.body.id) : ctx.icon("car", 30));
    const list = [{ id: "all", name: t(L("Ganzes Team", "Whole team")), preset: c.all }, ...c.squad];
    const ld = ig.listDetail({
      id: "gr/crew",
      items: list,
      key: (x) => String(x.id),
      onPick: (x) => peek(by(x.preset) ? { preset: by(x.preset) } : null),
      row: (x) => ({ title: x.name, sub: by(x.preset) ? cp().presetName(by(x.preset)) : L("Eigenes Auto", "Their own car"), art: bodyPic(by(x.preset)), side: ctx.icon("chevron", 24) }),
      run: (x) => pickFor(page, c, x),
      detail: (x) => {
        const p = by(x.preset);
        return ig.panel(x.name, p ? ig.kv(cp().ORDER.filter((k) => slotOf(k) && p.items[k]).slice(0, 9).map((k) => [cp().slotLabel(k), name(k, p.items[k].id) || "#" + p.items[k].id])) : ig.line(x.id === "all" ? L("Jeder fährt sein eigenes Auto", "Everyone drives their own car") : L("Fährt sein eigenes Auto", "Drives their own car"), "dim"), x.id !== "all" && !x.set && c.all ? h("p", { class: "g-line dim" }, t(L("Wie das Team", "Like the team"))) : null);
      },
    });
    return { sub: L("Gib deinen Mitspielern eines deiner Presets", "Give your team mates one of your presets"), left: { nodes: ig.scroll("gr/crew", ld.list) }, right: { nodes: ld.detail } };
  }
  async function pickFor(page, c, x) {
    const all = presets().find((p) => p.id === c.all);
    const one = x.id !== "all";
    const now = one ? x.set : c.all;
    const tag = L("Jetzt", "Now");
    const pick = await ctx.ui.choice({
      title: x.name,
      options: [
        one && all ? { label: t(L("Wie das Team: {name}", "Like the team: {name}"), { name: cp().presetName(all) }), value: "", tag: now ? null : tag } : null,
        { label: one ? L("Sein eigenes Auto", "Their own car") : L("Jeder sein eigenes Auto", "Everyone their own car"), value: one && all ? "own" : "", tag: (one && all ? now === "own" : !now) ? tag : null },
        ...presets().map((p) => ({ label: cp().presetName(p), hint: p.items.body ? name("body", p.items.body.id) : null, value: p.id, tag: now === p.id ? tag : null })),
      ].filter(Boolean),
    });
    if (pick == null) return;
    await page.do(async () => {
      const v = await call("crewSet", { player: x.id, preset: pick || null });
      if (v && v.data) st.v = v;
    });
  }

  const cta = (key, title, run) => h("button", { class: "g-cta gr-cta", "data-focus-key": key, onclick: run }, h("b", null, h("span", null, text(title))));
  const set = (page, key, value) => page.do(() => call("setting", { key, value }));
  async function use(page) {
    st.v.data.active = st.edit;
    page.draw();
    ig.car("boost");
    await save();
    ctx.ui.toast(t(L("Aktiv: {name}", "Active: {name}"), { name: cp().presetName(preset()) }), "success");
  }

  // ------------------------------------------------------------------ the items of one part

  let rows = [];
  function entries(key) {
    let list = st.cat.sorted[slotOf(key).list] || [];
    if (key === "decal") {
      const own = st.v.useBody !== false ? cp().LOOK.sideItems(preset(), st.team).body : null;
      const body = (own && own.id) || st.v.drivenBody || 0;
      list = list.filter((x) => cp().decalFor(x, body));
    }
    const q = cp().fold(st.query).trim();
    return q ? list.filter((x) => x.find.includes(q)) : list;
  }
  function items(page, key) {
    const { slotLabel, paintName, paintHex } = cp();
    const c = current(key);
    rows = entries(key);
    const at = c.id && c.own ? rows.findIndex((x) => x.id === c.id) : -1;
    if (!st.shown) st.shown = Math.max(60, at + 30);
    const side = h("div", { class: "g-detail" });
    const about = (x) => {
      const paints = slotOf(key).paint && c.id && c.own && cp().paintable(c.id);
      side.replaceChildren(
        ig.panel(slotLabel(key), h("div", { class: "gr-now" }, x.id > 0 ? pic(key, x.id, "big") : h("i", { class: "gr-pic big none" }), h("b", null, x.name), x.sub ? h("small", null, x.sub) : null)),
        ...(paints
          ? [
              ig.panel(
                L("Farbe", "Paint"),
                h("div", { class: "gr-paints" }, st.cat.paints.map((_, i) => h("button", { class: ["gr-paint", !i && "none", c.paint === i && "on"], "data-focus-key": `gr/paint/${i}`, title: paintName(i), "aria-label": paintName(i), style: i ? { background: paintHex(i) || "#888" } : null, onfocus: () => (peek({ slot: key, id: c.id, paint: i }), (word.textContent = paintName(i))), onmouseenter: () => ctx.input.pointer && peek({ slot: key, id: c.id, paint: i }), onclick: () => (setItem(key, c.id, i), (st.peek = null), page.draw()) }))),
                word
              ),
            ]
          : [])
      );
    };
    const word = h("p", { class: "g-line dim" }, paintName(c.paint));
    const wrapped = key === "decal" && own() ? wrapNow(preset(), st.team) : "";
    const aboutOwn = (d) => side.replaceChildren(ig.panel(slotLabel(key), h("div", { class: "gr-now" }, own().pic(d, "gr-pic big gr-own"), h("b", null, d.name), h("small", null, name("body", d.body)))));
    const pick = (x, on, i) => {
      const look = () => {
        peek({ slot: key, id: x.id });
        if (!side.querySelector(".rlc-gp-focus")) about(x);
      };
      const r = ig.row({ key: `gr/${key}/${x.id}`, i, first: on, title: x.name, sub: x.sub, cls: "gr-item", art: x.id > 0 ? pic(key, x.id) : ctx.icon("user", 28), side: on ? ctx.icon("check", 26) : null, run: () => (key === "decal" && offWrap(x.id), setItem(key, x.id), (st.peek = null), ig.car("boost"), page.draw()) });
      r.addEventListener("focus", look);
      r.addEventListener("mouseenter", () => ctx.input.pointer && look());
      return r;
    };
    const theirs = mine()[key];
    const head = [];
    if (!st.query) {
      if (st.team === "orange") head.push({ id: "same", name: t(L("Wie im blauen Team", "Same as blue team")) });
      head.push({ id: 0, name: t(L("Dein eigenes", "Your own")), sub: theirs ? name(key, theirs.id) : t(L("Was du in Rocket League fährst", "What you drive in Rocket League")) });
    }
    const chosen = (x) => (x.id === "same" ? !c.own && !(key === "decal" && own() && own().differs(preset())) : !wrapped && c.own && x.id === c.id);
    const list = ig.scroll("gr/" + key, h("div", { class: "g-cards g-rows" }, key === "decal" && own() ? ownRows(page, aboutOwn) : null, head.map((x, i) => pick(x, chosen(x), i)), rows.slice(0, st.shown).map((x, i) => pick(x, chosen(x), i))));
    if (!rows.length) list.append(ig.line(L("Nichts gefunden", "Nothing found"), "dim"));
    list.addEventListener("scroll", () => {
      if (st.shown >= rows.length || list.scrollTop + list.clientHeight < list.scrollHeight - 700) return;
      const from = st.shown;
      st.shown = Math.min(rows.length, from + 80);
      list.firstChild.append(...rows.slice(from, st.shown).map((x) => pick(x, chosen(x), 0)));
    });
    const first = [...head, ...rows].find(chosen);
    if (wrapped && own().get(wrapped)) aboutOwn(own().get(wrapped));
    else if (first) about(first);
    requestAnimationFrame(() => {
      const on = !list.scrollTop && list.querySelector("[data-focus-default]");
      if (on) on.scrollIntoView({ block: "center" });
    });
    return { title: slotLabel(key), sub: t(L("{n} Items", "{n} items"), { n: rows.length }), left: { nodes: [find(page, L("Suchen …", "Search …")), list] }, right: { nodes: side } };
  }
  /** one of Rocket League's decals was picked: the own one comes off this team */
  function offWrap(id) {
    const p = preset();
    if (id === "same" && p.wrap) {
      const blue = wrapNow(p, "blue");
      delete p.wrap;
      if (blue) p.wrap = { blue };
    } else if (wrapNow(p, st.team)) own().setWrap(p, st.team, "");
  }
  let typing = 0;
  const find = (page, hint) =>
    h("input", {
      class: "ig-in gr-find",
      type: "text",
      value: st.query,
      placeholder: t(hint),
      "data-focus-key": "gr/find",
      oninput: (e) => {
        st.query = e.target.value;
        st.shown = 0;
        clearTimeout(typing);
        typing = setTimeout(() => {
          page.draw(); // (the cursor stays where it is: redraw in frame.js)
        }, 220);
      },
    });
  /** the next (or previous) letter of a long list */
  function jump(step) {
    const el = ctx.focus.current;
    const id = el && Number(String(el.getAttribute("data-focus-key")).split("/")[2]);
    let i = rows.findIndex((x) => x.id === id);
    const letter = i < 0 ? "" : rows[i].letter;
    if (step > 0) i = rows.findIndex((x, k) => k > i && x.letter !== letter);
    else {
      while (i > 0 && rows[i].letter === letter) i--;
      while (i > 0 && rows[i - 1].letter === rows[i].letter) i--;
    }
    if (i < 0) i = 0;
    if (i >= st.shown) {
      st.shown = i + 40;
      garage.draw();
    }
    const x = rows[i];
    const to = x && ig.root.querySelector(`.ig-screen:not(.out) [data-focus-key="gr/${garage.sub}/${x.id}"]`);
    if (to) to.scrollIntoView({ block: "center" }), ctx.focus.mark(to, true);
  }

  // ------------------------------------------------------------------ colours

  function colours(page) {
    const { LOOK, swatchName } = cp();
    const c = preset().colors || {};
    const group = (field, title, first) =>
      ig.panel(
        title,
        h(
          "div",
          { class: "gr-colors" },
          [null, ...LOOK.SWATCHES.map((x) => x[0])].map((hex) => {
            const on = (c[field] || null) === hex;
            return h("button", {
              class: ["gr-paint", !hex && "none", on && "on"],
              "data-focus-key": `gr/c/${field}/${hex || "own"}`,
              "data-focus-default": first && on ? "1" : null,
              title: hex ? swatchName(hex) : t(L("Deine eigene", "Your own")),
              style: hex ? { background: hex } : null,
              onfocus: () => peek({ field, hex }),
              onmouseenter: () => ctx.input.pointer && peek({ field, hex }),
              onclick: () => {
                const next = { ...c };
                if (hex) next[field] = hex;
                else delete next[field];
                preset().colors = Object.keys(next).length ? next : null;
                st.v.data.active = st.edit;
                st.peek = null;
                save();
                page.draw();
              },
            });
          })
        )
      );
    const kit = st.v.clubKit && st.v.club;
    return {
      title: L("Farben", "Colours"),
      left: { nodes: ig.scroll("gr/colors", group("blue", L("Blaues Team", "Blue team"), true), group("orange", L("Oranges Team", "Orange team")), group("accent", L("Akzent, beide Teams", "Accent, both teams"))) },
      right: st.v.club
        ? {
            nodes: [
              h("div", { class: "g-cards g-rows" }, ig.row({ key: "gr/kit", title: L("Vereinsfarben tragen", "Wear club colours"), side: sw(kit), run: () => set(page, "clubKit", !kit) })),
              kit ? h("div", { class: "ig-note" }, ctx.icon("info", 22), t(L("Solange sie an sind, gelten die Farben links nicht", "While they are on, the colours on the left are not used"))) : null,
            ],
          }
        : null,
    };
  }

  // ------------------------------------------------------------------ all presets

  const full = () => presets().length >= st.cat.max;
  function all(page) {
    const { presetName, ORDER, slotLabel } = cp();
    const list = presets().map((p, i) => ({ p, i }));
    if (!full()) list.push({ p: null, i: "new" });
    const ld = ig.listDetail({
      id: "gr/presets",
      items: list,
      key: (x) => String(x.i),
      onPick: (x) => peek(x.p ? { preset: x.p } : null),
      row: ({ p, i }) => (p ? { title: presetName(p), sub: p.items.body ? name("body", p.items.body.id) : t(L("Dein eigenes Auto", "Your own car")), art: p.items.body ? pic("body", p.items.body.id) : ctx.icon("car", 30), side: isActive(i) ? ig.tag(L("Aktiv", "Active")) : null } : { title: L("Neues Preset", "New preset"), sub: L("Leer, aus einem Code oder von einem Pro", "Empty, from a code or from a pro"), art: h("span", { class: "gr-plus" }, "+") }),
      run: (x) => (x.p ? choose(page, x.i) : add(page)),
      detail: ({ p, i }) => {
        if (!p) return ig.panel(L("Neues Preset", "New preset"), ig.line(t(L("{n} von {m} Plätzen belegt", "{n} of {m} slots used"), { n: presets().length, m: st.cat.max })));
        const set = ORDER.filter((k) => slotOf(k) && p.items[k]);
        return [
          ig.panel(presetName(p), set.length ? ig.kv(set.slice(0, 9).map((k) => [slotLabel(k), name(k, p.items[k].id) || "#" + p.items[k].id])) : ig.line(L("Alles wie in deiner eigenen Garage", "Everything as in your own garage"), "dim"), p.orange ? h("p", { class: "g-line dim" }, t(L("Oranges Team: {n} Teile anders", "Orange team: {n} parts differ"), { n: Object.keys(p.orange).length })) : null),
        ];
      },
    });
    return { sub: t(L("{n} von {m} Plätzen belegt", "{n} of {m} slots used"), { n: presets().length, m: st.cat.max }), left: { nodes: ig.scroll("gr/presets", ld.list) }, right: { nodes: ld.detail } };
  }
  async function choose(page, i) {
    const pick = await ctx.ui.choice({
      title: cp().presetName(presets()[i]),
      options: [
        isActive(i) ? null : { label: L("Aktivieren", "Activate"), value: "use", kind: "primary" },
        { label: L("Teile ändern", "Change parts"), value: "edit" },
        { label: L("Mehr", "More"), hint: L("Umbenennen, kopieren, löschen", "Rename, copy, delete"), value: "more" },
      ].filter(Boolean),
    });
    if (!pick) return;
    st.edit = i;
    st.peek = null;
    if (pick === "use") return use(page);
    if (pick === "edit") return page.go("car");
    menu(page);
  }
  async function add(page) {
    const pick = await ctx.ui.choice({
      title: L("Neues Preset", "New preset"),
      options: [
        { label: L("Leer anfangen", "Start empty"), value: "new" },
        { label: L("Code einfügen", "Paste a code"), hint: L("Aus BakkesMod, von Freunden oder einer Design-Seite", "From BakkesMod, friends or a design site"), value: "code" },
        { label: L("Look eines Pros", "A pro's look"), value: "pro" },
        { label: L("Designs auf Modify ansehen", "Browse designs on Modify"), hint: L("Öffnet modifyapp.com im Browser", "Opens modifyapp.com in your browser"), value: "web" },
      ],
    });
    if (pick === "new") {
      presets().push({ name: t(L("Auto {n}", "Car {n}"), { n: presets().length + 1 }), items: {}, orange: null, colors: null });
      st.edit = presets().length - 1;
      st.v.data.active = st.edit;
      save();
      page.go("car");
    } else if (pick === "code") code(page);
    else if (pick === "pro") page.go("pros");
    else if (pick === "web") call("openDesigns").catch(() => null);
  }
  async function menu(page) {
    const p = preset();
    const at = presets().indexOf(p);
    const pick = await ctx.ui.choice({
      title: cp().presetName(p),
      options: [
        { label: L("Umbenennen", "Rename"), value: "name" },
        full() ? null : { label: L("Kopie erstellen", "Make a copy"), value: "copy" },
        { label: L("Code einfügen", "Paste a code"), value: "code" },
        presets().length > 1 ? { label: L("Löschen", "Delete"), value: "del", kind: "danger" } : null,
      ].filter(Boolean),
    });
    if (pick === "name") {
      ask(L("Preset umbenennen", "Rename preset"), cp().presetName(p), 32, (s) => {
        const n = s.replace(/\s+/g, " ").trim().slice(0, 32);
        // the garage reads its presets anew while somebody types: the one of now gets the name, not the one from before
        const now = presets()[at];
        if (!n || !now) return;
        now.name = n;
        save();
        page.draw();
      });
    } else if (pick === "copy") {
      const copy = JSON.parse(JSON.stringify(p));
      copy.name = (cp().presetName(p) + " 2").slice(0, 32);
      presets().splice(st.edit + 1, 0, copy);
      st.edit++;
      st.v.data.active = st.edit;
      save();
      page.draw();
    } else if (pick === "code") code(page);
    else if (pick === "del") {
      const yes = await ctx.ui.choice({ title: cp().presetName(p), text: L("Das Preset ist danach weg.", "The preset is gone afterwards."), options: [{ label: L("Löschen", "Delete"), value: 1, kind: "danger" }, { label: L("Behalten", "Keep it"), value: 0 }] });
      if (!yes) return;
      const d = st.v.data;
      d.presets.splice(st.edit, 1);
      if (d.active === st.edit) d.active = 0;
      else if (d.active > st.edit) d.active--;
      st.edit = Math.max(0, st.edit - 1);
      save();
      page.draw();
    }
  }
  function ask(title, value, max, done, hint) {
    const input = h("input", { class: "ig-in", type: "text", value, maxlength: max, spellcheck: "false", placeholder: hint || "" });
    const o = ctx.ui.overlay({ title, render: (el) => el.append(h("div", { class: "ig-lay-in" }, input)), buttons: [{ label: L("Fertig", "Done"), kind: "primary", onClick: () => done(input.value) }, { label: L("Abbrechen", "Cancel") }] });
    input.addEventListener("keydown", (e) => e.key === "Enter" && (done(input.value), o.close()));
    setTimeout(() => (input.focus(), input.select()), 60);
  }
  /** a new car from a code; in place of this one when the garage is full */
  const code = (page) =>
    ask(L("Code einfügen", "Paste a code"), "", 4000, async (s) => {
      const r = await call("importCode", { code: s, replace: full() ? st.edit : null }).catch(() => null);
      if (!r || !r.ok) return ctx.ui.toast(t(L("Das ist kein gültiger Code", "That is not a valid code")), "error");
      st.v = { ...st.v, ...r };
      st.edit = r.index;
      ctx.ui.toast(t(L("Design übernommen", "Design taken over")), "success");
      page.go("car");
      page.load();
    }, "hAZKC1wAHESq…");

  // ------------------------------------------------------------------ the pros' looks

  function pros(page) {
    if (!st.pros) {
      call("pros").then((x) => (st.pros = Array.isArray(x) ? x : []), () => (st.pros = [])).then(() => page.draw());
      return { left: { nodes: ig.line(L("Lade die Pros …", "Loading the pros …"), "dim") } };
    }
    const { fold } = cp();
    const q = fold(st.query).trim();
    const hit = st.pros.filter((p) => !q || fold(p.name).includes(q));
    const near = hit.filter((p) => p.inCareer);
    const list = near.length && near.length < hit.length ? [{ head: L("In deiner Karriere", "In your career"), key: "h1" }, ...near, { head: L("Alle Pros", "All pros"), key: "h2" }, ...hit.filter((p) => !p.inCareer)] : hit;
    const ld = ig.listDetail({
      id: "gr/pros",
      items: list.slice(0, 260),
      key: (x) => x.key,
      head: (x) => x.head,
      row: (x) => ({ title: x.name, side: [h("em", { class: "s-none" }, t(x.looks === 1 ? L("1 Look", "1 look") : L("{n} Looks", "{n} looks"), { n: x.looks })), ctx.icon("chevron", 24)] }),
      run: (x) => {
        st.pro = { key: x.key, name: x.name, looks: null };
        open(page, { pro: x.key });
        call("pro", { key: x.key }).then((r) => st.pro && st.pro.key === x.key && ((st.pro = r), page.draw()), () => null);
      },
      detail: () => null,
    });
    return { sub: L("Echte Designs der Profis", "Real designs of the pros"), left: { nodes: [find(page, L("Pro suchen …", "Search a pro …")), ig.scroll("gr/pros", ld.list, hit.length ? null : ig.line(L("Nichts gefunden", "Nothing found"), "dim"))] } };
  }
  function looks(page) {
    const pro = st.pro;
    if (!pro || !pro.looks) return { title: pro ? pro.name : "", left: { nodes: ig.line(L("Lade die Looks …", "Loading the looks …"), "dim") } };
    const { LOOK, slotLabel, ORDER } = cp();
    const ld = ig.listDetail({
      id: "gr/look/" + pro.key,
      items: pro.looks,
      key: (x) => String(x.id),
      onPick: (x) => peek({ preset: x.preset }),
      row: (x) => ({ title: x.body || pro.name, sub: [x.posted, LOOK.keyItems(x.preset, name, 2).map((y) => y[1]).join(", ")].filter(Boolean).join(" · "), art: x.preset.items && x.preset.items.body ? pic("body", x.preset.items.body.id) : ctx.icon("car", 30) }),
      run: (x) => take(page, pro, x),
      detail: (x) => [ig.panel(x.body || pro.name, ig.kv(ORDER.filter((k) => slotOf(k) && x.preset.items && x.preset.items[k]).slice(0, 9).map((k) => [slotLabel(k), name(k, x.preset.items[k].id) || "#" + x.preset.items[k].id]))), cta("gr/take", L("Übernehmen", "Take this look"), () => take(page, pro, x))],
    });
    return { title: pro.name, sub: t(L("{n} Looks, neueste zuerst", "{n} looks, newest first"), { n: pro.looks.length }), left: { nodes: ig.scroll("gr/looks", ld.list) }, right: { nodes: ld.detail } };
  }
  async function take(page, pro, x) {
    let replace = full() ? 1 : 0;
    if (!replace || presets().length) {
      const pick = await ctx.ui.choice({ title: pro.name + (x.body ? " · " + x.body : ""), options: [full() ? null : { label: L("Als neues Preset", "As a new preset"), value: "new", kind: "primary" }, { label: t(L("{name} ersetzen", "Replace {name}"), { name: cp().presetName(preset()) }), value: "replace" }].filter(Boolean) });
      if (!pick) return;
      replace = pick === "replace" ? 1 : 0;
    }
    await page.do(async () => {
      const v = await call("addPro", { key: pro.key, id: x.id, replace: replace ? st.edit : null });
      st.v = { ...st.v, ...v };
      st.edit = v.index;
      st.peek = null;
      st.pro = null;
      page.sub = null;
      page.part = "car";
      ig.car("boost");
      ctx.ui.toast(t(L("Aktiv: {name}", "Active: {name}"), { name: cp().presetName(presets()[v.index]) }), "success");
    });
  }
};
