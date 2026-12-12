// @ts-check
"use strict";

/**
 * My Plugin (game window): a section of its own in the top bar with two tabs,
 *   - "Overview": sub-tabs (pills) with ctx.ui.kit.views,
 *   - "Teams": a list with a detail page per team (ctx.ui.kit.subpages; ○ / Esc / B goes back),
 * plus a card on the career home. Only the public API (ctx.*) is used.
 *
 * @param {import("../../types/boosthub").WindowContext} ctx
 */
module.exports = function activate(ctx) {
  const kit = ctx.ui.kit;
  const SECTION = "my-plugin";
  const TAB_OVERVIEW = "my-plugin.overview";
  const TAB_TEAMS = "my-plugin.teams";

  // Texts used in several places: keys with the plugin id as prefix, both languages. One-off texts can be { de, en }.
  ctx.i18n.add({
    de: { "my-plugin.title": "Mein Plugin", "my-plugin.noCareer": "Lade eine Karriere, um mehr zu sehen." },
    en: { "my-plugin.title": "My plugin", "my-plugin.noCareer": "Load a career to see more." },
  });
  const L = (/** @type {string} */ de, /** @type {string} */ en) => ({ de, en });

  /** @typedef {{ id: number, name: string, watched: boolean }} Team */
  /** @typedef {{ matches: number, days: number, goal: number, teams: Team[] }} Data */
  /** what main.js gives with ctx.ui.snapshot (null outside a career) */
  const data = () => /** @type {Data | null} */ (ctx.snapshot());
  const inCareer = () => !!data();

  // ------------------------------------------------------------------ the section and its tabs

  ctx.ui.addSection({ id: SECTION, title: "my-plugin.title", icon: "star", order: 60, visible: inCareer });

  ctx.ui.addTab({
    id: TAB_OVERVIEW,
    section: SECTION,
    title: L("Übersicht", "Overview"),
    order: 1,
    visible: inCareer,
    // a core picture behind the title; your own: banner: ctx.asset("banner.jpg")
    banner: "stats",
    render(el) {
      const d = data();
      if (!d) {
        el.append(kit.empty({ icon: "info", text: "my-plugin.noCareer" }));
        return;
      }
      const views = kit.views(el, {
        id: TAB_OVERVIEW,
        views: [
          { id: "progress", title: L("Fortschritt", "Progress"), render: (body) => progressView(body, d) },
          { id: "watched", title: L("Beobachtet", "Watched"), badge: () => d.teams.filter((t) => t.watched).length, render: (body) => watchedView(body, d) },
        ],
      });
      // runs the open view's cleanup when the page is left or drawn again
      return views.dispose;
    },
  });

  /** @param {HTMLElement} body @param {Data} d */
  function progressView(body, d) {
    body.append(
      kit.stats([
        { label: L("Matches", "Matches"), value: ctx.ui.number(d.matches), tone: "gold" },
        { label: L("Tage", "Days"), value: ctx.ui.number(d.days) },
        { label: L("Ziel", "Goal"), value: ctx.ui.number(d.goal), sub: L("pro Karriere einstellbar", "set per career") },
      ]),
      kit.card({
        title: L("Auf dem Weg zum Ziel", "On the way to the goal"),
        body: [kit.progress(d.matches / Math.max(1, d.goal)), kit.title(L("Tipp", "Tip")), ctx.t(L("Das Ziel stellst du in den Einstellungen ein.", "Set the goal on the settings page."))],
      })
    );
  }

  /** @param {HTMLElement} body @param {Data} d */
  function watchedView(body, d) {
    const list = d.teams.filter((t) => t.watched);
    if (!list.length) {
      body.append(kit.empty({ size: "small", icon: "users", title: L("Noch niemand", "Nobody yet"), text: L("Beobachte ein Team im Tab Teams.", "Watch a team in the Teams tab.") }));
      return;
    }
    body.append(kit.list(list.map((t) => kit.row({ title: t.name, key: `my-plugin/w/${t.id}`, onClick: () => teams.open("team", { id: t.id }) }))));
  }

  // ------------------------------------------------------------------ Teams: a list and a page per team

  const teams = kit.subpages({
    tab: TAB_TEAMS,
    home(body) {
      const d = data();
      if (!d) return;
      if (!d.teams.length) {
        body.append(kit.empty({ icon: "users", text: L("Keine Teams gefunden.", "No teams found.") }));
        return;
      }
      body.append(
        kit.list(
          d.teams.map((t) =>
            kit.row({
              title: t.name,
              text: t.watched ? L("Beobachtet", "Watched") : null,
              right: t.watched ? kit.chip(L("Beobachtet", "Watched"), "gold") : null,
              key: `my-plugin/team/${t.id}`,
              onClick: () => teams.open("team", { id: t.id }),
            })
          )
        )
      );
    },
    pages: {
      team: {
        title: (/** @type {{ id: number }} */ p) => {
          const t = (data()?.teams || []).find((x) => x.id === p.id);
          return t ? t.name : L("Team", "Team");
        },
        render(body, /** @type {{ id: number }} */ p) {
          body.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }));
          let alive = true;
          ctx.invoke("team", { id: p.id }).then(
            (/** @type {any} */ team) => {
              if (!alive) return;
              body.textContent = "";
              if (!team) {
                body.append(kit.empty({ text: L("Dieses Team gibt es nicht mehr.", "This team no longer exists.") }));
                return;
              }
              body.append(
                kit.grid([
                  kit.card({
                    title: L("Kader", "Roster"),
                    icon: "users",
                    body: team.players.length
                      ? team.players.map((/** @type {any} */ x) => kit.row({ title: x.name, right: kit.chip(String(x.rating)) }))
                      : kit.empty({ size: "inline", text: L("Keine Spieler.", "No players.") }),
                  }),
                  kit.card({
                    title: L("Notizen", "Notes"),
                    icon: "news",
                    body: team.notes.length
                      ? kit.kv(team.notes.map((/** @type {any} */ n) => [n.date, n.text]))
                      : kit.empty({ size: "inline", text: L("Noch keine Notizen.", "No notes yet.") }),
                    actions: [
                      kit.toggle({
                        value: team.watched,
                        key: `my-plugin/watch/${team.id}`,
                        label: L("Beobachten", "Watch"),
                        onChange: (on) =>
                          ctx
                            .invoke("watch", { id: team.id, on })
                            .then(() => ctx.game.refresh())
                            .catch((e) => ctx.ui.toast(String(e && e.message), "error")),
                      }),
                      ctx.dom.h("span", { class: "meta" }, ctx.t(L("Dieses Team beobachten", "Watch this team"))),
                    ],
                  }),
                ])
              );
            },
            (e) => {
              if (alive) body.append(kit.empty({ size: "small", text: String(e && e.message) }));
            }
          );
          return () => {
            alive = false;
          };
        },
      },
    },
  });

  ctx.ui.addTab({ id: TAB_TEAMS, section: SECTION, title: L("Teams", "Teams"), order: 2, visible: inCareer, banner: "team", render: teams.render });

  // ------------------------------------------------------------------ a card on the career home

  ctx.ui.addHomeCard({
    id: "my-plugin.card",
    title: "my-plugin.title",
    icon: "star",
    order: 60,
    visible: () => inCareer() && ctx.settings.get("homeCard") !== false,
    hint: () => {
      const d = data();
      return d ? ctx.t(L("{n} von {goal} Matches", "{n} of {goal} matches"), { n: d.matches, goal: d.goal }) : null;
    },
    render(el) {
      const d = data();
      if (!d) return;
      el.append(
        kit.progress(d.matches / Math.max(1, d.goal)),
        kit.button(L("Öffnen", "Open"), { kind: "gold", small: true, key: "home/my-plugin", onClick: () => ctx.ui.select(TAB_OVERVIEW) })
      );
    },
  });
};
