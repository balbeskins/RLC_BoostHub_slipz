// @ts-check
"use strict";

/**
 * My Plugin: the screens (runs in the game window).
 *
 * Build pages from ctx.ui.kit, so they look like the rest of BoostHub, follow the performance mode and work with
 * a controller. Never use alert() / confirm(): use ctx.ui.kit.confirm, ctx.ui.choice or ctx.ui.toast.
 *
 * @param {import("../../types/boosthub").WindowContext} ctx
 */
module.exports = function activate(ctx) {
  const kit = ctx.ui.kit;
  /** both languages for every text: German with "ss", never the sharp s */
  const L = (/** @type {string} */ de, /** @type {string} */ en) => ({ de, en });
  /** what main.js gives with ctx.ui.snapshot */
  const data = () => /** @type {{ matches: number, last: string | null } | null} */ (ctx.snapshot());

  // A tab in an existing section ("career" comes from the built-in career menu). Ids start with your plugin id.
  ctx.ui.addTab({
    id: "my-plugin.main",
    section: "career",
    title: L("Mein Plugin", "My plugin"),
    order: 80,
    visible: () => !!data(),
    render(el) {
      const d = data();
      if (!d) {
        el.append(kit.empty({ icon: "info", title: L("Keine Karriere geladen", "No career loaded") }));
        return;
      }
      el.append(
        kit.card({
          title: L("Gespielte Matches", "Matches played"),
          icon: "trophy",
          body: kit.stats([
            { label: L("Matches", "Matches"), value: ctx.ui.number(d.matches), tone: "gold" },
            { label: L("Zuletzt", "Last"), value: d.last || "–" },
          ]),
          actions: [
            kit.button(L("Zurücksetzen", "Reset"), {
              key: "my-plugin/reset",
              onClick: async () => {
                const sure = await kit.confirm({
                  title: L("Zähler zurücksetzen?", "Reset the counter?"),
                  text: L("Die Zahl der Matches beginnt wieder bei 0.", "The match count starts at 0 again."),
                  yes: L("Zurücksetzen", "Reset"),
                  danger: true,
                });
                if (!sure) return;
                try {
                  await ctx.invoke("reset");
                  await ctx.game.refresh(); // a fresh snapshot, then the page draws again
                  ctx.ui.refresh();
                } catch (e) {
                  ctx.ui.toast(ctx.t(L("Geht gerade nicht: {msg}", "Not possible right now: {msg}"), { msg: /** @type {Error} */ (e).message }), "error");
                }
              },
            }),
          ],
        })
      );
    },
  });

  // Events pushed by main.js
  ctx.on("counted", (/** @type {{ matches: number }} */ e) => {
    ctx.ui.toast(ctx.t(L("Match gezählt: {n}", "Match counted: {n}"), { n: e.matches }));
  });
};
