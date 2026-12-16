"use strict";

/**
 * Co-op in the window: the first tab of the Social panel (hold △ / Tab).
 *  - host (a career open): "Mitspieler einladen" makes a code (a card with the code and Copy), the invited friends with
 *    an online dot; a code not used yet can be shown again or taken back
 *  - friend: "Code eingeben" (once), then the hosts with their career and online dot
 * The look is the Social panel's own (its sx- styles), plus a few cp- ones.
 */
module.exports = function activate(ctx) {
  const ui = ctx.ui;
  const { h } = ctx.dom;
  const icon = (n, s) => (ctx.icon ? ctx.icon(n, s || 16) : null);
  const L = (de, en) => ({ de, en });
  const t = (de, en, vars) => ctx.t(L(de, en), vars);
  const TAB = "coop.side";

  ui.addStyle(`
    .cp-input { width: 100%; box-sizing: border-box; height: 46px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--rlc-line-2);
      background: rgba(0,0,0,.25); color: var(--rlc-text); font: 600 15px var(--rlc-font-num); letter-spacing: .06em; text-transform: uppercase; }
    .cp-input:focus { outline: none; border-color: var(--rlc-gold); }
    .cp-code { display: block; padding: 12px 14px; border-radius: 12px; background: rgba(0,0,0,.3); border: 1px dashed rgba(229,180,83,.5);
      color: var(--rlc-gold-2); font: 700 15px var(--rlc-font-num); letter-spacing: .06em; text-align: center; word-break: break-all; user-select: text; }
    .cp-dot { width: 10px; height: 10px; border-radius: 50%; background: rgba(255,255,255,.18); flex: none; }
    .cp-dot.on { background: var(--rlc-ok); box-shadow: 0 0 8px rgba(79,200,131,.6); }
    .cp-state { color: var(--rlc-text-faint); font-size: 12px; }
    .cp-err { color: var(--rlc-bad); font-size: 12.5px; }
  `);

  let v = null;
  let shownCode = null; // { id, code } the card open right now
  let codeInput = "";
  let error = "";
  let busy = false;

  const ERR = {
    empty: L("Bitte den Code eingeben.", "Please enter the code."),
    chars: L("Das ist kein BoostHub-Code.", "That is not a BoostHub code."),
    length: L("Der Code ist zu kurz oder zu lang.", "The code is too short or too long."),
    version: L("Dieser Code ist von einer anderen BoostHub-Version.", "This code is from another BoostHub version."),
    typo: L("Da stimmt ein Zeichen nicht. Am besten kopieren und einfügen.", "One character is wrong. Best copy and paste it."),
    own: L("Das ist dein eigener Code: schick ihn deinem Freund.", "That is your own code: send it to your friend."),
    full: L("Höchstens 20 Freunde pro Karriere.", "At most 20 friends per career."),
    career: L("Lade zuerst eine Karriere.", "Load a career first."),
  };

  function load(api) {
    ctx.invoke("view").then(
      (r) => {
        v = r;
        if (api) api.refresh();
        else if (ui.sideOpen && ui.sideTab === TAB) ui.refreshSide();
      },
      () => {}
    );
  }

  const dot = (on) => h("span", { class: ["cp-dot", on && "on"] });
  const initials = (n) =>
    String(n || "?")
      .replace(/[^\p{L}\p{N} ]/gu, "")
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";
  const face = (name) => h("span", { class: "sx-face", style: { width: "40px", height: "40px", fontSize: "14px" } }, initials(name));

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      ui.toast(t("Code kopiert", "Code copied"), "ok");
    } catch (e) {
      ui.toast(t("Kopieren ging nicht: markiere den Code", "Copying failed: select the code"), "error");
    }
  }

  function draw(el, api) {
    if (!v) {
      el.append(h("div", { class: "sx-empty" }, t("Lädt …", "Loading …")));
      load(api);
      return;
    }
    const box = h("div", { class: "sx" });

    // ---- the host side: invite (only with a career open)
    if (v.inCareer) {
      if (shownCode) {
        box.append(
          h(
            "div",
            { class: "sx-card hot" },
            h("span", { class: "sx-kicker" }, t("Einladung", "Invite")),
            h("b", null, t("Schick diesen Code deinem Freund", "Send this code to your friend")),
            h("span", { class: "cp-code" }, shownCode.code),
            h(
              "div",
              { class: "sx-btns" },
              h("button", { class: "sx-btn gold", "data-focus-key": "coop/copy", "data-focus-default": "", onclick: () => copy(shownCode.code) }, icon("check"), t("Kopieren", "Copy")),
              h("button", { class: "sx-btn", "data-focus-key": "coop/done", onclick: () => ((shownCode = null), api.refresh()) }, t("Fertig", "Done"))
            ),
            h("span", { class: "sx-tip" }, t("Er gibt den Code einmal in seinem Hub ein (Social → Co-op). Ab dann seht ihr euch, wenn ihr online seid. Der Code gilt nur für ihn.", "They enter it once in their hub (Social → Co-op). From then on you see each other when you are online. The code is for them only."))
          )
        );
      } else {
        box.append(
          h(
            "button",
            {
              class: "sx-btn wide gold",
              "data-focus-key": "coop/invite",
              "data-focus-default": "",
              disabled: busy || null,
              onclick: async () => {
                busy = true;
                const r = await ctx.invoke("invite").catch(() => null);
                busy = false;
                if (r && r.ok) {
                  shownCode = { id: r.id, code: r.code };
                  copy(r.code);
                } else ui.toast(t(ERR[(r && r.error) || "career"].de, ERR[(r && r.error) || "career"].en), "error");
                load(api);
              },
            },
            icon("globe"),
            t("Mitspieler einladen", "Invite a player")
          )
        );
      }
      if (v.hosting.length) {
        box.append(h("div", { class: "sx-sec" }, t("In deiner Karriere", "In your career"), h("i", null, `${v.hosting.length}/${v.max}`)));
        box.append(
          h(
            "div",
            { class: "sx-list" },
            v.hosting.map((x) =>
              h(
                "div",
                { class: "sx-row" },
                face(x.friend && x.friend.name),
                h(
                  "span",
                  { class: "sx-main" },
                  h("span", { class: "sx-name" }, h("b", null, (x.friend && x.friend.name) || t("Wartet auf den Code", "Waiting for the code"))),
                  h("span", { class: "sx-sub" }, x.code ? t("Code noch nicht eingegeben", "Code not entered yet") : x.online ? (x.linked ? t("Online · verbunden", "Online · linked") : t("Online", "Online")) : t("Offline", "Offline"))
                ),
                h(
                  "span",
                  { class: "sx-right" },
                  x.code ? h("button", { class: "sx-btn", "data-focus-key": `coop/show/${x.id}`, onclick: () => ((shownCode = { id: x.id, code: x.code }), api.refresh()) }, t("Code", "Code")) : dot(x.online),
                  h(
                    "button",
                    {
                      class: "sx-btn bad",
                      "data-focus-key": `coop/revoke/${x.id}`,
                      title: t("Einladung beenden", "End the invite"),
                      onclick: async () => {
                        const ok = await ctx.ui.kit.confirm({
                          title: t("Co-op beenden?", "End co-op?"),
                          text: x.friend && x.friend.name ? t("{name} kann deine Karriere nicht mehr mitspielen. Sein Spieler bleibt in der Karriere.", "{name} can no longer play your career. Their player stays in the career.", { name: x.friend.name }) : t("Der Code gilt dann nicht mehr.", "The code stops working."),
                          yes: L("Beenden", "End"),
                          danger: true,
                        });
                        if (!ok) return;
                        await ctx.invoke("revoke", { id: x.id }).catch(() => null);
                        if (shownCode && shownCode.id === x.id) shownCode = null;
                        load(api);
                      },
                    },
                    icon("exit")
                  )
                )
              )
            )
          )
        );
      }
    }

    // ---- the friend side: enter a code, the hosts
    if (v.joined.length) {
      box.append(h("div", { class: "sx-sec" }, t("Karrieren von Freunden", "Friends' careers")));
      box.append(
        h(
          "div",
          { class: "sx-list" },
          v.joined.map((x) =>
            h(
              "div",
              { class: "sx-row" },
              face(x.host && x.host.name),
              h(
                "span",
                { class: "sx-main" },
                h("span", { class: "sx-name" }, h("b", null, (x.host && x.host.name) || t("Host", "Host")), x.host && x.host.career ? h("small", null, x.host.career) : null),
                h(
                  "span",
                  { class: "sx-sub" },
                  !x.host
                    ? t("Wartet, bis der Host online ist", "Waiting for the host to come online")
                    : x.online
                    ? x.host.careerOpen
                      ? x.host.you
                        ? t("Online · du spielst als {name}", "Online · you play as {name}", { name: x.host.you.name })
                        : t("Online · Karriere offen", "Online · career open")
                      : t("Online · keine Karriere offen", "Online · no career open")
                    : t("Offline", "Offline")
                )
              ),
              h("span", { class: "sx-right" }, dot(x.online))
            )
          )
        )
      );
    }
    box.append(h("div", { class: "sx-sec" }, t("Code von einem Freund", "A friend's code")));
    const input = h("input", {
      class: "cp-input",
      "data-focus-key": "coop/code",
      placeholder: "BH-XXXX-XXXX-…",
      value: codeInput,
      spellcheck: "false",
      oninput: (e) => {
        codeInput = e.target.value;
        error = "";
      },
    });
    box.append(
      input,
      h(
        "button",
        {
          class: "sx-btn wide",
          "data-focus-key": "coop/redeem",
          disabled: busy || null,
          onclick: async () => {
            busy = true;
            const r = await ctx.invoke("redeem", { code: codeInput }).catch(() => null);
            busy = false;
            if (r && r.ok) {
              codeInput = "";
              error = "";
              ui.toast(r.already ? t("Den hast du schon", "You have that one already") : t("Verbunden. Sobald der Host online ist, seht ihr euch.", "Linked. You see each other once the host is online."), "ok");
            } else error = ctx.t(ERR[(r && r.error) || "chars"] || ERR.chars);
            load(api);
          },
        },
        t("Code eingeben", "Enter the code")
      ),
    );
    if (error) box.append(h("span", { class: "cp-err" }, error));
    // what goes where, said before anything goes (the network starts only with the first invite or code)
    if (!v.hosting.length && !v.joined.length)
      box.append(
        h(
          "span",
          { class: "sx-tip" },
          t(
            "So funktioniert es: Mit der ersten Einladung oder dem ersten Code geht dein Hub online. Er findet deine Freunde über öffentliche Nostr-Relays (sie sehen nur verschlüsselte Daten, keine Namen) und fragt STUN-Server (Google, Cloudflare) nach deiner öffentlichen Adresse. Das Spiel selbst läuft direkt von PC zu PC.",
            "How it works: with the first invite or code your hub goes online. It finds your friends over public Nostr relays (they see encrypted data only, no names) and asks STUN servers (Google, Cloudflare) for your public address. The game itself runs directly from PC to PC."
          )
        )
      );
    box.append(h("span", { class: "cp-state" }, v.relays ? t("Online-Dienst verbunden ({n})", "Online service connected ({n})", { n: v.relays }) : v.hosting.length || v.joined.length ? t("Verbinde mit dem Online-Dienst …", "Connecting to the online service …") : ""));
    el.append(box);
  }

  ui.addSideTab({
    id: TAB,
    order: 5,
    icon: "globe",
    title: L("Co-op", "Co-op"),
    subtitle: L("Deine Karriere mit Freunden spielen", "Play your career with friends"),
    visible: () => true,
    render: (el, api) => {
      draw(el, api);
      return () => {};
    },
  });

  ctx.on("changed", () => load());
  ctx.on("message", () => load());
};
