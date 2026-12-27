"use strict";

/**
 * Decals of your own in the garage (game window and the menu inside Rocket League): the list both garages show, and
 * what one does with a decal: paint one, upload a picture, take the template to an AI or a drawing program, hand one on.
 * The garages themselves are ui.js and ingame/ui/p-garage.js; the editor is studio.js.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const KIT = ctx.decalKit;

  /** @type {any[]} */ let all = [];
  /** @type {Promise<any> | null} */ let asked = null;
  const listeners = new Set();
  const tell = () => listeners.forEach((fn) => fn());
  function load() {
    if (!asked)
      asked = ctx.invoke("decals").then(
        (r) => ((all = (r && r.list) || []), tell(), all),
        () => ((asked = null), all)
      );
    return asked;
  }
  ctx.on("presets", (m) => {
    if (!m || m.kind !== "decals" || !Array.isArray(m.list)) return;
    all = m.list;
    asked = Promise.resolve(all);
    tell();
  });

  const get = (id) => all.find((d) => d.id === id) || null;
  /** the decals made for a car, the newest first */
  const forBody = (body) => all.filter((d) => d.body === body);

  /** what a preset wears of its own on a team ("" none), and the preset with another one (model.js has the same rule) */
  const wrapOf = (p, side) => (p && p.wrap && ((side === "orange" && p.wrap.orange != null ? p.wrap.orange : p.wrap.blue) || "")) || "";
  /** changes the preset: the decal on one team; orange goes along with blue until it has its own */
  function setWrap(p, side, id) {
    const blue = side === "blue" ? id || "" : wrapOf(p, "blue");
    const orange = side === "orange" ? id || "" : p.wrap && p.wrap.orange != null ? p.wrap.orange : blue;
    if (!blue && !orange) delete p.wrap;
    else {
      p.wrap = {};
      if (blue) p.wrap.blue = blue;
      if (orange !== blue) p.wrap.orange = orange;
    }
  }
  const same = (p) => !!(p.wrap && p.wrap.orange != null);

  /** its picture for a list */
  const pic = (d, cls) => h("i", { class: ["od-pic", cls], style: d && d.thumb ? { backgroundImage: `url("${d.thumb}")` } : null });

  const problem = (r) => ctx.ui.toast(t(r && r.error === "full" ? L("Deine Sammlung ist voll. Lösche zuerst einen Aufkleber.", "Your collection is full. Delete a decal first.") : L("Das hat nicht geklappt.", "That did not work.")), "error");

  /**
   * A new decal for a car. look: { body, bodyName, primary, secondary }. Returns the saved one, or null.
   */
  async function create(look) {
    const how = await ctx.ui.choice({
      kicker: look.bodyName,
      title: L("Neuer Aufkleber", "New decal"),
      options: [
        { label: L("Selbst malen", "Paint one"), hint: L("Formen, Text und Striche, direkt auf deinem Auto", "Shapes, text and strokes, right on your car"), value: "paint", kind: "primary", first: true },
        { label: L("Bild hochladen", "Upload a picture"), hint: L("Dein fertiges Design als PNG, JPG oder WebP", "Your finished design as PNG, JPG or WebP"), value: "file" },
        { label: L("Vorlage für KI oder Zeichenprogramm", "Template for an AI or a drawing program"), hint: L("Das Auto flach ausgebreitet, dazu ein fertiger Text für die KI", "The car laid out flat, with a ready text for the AI"), value: "template" },
      ],
    });
    if (how === "paint") return ctx.decalStudio.open({ ...look });
    if (how === "file") return upload(look);
    if (how === "template") return template(look);
    return null;
  }

  async function upload(look) {
    const f = await ctx.decalStudio.pickFile();
    if (!f) return null;
    let p;
    try {
      p = await ctx.decalStudio.fileUrl(f);
    } catch (e) {
      ctx.ui.toast(t(L("Das ist kein Bild, das hier geht (PNG, JPG oder WebP).", "That is no picture that works here (PNG, JPG or WebP).")), "error");
      return null;
    }
    // a decal somebody handed on says which car it is for
    const note = /^data:image\/png/.test(p.raw) ? await ctx.invoke("decalNote", { picture: p.raw }).catch(() => null) : null;
    if (note && note.body !== look.body) {
      const other = ctx.ownDecals.bodyName(note.body);
      const go = await ctx.ui.choice({
        title: L("Für ein anderes Auto gemacht", "Made for another car"),
        text: t(L("Dieser Aufkleber ist für: {car}. Auf {mine} sitzt er nicht richtig.", "This decal is for: {car}. It does not sit right on {mine}."), { car: other || "?", mine: look.bodyName }),
        options: [{ label: t(L("Für {car} sichern", "Keep it for {car}"), { car: other || "?" }), value: "other", kind: "primary" }, { label: t(L("Trotzdem für {mine}", "For {mine} anyway"), { mine: look.bodyName }), value: "mine" }, { label: L("Abbrechen", "Cancel"), value: null }],
      });
      if (!go) return null;
      if (go === "other") look = { ...look, body: note.body, bodyName: other || "" };
    }
    const name = (note && note.name) || String(f.name || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 32);
    // not square: it goes in as big as it fits, and is put in place by hand
    if (p.w !== p.h) {
      const k = Math.min(KIT.SIDE / p.w, KIT.SIDE / p.h);
      const [w, hh] = [p.w * k, p.h * k];
      return ctx.decalStudio.open({ ...look, name, layers: { layers: [{ t: "image", src: p.url, x: (KIT.SIDE - w) / 2, y: (KIT.SIDE - hh) / 2, w, h: hh }] } });
    }
    return ctx.decalStudio.open({ ...look, name, picture: p.url });
  }

  /** the car laid out flat as a picture, and the text for the AI; then the way back in with the result */
  async function template(look) {
    const mesh = await ctx.decalStudio.meshOf(look.body);
    if (!mesh) {
      await ctx.ui.choice({ title: look.bodyName, text: L("Von diesem Auto gibt Rocket League die Form nicht her, darum gibt es dafür keine Vorlage. Mit \"Selbst malen\" oder \"Bild hochladen\" geht es trotzdem. Eine Vorlage gibt es zum Beispiel für Octane, Fennec und Dominus.", "Rocket League does not hand out this car's shape, so there is no template for it. \"Paint one\" and \"Upload a picture\" work all the same. There are templates for the Octane, the Fennec and the Dominus, for example."), options: [{ label: L("Verstanden", "Got it"), value: null }] });
      return null;
    }
    const lang = ctx.i18n.language() === "de" ? "de" : "en";
    const c = document.createElement("canvas");
    c.width = c.height = KIT.SIDE;
    KIT.drawTemplate(c.getContext("2d"), mesh.skin, "full", lang);
    const url = c.toDataURL("image/png");
    let wish = "";
    return new Promise((resolve) => {
      const saveIt = async () => {
        const r = await ctx.invoke("decalExport", { picture: url, name: `${t(L("Vorlage", "Template"))} ${look.bodyName}` }).catch(() => null);
        if (r && r.ok) ctx.ui.toast(t(L("Vorlage gespeichert: {file}", "Template saved: {file}"), { file: r.file }), "success");
        else if (!r || !r.canceled) problem(r);
      };
      const copyIt = async () => {
        try {
          await navigator.clipboard.writeText(KIT.brief(look.bodyName, lang, wish));
          ctx.ui.toast(t(L("Text kopiert. Schick ihn mit der Vorlage an deine KI.", "Text copied. Send it to your AI together with the template.")), "success");
        } catch (e) {
          const r = await ctx.invoke("decalExport", { text: KIT.brief(look.bodyName, lang, wish), name: `KI ${look.bodyName}` }).catch(() => null);
          if (r && r.ok) ctx.ui.toast(t(L("Text gespeichert: {file}", "Text saved: {file}"), { file: r.file }), "success");
        }
      };
      const o = ctx.ui.overlay({
        kind: "wide",
        title: t(L("Vorlage: {car}", "Template: {car}"), { car: look.bodyName }),
        render: (el) =>
          el.append(
            h(
              "div",
              { class: "od-tpl" },
              h("img", { src: url, alt: "" }),
              h(
                "ol",
                null,
                h("li", null, h("b", null, t(L("Vorlage speichern", "Save the template"))), h("p", null, t(L("Das Auto flach ausgebreitet. Jede Fläche trägt ihren Namen, der Pfeil zeigt zur Nase.", "The car laid out flat. Every area carries its name, the arrow points to the nose."))), h("button", { class: "rlc-btn", "data-focus-key": "od/save", "data-focus-default": "1", onclick: saveIt }, t(L("Speichern", "Save")))),
                h("li", null, h("b", null, t(L("Design machen lassen", "Have it designed"))), h("p", null, t(L("Schreib, was du willst, und schick den Text mit der Vorlage an eine KI, die Bilder macht. Oder male selbst darüber.", "Write what you want and send the text with the template to an AI that makes pictures. Or paint over it yourself."))), h("input", { class: "rlc-input ig-in", "data-focus-key": "od/wish", maxlength: 300, placeholder: t(L("Zum Beispiel: Neon-Drache in Lila und Schwarz", "For example: a neon dragon in purple and black")), oninput: (e) => (wish = e.target.value) }), h("button", { class: "rlc-btn", "data-focus-key": "od/copy", onclick: copyIt }, t(L("Text kopieren", "Copy the text")))),
                h("li", null, h("b", null, t(L("Ergebnis hochladen", "Upload the result"))), h("p", null, t(L("Das fertige Bild kommt auf dein Auto, du siehst es sofort in 3D.", "The finished picture goes on your car, you see it in 3D at once."))), h("button", { class: "rlc-btn gold", "data-focus-key": "od/up", onclick: () => o.close("up") }, t(L("Bild wählen", "Choose the picture"))))
              )
            )
          ),
        onClose: (v) => resolve(v === "up" ? upload(look) : null),
      });
    });
  }

  /** paint on a decal that is there */
  async function edit(id, look) {
    const d = await ctx.invoke("decal", { id }).catch(() => null);
    if (!d) return problem(null), null;
    return ctx.decalStudio.open({ ...look, body: d.body, bodyName: ctx.ownDecals.bodyName(d.body) || look.bodyName, id: d.id, name: d.name, layers: d.layersData || null, picture: d.layersData ? null : d.picture });
  }

  /** what one can do with a decal; look: as in create. Returns { did: "wear" | "edit" | "removed", decal } or null */
  async function menu(id, look, wearing) {
    const d = get(id);
    if (!d) return null;
    const what = await ctx.ui.choice({
      kicker: ctx.ownDecals.bodyName(d.body),
      title: d.name,
      options: [
        wearing ? null : { label: L("Aufs Auto", "Put it on the car"), value: "wear", kind: "primary", first: true },
        { label: L("Bearbeiten", "Edit"), value: "edit" },
        { label: L("Umbenennen", "Rename"), value: "name" },
        { label: L("Als Datei speichern", "Save as a file"), hint: L("Zum Weitergeben: Freunde laden das Bild bei sich hoch", "To hand on: friends upload the picture on their side"), value: "file" },
        { label: L("Löschen", "Delete"), value: "del", kind: "danger" },
      ].filter(Boolean),
    });
    if (what === "wear") return { did: "wear", decal: d };
    if (what === "edit") {
      const r = await edit(id, look);
      return r ? { did: "edit", decal: r } : null;
    }
    if (what === "name") {
      const name = await new Promise((resolve) => {
        let input;
        const o = ctx.ui.overlay({
          kind: "popup",
          title: L("Aufkleber umbenennen", "Rename the decal"),
          render(el) {
            input = h("input", { class: "rlc-input ig-in", maxlength: 32, value: d.name, spellcheck: "false", onkeydown: (e) => e.key === "Enter" && o.close(input.value) });
            el.append(input);
            setTimeout(() => (input.focus(), input.select()), 60);
          },
          buttons: [{ label: L("Abbrechen", "Cancel"), value: null }, { label: L("Fertig", "Done"), kind: "gold", onClick: () => input.value }],
          onClose: (v) => resolve(typeof v === "string" ? v : null),
        });
      });
      if (name && name.trim()) await ctx.invoke("decalRename", { id, name }).catch(() => null);
      return null;
    }
    if (what === "file") {
      const r = await ctx.invoke("decalExport", { id }).catch(() => null);
      if (r && r.ok) ctx.ui.toast(t(L("Gespeichert: {file}", "Saved: {file}"), { file: r.file }), "success");
      else if (!r || !r.canceled) problem(r);
      return null;
    }
    if (what === "del") {
      const yes = await ctx.ui.choice({ title: d.name, text: L("Der Aufkleber ist danach weg, auch von den Presets, die ihn tragen.", "The decal is gone afterwards, from the presets that wear it too."), options: [{ label: L("Löschen", "Delete"), value: 1, kind: "danger" }, { label: L("Behalten", "Keep it"), value: 0 }] });
      if (!yes) return null;
      const r = await ctx.invoke("decalRemove", { id }).catch(() => null);
      if (!r || !r.ok) return problem(r), null;
      return { did: "removed", decal: d };
    }
    return null;
  }

  ctx.ownDecals = {
    load,
    get,
    list: () => all,
    forBody,
    wrapOf,
    setWrap,
    differs: same,
    pic,
    create,
    edit,
    menu,
    /** the name of a car: ui.js knows it (the item list) */
    bodyName: (/** @type {number} */ id) => String(id),
    /** fn is called when the library changed; returns the way out */
    onChange: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
  };
  ctx.ui.addStyle(`
.od-pic { flex: none; display: block; width: 40px; height: 40px; border-radius: 9px; background: #1a1d23 center / cover no-repeat; box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); }
.od-tpl { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 28px; align-items: start; padding-bottom: 16px; }
.od-tpl img { width: 100%; border-radius: 14px; border: 1px solid var(--rlc-line-2); }
.od-tpl ol { margin: 0; padding: 0 0 0 22px; display: grid; gap: 20px; } .od-tpl li::marker { color: var(--rlc-gold); font-weight: 750; }
.od-tpl b { font-size: 16px; } .od-tpl p { margin: 4px 0 10px; color: var(--rlc-text-dim); font-size: 14px; line-height: 1.45; } .od-tpl input { width: 100%; margin-bottom: 10px; }
`);
};
