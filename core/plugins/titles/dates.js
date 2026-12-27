"use strict";

/**
 * Since when a Rocket League title exists (pure), for careers that begin in the past (RLCS History): in 2016 nobody
 * wears a title of 2026 (Will, issue 105). The catalog has no dates, but nearly every title says its year or season in
 * its id or its words. One that says nothing (community and event titles, most of them of the last years) counts as
 * one of today: better missing in 2018 than seen there before its time. Months are about right, not to the day.
 */

/** the first day of each season since the game is free (S1 = September 2020); later ones about every three months */
const FREE = ["2020-09-23", "2020-12-09", "2021-04-07", "2021-08-11", "2021-11-17", "2022-03-09", "2022-06-15", "2022-09-07", "2022-12-07", "2023-03-08", "2023-06-07", "2023-09-06", "2023-12-06", "2024-03-06", "2024-06-05", "2024-09-04", "2024-12-04", "2025-03-14", "2025-06-18", "2025-09-17"];
/** the competitive seasons before that, by their start; their titles came at the end, with the next season */
const OLD = ["2015-07-07", "2016-02-10", "2016-06-20", "2017-03-22", "2017-07-05", "2017-09-28", "2018-02-07", "2018-05-29", "2018-09-24", "2019-02-13", "2019-05-13", "2019-08-27", "2019-12-04", "2020-03-25", "2020-09-23"];
/** the finals of the RLCS seasons 1 to 9 */
const RLCS = ["2016-08-07", "2016-12-04", "2017-06-04", "2017-11-12", "2018-06-10", "2018-11-11", "2019-06-23", "2019-12-15", "2020-04-05"];
/** Rocket Pass 1 to 6; the seventh was the first of the free game */
const PASS = ["2018-09-05", "2018-12-10", "2019-04-10", "2019-08-28", "2019-12-04", "2020-03-25"];
const TODAY = "2025-10-01";

function free(n) {
  if (n < 1) return FREE[0];
  if (n <= FREE.length) return FREE[n - 1];
  const d = new Date(FREE[FREE.length - 1] + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 3 * (n - FREE.length));
  return d.toISOString().slice(0, 10);
}
const num = (m) => (m ? Number(m[1]) : null);

/** @param {string} id @param {string} text @returns {string} the first day it can be seen */
function since(id, text) {
  const words = String(text || "").replace(/[{}]/g, "");
  let n;
  // the levels of the first days, and the people who make the game
  if (/^XP_|^(Developer|Moderator)$/.test(id)) return OLD[0];
  // RLCS and Rival Series by season
  if ((n = num(/^RL[CR]S_0?(\d)_/.exec(id))) != null) return RLCS[n - 1] || TODAY;
  if (/^RLCS_X_/.test(id)) return "2021-06-20";
  if (/^RLCS_21_22_/.test(id)) return /World/.test(id) ? "2022-08-14" : "2021-12-12";
  if (/^RLCS_Winter/.test(id)) return "2022-03-27";
  if (/^RLCS_Spring/.test(id)) return "2022-07-03";
  if (/^RLCS_(World_Champion|Wildcard)_/.test(id)) return "2022-08-14";
  // a year in it
  const y = /(20[1-3]\d)/.exec(id) || /(20[1-3]\d)/.exec(words);
  if (y) {
    const all = id + " " + words;
    if (/Fall|Winter/i.test(all)) return y[1] + "-12-01";
    if (/Major_1|Spring|Regional|Contender|Challenger/i.test(all) && !/Major_2|World/i.test(all)) return y[1] + "-04-01";
    if (/World_?Champion|World Championship/i.test(all)) return y[1] + "-09-15";
    return y[1] + "-07-01";
  }
  // ranked and tournaments: "Season 5 ..." is the old count, "S5 ..." the one of the free game
  if ((n = num(/^Season (\d{1,2})\b/i.exec(words))) != null) return OLD[Math.min(n, OLD.length - 1)];
  if ((n = num(/^(?:AutoTour|Pentathlon)_(\d+)_/.exec(id))) != null) return free(n);
  if ((n = num(/^S(\d{1,2})\b/i.exec(words))) != null) return free(n + 1); // a reward at its end
  if ((n = num(/(?:^RP_S|_S|^Season)(\d{1,2})_/.exec(id))) != null) return free(n);
  if ((n = num(/^RP(\d{1,2})_/.exec(id))) != null) return n <= PASS.length ? PASS[n - 1] : free(n - PASS.length);
  if ((n = num(/^CRL_(?:Season_|0)(\d)_/.exec(id))) != null) return ["2018-04-01", "2019-04-01", "2020-04-01"][n - 1] || TODAY;
  if (/^(GrandSeries_09|RLOC_Season_9)/.test(id)) return "2020-04-01";
  return TODAY;
}

/** the catalog as it was on a day: { colors, titles, byId } @param {any} cat logic.indexCatalog @param {string} day */
function catalogOn(cat, day) {
  const titles = cat.titles.filter((x) => since(x[0], x[1]) <= day);
  return { colors: cat.colors, titles, byId: new Map(titles.map((x) => [x[0], x])) };
}

module.exports = { since, catalogOn, TODAY };
