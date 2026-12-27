"use strict";

/**
 * Pages of this menu that stand in for a page of the hub (see PAGES.md). A page says what it shows; title, way back,
 * parts (L1/R1), loading, redrawing and the car's place are done here.
 */
module.exports = function activate(ctx) {
  const ig = ctx.ig;
  if (!ig) return;
  const { h, L, t, safe, text } = ig;

  // ------------------------------------------------------------------ more building blocks

  /** one line of a list: small picture, name, a line under it, something on the right
   *  @param {{ key?: string, art?: any, title: any, sub?: any, side?: any, on?: boolean, run?: () => void, first?: boolean, i?: number, cls?: string, off?: boolean }} o */
  const row = (o) =>
    h(
      o.run ? "button" : "div",
      { class: ["g-row", o.on && "on", o.cls], style: { "--i": Math.min(o.i || 0, 14) }, "data-focus-key": o.run ? o.key : null, "data-focus-default": o.first ? "1" : null, onclick: o.run || null, disabled: o.off ? true : null },
      o.art ? h("span", { class: "g-art" }, o.art) : null,
      h("span", { class: "g-txt" }, h("b", null, text(o.title)), o.sub ? h("small", null, text(o.sub)) : null),
      o.side != null && o.side !== "" ? h("span", { class: "g-end" }, text(o.side)) : null
    );
  /** a small box with a picture (clubs, items, titles): several in a grid */
  const tile = (o) =>
    h(
      "button",
      { class: ["ig-tile g-glass", o.on && "on", o.cls], style: { "--i": Math.min(o.i || 0, 24) }, "data-focus-key": o.key, "data-focus-default": o.first ? "1" : null, onclick: o.run, disabled: o.off ? true : null },
      o.art || null,
      h("b", null, text(o.title)),
      o.sub ? h("small", null, text(o.sub)) : null
    );
  const grid = (cols, tiles, cls) => h("div", { class: ["g-grid", cls], style: { "--cols": cols } }, tiles);
  /** a table. cols: { label, w (CSS width, default 1fr), left } ; rows: { cells, me, run, key, first } */
  const table = (cols, rows, cls) => {
    const w = cols.map((c) => c.w || "1fr").join(" ");
    return h(
      "div",
      { class: ["g-table", cls], style: { "--w": w } },
      h("div", { class: "g-th" }, cols.map((c) => h("span", { class: c.left ? "l" : "" }, text(c.label)))),
      rows.map((r) => h(r.run ? "button" : "div", { class: ["g-tr", r.me && "me", r.cls], "data-focus-key": r.run ? r.key : null, "data-focus-default": r.first ? "1" : null, onclick: r.run || null }, r.cells.map((c, i) => h("span", { class: cols[i] && cols[i].left ? "l" : "" }, c == null ? "–" : text(c)))))
    );
  };
  /** names and values under each other: [[label, value, "good" | "bad" | ""]] */
  const kv = (list) => h("div", { class: "g-kv" }, list.filter(Boolean).map(([a, b, c]) => h("div", { class: c || "" }, h("span", null, text(a)), h("b", null, text(b)))));
  /** a glass panel; with a title it starts with a small grey line */
  const panel = (title, ...nodes) => h("div", { class: "g-panel g-glass mv" }, title ? h("span", { class: "g-k" }, text(title)) : null, nodes);
  const inset = (...nodes) => h("div", { class: "g-box" }, nodes);
  const line = (x, cls) => h("p", { class: ["g-line", cls] }, text(x));
  /** one or more big numbers in a row: [{ label, value, sub, cls }] */
  const big = (list) => h("div", { class: "g-big" }, list.filter(Boolean).map((x) => h("div", { class: x.cls || "" }, h("small", null, text(x.label)), h("b", null, text(x.value)), x.sub ? h("em", null, text(x.sub)) : null)));
  /** a value from 0 to 1 with its name and number */
  const meter = (label, p, value, warm) => h("div", { class: "g-meter" }, h("span", null, h("span", null, text(label)), h("b", null, value == null ? Math.round(p * 100) + " %" : text(value))), ig.track(p, warm));
  const empty = (icon, title, sub) => h("div", { class: "g-empty g-glass mv" }, ctx.icon(icon || "info", 54), h("b", null, text(title)), sub ? h("span", null, text(sub)) : null);
  /**
   * All columns that changed are measured together once per picture: first everything is written, then everything
   * read, then written again. One after the other, each of them had the browser lay out the whole page anew.
   */
  /** @type {Set<any>} */
  const changed = new Set();
  const measure = (box) => {
    changed.add(box);
    if (changed.size > 1) return;
    requestAnimationFrame(() => {
      const list = [...changed].filter((x) => x.isConnected);
      changed.clear();
      const was = list.map((x) => (x.classList.contains("g-fit") ? x.scrollTop : 0));
      for (const x of list) if (x.classList.contains("g-fit")) (x.classList.remove("g-fit"), (x.style.width = ""));
      const size = list.map((x) => (x.querySelector(".g-scroll") || x.scrollHeight <= (x.classList.contains("g-over") ? 580 : 700) ? 0 : x.offsetWidth));
      list.forEach((x, i) => {
        if (!size[i]) return;
        x.style.width = size[i] + 28 + "px"; // as wide as before, and the room at its sides (own.css)
        x.classList.add("g-fit");
        if (was[i]) x.scrollTop = was[i];
      });
    });
  };
  /**
   * A column scrolls when it is higher than its place (a player one knows well has twice the lines of a
   * stranger: the buttons below them lay under the bar and out of the picture). What it shows changes with the
   * selection, so it is looked at with every change.
   */
  const fits = (box) => {
    if (box.querySelector(".g-scroll")) return;
    const look = () => measure(box);
    look();
    if (typeof MutationObserver === "function") new MutationObserver(() => {
      if (box.classList.contains("g-fit") && !box.contains(ctx.focus.current)) box.scrollTop = 0; // somebody else is selected: from the top
      look();
    }).observe(box, { childList: true, subtree: true });
  };
  const seg = (list, on, pick) => h("div", { class: "ig-seg rlc-no-focus" }, list.map((x) => h("button", { class: x.id === on ? "on" : "", tabindex: "-1", onclick: () => pick(x.id) }, text(x.title), x.badge ? h("em", null, String(x.badge)) : null)));
  /** a face or another photo that fills its box @param {string} url */
  const photo = (url, cls, pos) => h("span", { class: ["ig-photo", cls], style: url ? { backgroundImage: `url("${url}")`, backgroundPosition: pos || "50% 30%" } : null }, url ? null : ctx.icon("user", 34));
  /**
   * A rating as the game shows it: a player nobody has scouted has a range, or a question mark. Every page asks here
   * (some gave the number away).
   * @param {any} p { id, rating, isUser }
   */
  ig.rated = (p) => {
    if (!p) return "?";
    const v = safe(() => ctx.game.get("viewOf")(p.id), null);
    if (!v || p.isUser || v.ratingKnown !== false) return p.rating == null ? "?" : String(Math.round(Number(p.rating)));
    return v.est ? `${v.est.ratingLo}–${v.est.ratingHi}` : "?";
  };
  /** a column that scrolls by itself; id keeps its place when the page is drawn again */
  const scroll = (id, ...nodes) => {
    const el = h("div", { class: "g-scroll", "data-scroll": id }, nodes);
    // (a long list draws only the rows in sight: it follows this column; frame.js asks again once its place is back)
    for (const n of nodes) if (n && n.__window) (n.__window.bind(el), (el.__window = n.__window));
    return el;
  };

  /**
   * A list on the left, and on the right what is selected: the panel follows the selection.
   * high: the height of a row with its gap; a long list then only holds the rows in sight (renderer/windowed.js).
   * @param {{ id: string, items: any[], key: (x: any) => string, head?: (x: any) => any, row: (x: any, i: number) => any, detail: (x: any) => any, card?: boolean, high?: number, run?: (x: any) => void, onPick?: (x: any) => void }} o
   * @returns {{ list: HTMLElement, detail: HTMLElement, at: () => any }}
   */
  const picked = new Map();
  /** what a list stands on when it is drawn next */
  ig.pick = (id, key) => picked.set(id, String(key));
  const listDetail = (o) => {
    const box = h("div", { class: "g-detail" });
    /** @type {Map<number, any>} */
    let nodes = new Map();
    /** @type {any} */
    let win = null;
    const real = (x) => !(o.head && o.head(x));
    let at = Math.max(0, o.items.findIndex((x) => o.key(x) === picked.get(o.id)));
    if (o.items[at] && !real(o.items[at])) at = Math.max(0, o.items.findIndex(real));
    const show = (i) => {
      at = i;
      const x = o.items[i];
      if (!x) return;
      picked.set(o.id, o.key(x));
      nodes.forEach((n, k) => n.classList.toggle("on", k === i));
      if (win) win.sync(); // its neighbours are there before the next press
      box.replaceChildren(...[o.detail(x)].flat(3).filter((n) => n != null && n !== false));
      if (o.onPick) o.onPick(x);
    };
    const make = (i) => {
      const x = o.items[i];
      // a line between the rows, not something to select
      const line = o.head && o.head(x);
      if (line) return h("div", { class: "g-hd" }, text(line));
      const opt = { key: `${o.id}/${o.key(x)}`, i, first: i === at, run: () => (at === i || !ctx.input.pointer ? o.run && o.run(x) : show(i)), ...o.row(x, i) };
      const n = o.card ? ig.card(opt) : row(opt);
      n.addEventListener("focus", () => show(i));
      n.addEventListener("mouseenter", () => ctx.input.pointer && show(i));
      if (win) n.classList.toggle("on", i === at);
      return n;
    };
    const cls = ["g-cards", o.card ? "g-tight" : "g-rows"];
    let list;
    if (o.high && ctx.ui.windowed && o.items.length > 30) {
      win = ctx.ui.windowed({ heights: o.items.map((x) => (real(x) ? o.high : 50)), make, keep: () => [at - 1, at, at + 1], className: cls.join(" ") + " g-win" });
      nodes = win.nodes;
      list = win.el;
      list.__window = win;
    } else {
      o.items.forEach((x, i) => nodes.set(i, make(i)));
      list = h("div", { class: cls }, [...nodes.values()]);
    }
    if (o.items.some(real)) show(at);
    return { list, detail: box, at: () => o.items[at] };
  };

  Object.assign(ig, { row, tile, grid, table, kv, panel, inset, line, big, meter, empty, seg, photo, scroll, listDetail });

  // ------------------------------------------------------------------ a page

  /**
   * @param {string} id the tab it stands in for ("stats.me"); with over: a name of its own, page.show() opens it
   * @param {{
   *   place?: string | ((v: any, part: string) => string), mid?: number | boolean, wide?: boolean,
   *   title?: any | ((v: any) => any), sub?: any | ((v: any, part: string) => any),
   *   over?: boolean, when?: () => boolean, load?: () => any, every?: number, sig?: (v: any, part: string) => any,
   *   parts?: { id: string, title: any, badge?: any }[] | ((v: any) => { id: string, title: any, badge?: any }[]),
   *   view: (v: any, part: string, page: any) => any, back?: (page: any) => boolean, action?: (a: string, page: any) => boolean, hints?: (v: any, part: string) => any[]
   * }} def
   */
  ig.own = (id, def) => {
    const val = (x, ...a) => (typeof x === "function" ? x(...a) : x);
    const page = {
      id,
      /** a page over whatever is there (over: true): what the hub shows as a window of its own */
      show() {
        while (page.sub) page.sub = null;
        page.v = null;
        ig.showOver("tab/" + id);
        page.load();
      },
      /** @type {any} */ v: null,
      /** @type {any} */ err: null,
      part: "",
      /** a page inside the page (a player, a club): set by page.open, gone with back */
      /** @type {any} */ sub: null,
      at: 0,
      busy: false,
      /** load() was asked for while one ran: what it asks may have changed since (a search, a filter) */
      again: false,
      /** L1/R1 pressed while it still loads: done when its parts are known */
      early: 0,
      /** what stood on the page after the last drawing (seen()), and when that was */
      drawn: "",
      drawnAt: 0,
      seen: () => safe(() => JSON.stringify([ig.world(), page.part, !!page.err, page.v], (_, x) => (typeof x === "function" ? undefined : x)), "") || String(Date.now()),
      /** ask for fresh data, then draw. itself: the page does it every few seconds: with nothing new it stays as it stands */
      async load(itself = false) {
        if (page.busy) return void (page.again = true);
        page.busy = true;
        page.at = Date.now();
        try {
          page.v = def.load ? await def.load() : {};
          page.err = null;
        } catch (e) {
          page.err = e;
          ctx.log.warn(id + ":", e);
        }
        page.busy = false;
        const turned = !!page.early;
        if (page.early) turn(page.early, true);
        page.early = 0;
        // (every half minute it is drawn anyway: "in 3 minutes" goes on)
        if (!itself || turned || page.again || Date.now() - page.drawnAt > 30000 || page.seen() !== page.drawn) page.draw();
        if (page.again) {
          page.again = false;
          return page.load();
        }
      },
      draw: () => {
        page.drawn = page.seen();
        page.drawnAt = Date.now();
        return ig.state.front === "tab/" + id && ig.redraw();
      },
      open(x) {
        page.sub = x;
        ctx.focus.unmark();
        page.draw();
      },
      go(part) {
        if (part === page.part) return;
        page.part = part;
        page.sub = null;
        page.draw();
      },
      /** run something, say it when it fails, then load again */
      async do(fn, ok) {
        try {
          const r = await fn();
          if (r && r.error) throw new Error(typeof r.error === "string" ? r.error : t(r.error));
          if (ok) ctx.ui.toast(text(ok), "success");
        } catch (e) {
          ctx.ui.toast(e.message || String(e), "error");
        }
        return page.load();
      },
    };
    const extras = () => ig.extrasOf(id);
    /** the page's own parts, then the ones plugins add to it (plugins.js) */
    const parts = () => {
      if (page.v == null) return [];
      const own = val(def.parts, page.v) || [];
      const more = extras().flatMap((/** @type {any} */ x) => x.parts(page.v));
      return more.length ? [...(own.length ? own : [{ id: "", title: L("Übersicht", "Overview") }]), ...more] : own;
    };
    /** the part of a plugin that is on screen, or null: the page's own functions know nothing of it */
    const theirs = () => (page.part.includes("/") && parts().find((x) => x.id === page.part && x.view)) || null;
    /** a plugin's panels and buttons, below what the page shows @param {any} out */
    const withExtras = (out) => {
      for (const x of extras()) {
        const a = [page.v, page.part, page];
        const left = out.left ? x.left(...a) : [];
        const right = out.right || (!out.full && !out.wide) ? x.right(...a) : [];
        const buttons = x.buttons(...a);
        if (left.length) out = { ...out, left: { ...out.left, nodes: [out.left.nodes, h("div", { class: "g-ext" }, left)] } };
        if (right.length) out = { ...out, right: { ...(out.right || {}), nodes: [(out.right || {}).nodes, h("div", { class: "g-ext" }, right)] } };
        if (!buttons.length) continue;
        const at = out.right ? "right" : "left";
        if (out.bar) out = { ...out, bar: { ...out.bar, more: [...(out.bar.more || []), ...buttons] } };
        else if (out[at]) out = { ...out, [at]: { ...out[at], nodes: [out[at].nodes, h("div", { class: "g-btns mv" }, buttons)] } };
      }
      return out;
    };
    /** inside the page (a training area): the bar lists its neighbours, so L1/R1 lead on from here too */
    const mates = () => {
      const m = page.v != null && page.sub && def.mates ? safe(() => def.mates(page), null) : null;
      return m && m.list && m.list.length > 1 ? m : null;
    };
    const partNow = () => {
      const list = parts();
      if (list.length && !list.some((x) => x.id === page.part)) page.part = list[0].id;
      return page.part;
    };
    /** n parts further @param {number} n @param {boolean} [still] draws later */
    const turn = (n, still) => {
      const list = parts();
      if (list.length < 2) return false;
      const to = list[(((Math.max(0, list.findIndex((x) => x.id === partNow())) + n) % list.length) + list.length) % list.length].id;
      if (still) page.part = to;
      else page.go(to);
      return true;
    };
    const leave = () => {
      if (page.sub) {
        page.sub = null;
        ctx.focus.unmark();
        page.draw();
        // back on the button it was opened with
        if (!ctx.input.pointer)
          requestAnimationFrame(() => {
            const el = ig.state.front === "tab/" + id && ig.state.el;
            const at = el && ig.startOf(el, true);
            if (at) ctx.focus.mark(at, true, true);
          });
        return;
      }
      if (def.back && def.back(page)) return;
      if (def.over) return void ig.leaveOver();
      ig.goBack();
    };
    ig.screens.set("tab/" + id, {
      page,
      shot: () => ig.placeOf(id) || (theirs() ? theirs().place : val(def.place, page.v, page.part)) || "page",
      mid: () => (ig.placeOf(id) ? ig.midOf(ig.placeOf(id)) : def.mid === true ? 0.05 : def.mid),
      // the hub's page is not drawn under this one; keep: this page needs something of it
      alone: !!def.alone,
      when: def.when || (() => def.over || !!ig.career()),
      sig: () => {
        if (!ig.away && !page.busy && (page.v == null ? Date.now() - page.at > 1500 : Date.now() - page.at > (def.every || 6000))) page.load(true);
        return JSON.stringify([page.part, page.v == null, def.sig ? safe(() => def.sig(page.v, page.part), 0) : page.v, extras().map((/** @type {any} */ x) => (page.v == null ? 0 : [x.sig(page.v, page.part), x.parts(page.v).map((/** @type {any} */ p) => [p.id, t(p.title), p.badge])]))], (_, x) => (typeof x === "function" ? undefined : x));
      },
      draw(el) {
        const part = partNow();
        const list = parts();
        const near = list.length > 1 ? null : mates();
        const title = (page.v == null && typeof def.title === "function" ? "" : val(def.title, page.v)) || safe(() => ig.nameOf(RLC.shell.tabs.get(id)), "");
        // a page that turns to another of its parts while it is drawn (an invitation opens Career on its offers) is drawn
        // by then: this round is over, or it would paint "could not be loaded" over it
        const round = (page.round = (page.round || 0) + 1);
        const their = theirs();
        const drawn = page.v == null ? null : safe(() => (their ? their.view(page.v, page) : def.view(page.v, part, page)), null);
        // (a page inside the page is about one thing, a plugin's part is all its own)
        const made = drawn && !their && !page.sub ? withExtras(drawn) : drawn;
        if (page.round !== round) return;
        const out = page.v == null ? null : made || logged();
        el.classList.toggle("g-two", !!(out && out.right));
        el.classList.toggle("g-parts", list.length > 1 || !!near);
        el.append(ig.head((out && out.title) || title, (out && out.sub) || (page.v == null && typeof def.sub === "function" ? "" : their ? their.sub : val(def.sub, page.v, part)) || "", leave, page.sub || def.over ? L("Zurück", "Back") : null));
        if (list.length > 1) el.append(h("div", { class: "ig-bar" }, ...ig.keys("pages").slice(0, 1), seg(list, part, page.go), ...ig.keys("pages").slice(1), (out && out.tools) || null));
        else if (near) el.append(h("div", { class: "ig-bar" }, ...ig.keys("pages").slice(0, 1), seg(near.list, near.at, near.go), ...ig.keys("pages").slice(1), (out && out.tools) || null));
        if (!out) {
          if (page.err || page.v != null) el.append(h("div", { class: "g-left" }, empty("info", L("Das liess sich nicht laden", "This could not be loaded"), page.err ? page.err.message : "")));
          return;
        }
        const col = (c, cls) => {
          if (!c) return;
          const box = h("div", { class: [cls, out.wide && "g-w", out.bar && "g-over"] }, c.title ? ig.sec(c.title) : null, c.nodes);
          el.append(box);
          fits(box);
        };
        col(out.left, "g-left");
        col(out.right, "g-right");
        if (out.full) el.append(h("div", { class: ["g-full", out.bar && "g-over"] }, out.full));
        if (out.bar) {
          const b = ig.bar(out.bar.say || [], out.bar.cta);
          for (const x of out.bar.more || []) b.insertBefore(x, b.lastChild);
          el.append(b);
        }
      },
      action(a) {
        if (theirs() ? theirs().action && theirs().action(a, page) : def.action && def.action(a, page)) return true;
        if (a !== "pagePrev" && a !== "pageNext") return false;
        const n = a === "pageNext" ? 1 : -1;
        if (page.v == null && !page.err && def.parts) return (page.early += n), true;
        const near = mates();
        if (near && parts().length < 2) {
          const i = Math.max(0, near.list.findIndex((x) => x.id === near.at));
          near.go(near.list[(((i + n) % near.list.length) + near.list.length) % near.list.length].id);
          return true;
        }
        return turn(n);
      },
      back: leave,
      hints: () => [["confirm", L("Auswählen", "Select")], ...(parts().length > 1 || mates() ? [["pages", L("Bereich", "Section")]] : []), ...((page.v != null && !theirs() && def.hints && def.hints(page.v, page.part)) || []), ["back", page.sub || def.over || (ig.cameFrom && ig.cameFrom()) ? L("Zurück", "Back") : L("Menü", "Menu")]],
    });
    const logged = () => (ctx.log.warn(id + ": nothing drawn"), null);
    return page;
  };
};
