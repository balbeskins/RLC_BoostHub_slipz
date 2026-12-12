// @ts-check
// Screens of the example plugin (runs in the game window).
"use strict";

/** @param {import("../../types/boosthub").WindowContext} ctx */
module.exports = function activate(ctx) {
  const kit = ctx.ui.kit;
  const L = (/** @type {string} */ de, /** @type {string} */ en) => ({ de, en });

  ctx.ui.addTab({
    id: "hello-world.page",
    section: "career",
    title: L("Hallo Welt", "Hello world"),
    order: 90,
    // only with a career loaded (the main part sends data then)
    visible: () => !!ctx.snapshot(),
    render(el) {
      const data = /** @type {{ days: number, matches: number, greeting: string } | null} */ (ctx.snapshot());
      if (!data) {
        el.append(kit.empty({ icon: "info", title: L("Keine Karriere", "No career"), text: L("Lade eine Karriere, um Daten zu sehen.", "Load a career to see data.") }));
        return;
      }
      el.append(
        kit.card({
          title: `${data.greeting}!`,
          icon: "star",
          body: kit.stats([
            { label: L("Tage", "Days"), value: ctx.ui.number(data.days), sub: L("seit das Plugin läuft", "since the plugin runs") },
            { label: L("Matches", "Matches"), value: ctx.ui.number(data.matches), tone: "gold" },
          ]),
        })
      );
    },
  });
};
