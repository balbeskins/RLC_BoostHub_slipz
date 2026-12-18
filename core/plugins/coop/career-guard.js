// @ts-check
"use strict";

/**
 * A co-op friend's player belongs to a real person: the game's AI must not sell them, let them go, retire them or
 * make them want out. The game guards its own user's player in exactly those places with `isUser`, and each of those
 * checks in the functions below only protects (skip the player, or "renewed for one season"):
 *
 *   startNextSeason          retirement, the end of a contract (renewed for a season instead of a free transfer),
 *                            the cut of a squad that is too big
 *   maybeAiTransfer          an AI club buying them from an AI-managed club (the host's club in a player career)
 *   resolveTransferRequests  a move after a transfer request
 *   processMoraleEscalation  AI morale drama (asking, wanting out, refusing to play) for a player a person plays
 *
 * So while one of these runs, every co-op player (rlcCoop: a friend paired with this career) counts as a user, but
 * only in that function's own code: every function it calls that looks at `isUser` too (ageing, potential, the
 * rating's ceiling, wages, the squad, residency, followers, ...; UNMARKED, found by following the game's calls) runs
 * with the marks taken off, so the friend's player ages, develops, is paid and picked exactly as before. The marks are
 * put back in a finally, also when the game's function throws, and never left behind.
 */

const GUARDED = ["startNextSeason", "maybeAiTransfer", "resolveTransferRequests", "processMoraleEscalation"];
/** every function the guarded ones reach (directly or deeper) that reads isUser (the game's league.js, beta.61) */
const UNMARKED = [
  "agePlayer",
  "movePotentials",
  "settleCeiling",
  "reachableCeiling",
  "seasonShowing",
  "playedEnough",
  "autoSquad",
  "teamWages",
  "clubWageFloor",
  "softTargetStatus",
  "bumpFollowers",
  "makePlayer",
  "isImportFor",
  "residencyBlock",
  "completeTransfer",
  "newsTransfer",
];

function makeGuard() {
  /** the players marked now (by the outermost guarded call), or null */
  let marked = null;
  /** marks are on (false inside an unmarked call) */
  let on = false;

  function mark(list) {
    for (const p of list) p.isUser = true;
    on = true;
  }
  function unmark(list) {
    for (const p of list) delete p.isUser;
    on = false;
  }

  /** run fn with the co-op players marked as users (a guarded call inside another one runs as it is) */
  function asUsers(state, fn) {
    if (marked) return fn();
    const players = state && Array.isArray(state.players) ? state.players : [];
    const list = players.filter((p) => p && p.rlcCoop && !p.retired && p.isUser !== true);
    if (!list.length) return fn();
    marked = list;
    mark(list);
    try {
      return fn();
    } finally {
      if (on) unmark(list);
      marked = null;
    }
  }

  /** run fn with the marks off (a function that would treat them as the user), then on again */
  function plain(fn) {
    if (!marked || !on) return fn();
    const list = marked;
    unmark(list);
    try {
      return fn();
    } finally {
      if (marked === list) mark(list);
    }
  }

  return { asUsers, plain, get marked() { return marked; } };
}

/** the hooks (main.js calls it once) @param {{ ctx: any, log: any }} api */
function guard(api) {
  const { ctx, log } = api;
  const g = makeGuard();
  const guarded = [];
  for (const name of GUARDED) {
    const id = `league:${name}`;
    if (!ctx.hooks.has(id)) {
      log.warn(`co-op: ${id} not found: a friend's player is not guarded there`);
      continue;
    }
    // the state is the game's function's first argument (every one of them takes it first)
    ctx.hooks.around(id, (next, state, ...rest) => g.asUsers(state, () => next(state, ...rest)));
    guarded.push(name);
  }
  // only when something is guarded: the plain calls inside
  if (guarded.length) {
    for (const name of UNMARKED) {
      const id = `league:${name}`;
      if (!ctx.hooks.has(id)) continue;
      ctx.hooks.around(id, (next, ...args) => g.plain(() => next(...args)));
    }
  }
  log.info(`co-op: friends' players guarded from the AI in ${guarded.join(", ") || "nothing"}`);
  return { guarded, g };
}

module.exports = { makeGuard, guard, GUARDED, UNMARKED };
