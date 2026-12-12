"use strict";

/**
 * The RLCS 1v1 and 2v2 of a manager career: what the game leaves out.
 *
 *   - entries: a club that picked nobody is not in its region's Open at all. If the manager made no choice
 *     (and did not say "sit out"), the staff enter the best player (1v1) or the best two (2v2) at the draw;
 *   - the board: an Open in the club's region is judged like the 3v3 Opens (top N by the board's domestic level,
 *     a little more or less pressure), a 1v1/2v2 world title is a bonus.
 *
 * Pure logic; the game's functions come in through `g`.
 */

/** Opens: places the board wants, by its domestic level (same scale as the game's 3v3 Opens, 16 sides) */
const OPEN_TARGET = { 1: 12, 2: 12, 3: 8, 4: 4, 5: 2 };
const PRESSURE = { met: -0.5, missed: 0.5, worlds: -1 };

const L = (de, en) => ({ de, en });
const TEXT = {
  enteredTitle: L("{event}: der Staff hat gemeldet", "{event}: the staff entered"),
  enteredBody: L(
    "Für das {event} hast du niemanden gemeldet. Damit der Club dabei ist, hat der Staff {names} gemeldet. Willst du das nicht, melde den Club im 1v1/2v2-Fenster vor der Auslosung ab.",
    "You entered nobody for the {event}. So the club takes part, the staff entered {names}. If you do not want that, withdraw the club in the 1v1/2v2 window before the draw."
  ),
  metTitle: L("Board: Ziel im {event} erreicht", "Board: target met at the {event}"),
  metBody: L("Gewünscht war mindestens Rang {target}, es wurde Rang {place}. Das Board ist zufrieden.", "The board wanted a top {target} finish and got {place}. It is pleased."),
  missedTitle: L("Board: Ziel im {event} verpasst", "Board: target missed at the {event}"),
  missedBody: L("Gewünscht war mindestens Rang {target}, es wurde nur Rang {place}. Der Druck steigt etwas.", "The board wanted a top {target} finish, it was only {place}. The pressure rises a little."),
  worldsTitle: L("Board: Weltmeister im {event}", "Board: world champions at the {event}"),
  worldsBody: L("Ein Weltmeistertitel für den Club: das Bonusziel ist erreicht, der Druck sinkt.", "A world title for the club: the bonus target is met and the pressure eases."),
};

function newData() {
  return { season: null, auto: {}, judged: {} };
}

function fresh(state, data) {
  if (data.season !== state.season) {
    data.season = state.season;
    data.auto = {};
    data.judged = {};
  }
  return data;
}

const playerOf = (state, id) => (state.players || []).find((p) => p && p.id === id) || null;
const teamOf = (state, id) => (state.teams || []).find((t) => t && t.id === id) || null;

/** players of the user's club who can play, best first */
function squad(state, g) {
  const club = teamOf(state, state.userTeamId);
  if (!club) return [];
  const rate = g && g.effRating ? (p) => g.effRating(p) : (p) => (Number(p.rating) || 0) + (Number(p.form) || 0);
  return (club.playerIds || [])
    .map((id) => playerOf(state, id))
    .filter((p) => p && !p.retired && p.teamId === club.id && !p.injured)
    .sort((a, b) => rate(b) - rate(a) || a.id - b.id);
}

/** a pick the game accepts: the right size, every player in the club */
function validPick(state, ids, mode) {
  const club = teamOf(state, state.userTeamId);
  return (
    Array.isArray(ids) &&
    ids.length === mode &&
    new Set(ids).size === mode &&
    !!club &&
    ids.every((id) => {
      const p = playerOf(state, id);
      return p && !p.retired && p.teamId === club.id;
    })
  );
}

/**
 * Before the game draws an Open: enter the best player(s) if the manager left it open.
 * @returns {number[]|null} the ids entered by the staff (null: nothing done)
 */
function autoEnter(state, data, event, g) {
  if (!event || event.kind !== "open" || event.stage !== "pending") return null;
  const club = teamOf(state, state.userTeamId);
  if (!club || event.regionId !== club.region) return null;
  if (!state.duels || typeof state.duels !== "object") return null;
  const entries = state.duels.entries || (state.duels.entries = {});
  const cur = entries[event.mode];
  if (cur === null) return null; // the manager said "sit out"
  if (validPick(state, cur, event.mode)) return null; // the manager's own pick
  const best = squad(state, g).slice(0, event.mode).map((p) => p.id);
  if (best.length < event.mode) return null;
  entries[event.mode] = best;
  fresh(state, data).auto[event.id] = best;
  return best;
}

/** the user's club's place in a finished 1v1/2v2 event, or null */
function myPlace(state, event) {
  const p = (event.placings || []).find((x) => x && x.teamId != null && (teamOf(state, x.teamId) || {}).entry);
  return p ? p.place : null;
}

/**
 * After the game's 1v1/2v2 pass: judge finished events once.
 * @returns {{ event: any, kind: "met"|"missed"|"worlds", place: number, target: number|null }[]}
 */
function judge(state, data, g) {
  const out = [];
  const d = state.duels;
  if (!d || !Array.isArray(d.events) || d.season !== state.season) return out;
  fresh(state, data);
  const club = teamOf(state, state.userTeamId);
  if (!club) return out;
  const level = (g && g.boardExpect ? g.boardExpect(state) : state.boardExpect || {}).domestic;
  const targets = (g && g.OPEN_TARGET) || OPEN_TARGET;
  for (const ev of d.events) {
    if (!ev || ev.stage !== "done" || ev.skipped || data.judged[ev.id]) continue;
    if (ev.kind === "open" && ev.regionId !== club.region) continue;
    const place = myPlace(state, ev);
    data.judged[ev.id] = place == null ? "none" : "seen";
    if (place == null) continue;
    if (ev.kind === "finals") {
      if (place === 1) {
        data.judged[ev.id] = "worlds";
        out.push({ event: ev, kind: "worlds", place, target: 1 });
      }
      continue;
    }
    const target = targets[level] || null;
    if (!target) continue;
    const kind = place <= target ? "met" : "missed";
    data.judged[ev.id] = kind;
    out.push({ event: ev, kind, place, target });
  }
  return out;
}

/** rows for the board's list (the game shows "{event}: top {n}" and a status) */
function boardRows(state, data, g) {
  const d = state.duels;
  const club = teamOf(state, state.userTeamId);
  if (!d || !Array.isArray(d.events) || d.season !== state.season || !club) return [];
  const level = (g && g.boardExpect ? g.boardExpect(state) : state.boardExpect || {}).domestic;
  const target = ((g && g.OPEN_TARGET) || OPEN_TARGET)[level] || null;
  if (!target) return [];
  const rows = [];
  for (const ev of d.events) {
    if (!ev || ev.kind !== "open" || ev.regionId !== club.region || ev.skipped) continue;
    const entry = d.entries ? d.entries[ev.mode] : undefined;
    const place = ev.stage === "done" ? myPlace(state, ev) : null;
    const inField = ev.stage !== "pending" && (ev.field || []).some((id) => (teamOf(state, id) || {}).entry);
    let status = "later";
    if (ev.stage === "done") status = place == null ? "none" : place <= target ? "met" : "missed";
    else if (inField) status = "on";
    else if (entry === null) status = "none";
    rows.push({
      name: ev.name,
      kind: "duel",
      done: ev.stage === "done",
      place,
      qualified: ev.stage === "done" || inField ? place != null || inField : entry === null ? false : null,
      target,
      status,
    });
  }
  return rows;
}

module.exports = { OPEN_TARGET, PRESSURE, TEXT, newData, squad, validPick, autoEnter, judge, boardRows, myPlace };
