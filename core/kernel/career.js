"use strict";
/**
 * The career as one system: the building blocks every feature shares.
 *
 * - writing into the career the game's own way: mail, news, posts, money, morale
 * - modifiers: many plugins change the same thing (a player's match rating, a morale change,
 *   a training gain) and the core adds their parts up in one place, so effects stack the same
 *   way everywhere and a plugin that is switched off simply stops counting
 * - player condition: one shared record per player (fitness, mind, ...) that any plugin can read and nudge
 *
 * Plugins get it as `ctx.career`. Engine functions come from the game's league scope.
 */

/** @typedef {(player: any, state: any) => number | void} RatingMod  delta in rating points */
/** @typedef {(player: any, delta: number, state: any) => number | void} MoraleMod  the changed delta */
/** @typedef {(player: any, gain: number, state: any) => number | void} TrainingMod  the changed gain */

const { coreBox } = require("./storage");
const { Roster, loadRoster } = require("./creators");

const TIMELINE_MAX = 600;
/** entries kept in the player's wallet book */
const WALLET_MAX = 200;

const KINDS = {
  rating: "league:matchRating",
  morale: "league:adjustMorale",
  // training has no single gain function in the game: see installTraining
  training: "league:nudgeRating",
};

/** keys of the shared player condition and where they start */
const CONDITION = { fitness: 100, mind: 70, fatigue: 0 };

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const num = (/** @type {any} */ v) => typeof v === "number" && isFinite(v);

class Career {
  /** @param {any} kernel */
  constructor(kernel) {
    this.kernel = kernel;
    /** @type {Map<string, { owner: string, fn: Function, label?: string }[]>} */
    this.mods = new Map();
    /** @type {Map<string, () => void>} hook removers per modifier kind */
    this.installed = new Map();
    /** @type {Roster|null} the creators of the scene (core/data/creators.json), read on first use */
    this.roster = null;
    /** > 0 while a training runs: the game's own (runTraining, a drill) or one through train() */
    this.trainDepth = 0;
  }

  /** the creators of the scene: one roster for every feature (see creators.js) */
  get creators() {
    if (!this.roster) {
      const r = loadRoster();
      this.roster = new Roster(r.list, r.warnings);
      const log = this.kernel && this.kernel.log;
      for (const w of r.warnings) if (log && typeof log.warn === "function") log.warn(`creators: ${w}`);
    }
    return this.roster;
  }

  /** a league engine function, or null */
  fn(/** @type {string} */ name) {
    const g = this.kernel.game;
    if (!g) return null;
    const f = g.scopeGet("league", name);
    return typeof f === "function" ? f : null;
  }

  state(/** @type {any} */ s) {
    return s || this.kernel.currentState();
  }

  isPlayer(/** @type {any} */ s) {
    const state = this.state(s);
    if (!state) return false;
    const f = this.fn("isPlayerCareer");
    return f ? !!f(state) : state.mode === "player";
  }

  team(/** @type {any} */ s, /** @type {any} */ id) {
    const state = this.state(s);
    if (!state) return null;
    const want = id == null ? state.userTeamId : id;
    return (state.teams || []).find((/** @type {any} */ t) => t.id === want) || null;
  }

  player(/** @type {any} */ s, /** @type {any} */ id) {
    const state = this.state(s);
    if (!state) return null;
    const want = id == null ? state.userPlayerId : id;
    return want == null ? null : (state.players || []).find((/** @type {any} */ p) => p.id === want) || null;
  }

  /** the user's own players (in a player career: the club's roster, the user included) */
  squad(/** @type {any} */ s) {
    const state = this.state(s);
    if (!state) return [];
    return (state.players || []).filter((/** @type {any} */ p) => p.teamId === state.userTeamId && !p.retired);
  }

  // ------------------------------------------------------------------ writing into the career

  /** a mail in the game's inbox; player careers hide manager mail types, so the type follows the career */
  mail(/** @type {{ title: string, body?: string, type?: string, link?: string }} */ msg, /** @type {any} */ s) {
    const state = this.state(s);
    const push = this.fn("pushInbox");
    if (!state || !msg || !msg.title) return false;
    const type = msg.type || (this.isPlayer(state) ? "news" : "board");
    const item = { ...msg, type };
    if (push) push(state, item);
    else (state.inbox = state.inbox || []).push({ id: state.nextId++, date: state.currentDate, unread: true, resolved: false, ...item });
    return true;
  }

  /** a news article (headline, body, category, teamId, playerId ...) */
  news(/** @type {any} */ item, /** @type {any} */ s) {
    const state = this.state(s);
    const push = this.fn("pushNews");
    if (!state || !item || !item.headline) return false;
    const rand = this.rand(`news:${state.currentDate}:${item.headline}`);
    if (push) push(state, rand, { category: "club", ...item });
    else (state.news = state.news || []).unshift({ id: state.nextId++, date: state.currentDate, ...item });
    return true;
  }

  /** a post on the game's social feed (name, handle, text, kind, authorId ...) */
  post(/** @type {any} */ item, /** @type {any} */ s) {
    const state = this.state(s);
    if (!state || !item || !item.text) return false;
    const push = this.fn("pushPost");
    if (push) push(state, this.rand(`post:${state.currentDate}:${item.text}`), item);
    else {
      state.social = state.social || { posts: [], prompt: null };
      state.social.posts.unshift({ id: state.nextId++, date: state.currentDate, likes: 0, reposts: 0, replies: 0, views: 0, ...item });
    }
    return true;
  }

  /**
   * Money for the user: the wallet in a player career, the club budget (and its ledger) as manager.
   * @param {number} amount positive earns, negative pays
   * @param {string} note shown in the ledger
   * @param {any} [s]
   * @param {string} [owner] the plugin that moved it (the wallet book keeps it)
   * @returns {boolean} false when the user cannot pay it
   */
  money(amount, note, s, owner) {
    const state = this.state(s);
    const n = Math.round(Number(amount) || 0);
    if (!state || !n) return false;
    if (this.isPlayer(state)) {
      state.wallet = state.wallet || { balance: 0 };
      const now = Number(state.wallet.balance) || 0;
      if (n < 0 && now + n < 0) return false;
      state.wallet.balance = now + n;
      // the game keeps no history of the wallet: one book for every plugin's money (Wealth → Overview shows it)
      const w = this.world(state);
      if (w) {
        if (!Array.isArray(w.wallet)) w.wallet = [];
        w.wallet.unshift({ d: state.currentDate || null, a: n, note: String(note || ""), by: owner || "" });
        if (w.wallet.length > WALLET_MAX) w.wallet.length = WALLET_MAX;
      }
      return true;
    }
    const team = this.team(state);
    if (!team) return false;
    team.budget = (Number(team.budget) || 0) + n;
    const ledger = this.fn("pushLedger");
    if (ledger) ledger(state, n > 0 ? "income" : "expense", n, note || "");
    return true;
  }

  /** change a player's morale the game's way (the game applies ego, and every morale modifier counts) */
  morale(/** @type {any} */ player, /** @type {number} */ delta) {
    if (!player || !num(delta) || !delta) return;
    const f = this.fn("adjustMorale");
    if (f) f(player, delta);
    else player.morale = clamp((num(player.morale) ? player.morale : 72) + delta, 0, 100);
  }

  /** a repeatable random source for a text key (the game's own when it has one) */
  rand(/** @type {string} */ key) {
    const seed = this.fn("nameSeed");
    const make = this.fn("makeRand");
    if (seed && make) return make(seed(key));
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      return (h % 100000) / 100000;
    };
  }

  // ------------------------------------------------------------------ the shared world (in the save)

  /** the core's shared part of a career save: condition, relations, timeline */
  world(/** @type {any} */ s) {
    const box = coreBox(this.state(s));
    if (!box) return null;
    const w = (box.world = box.world && typeof box.world === "object" ? box.world : {});
    if (!w.condition || typeof w.condition !== "object") w.condition = {};
    if (!w.relations || typeof w.relations !== "object") w.relations = {};
    if (!Array.isArray(w.timeline)) w.timeline = [];
    return w;
  }

  /**
   * A player's condition. Any plugin may read it; it changes through `nudge` so every change is clamped
   * the same way and announced as "career:condition".
   * fitness 0..100 (body), mind 0..100 (mental health), fatigue 0..100 (load of the last weeks).
   */
  condition(/** @type {any} */ player, /** @type {any} */ s) {
    const w = player ? this.world(s) : null;
    if (!w) return { ...CONDITION };
    const c = (w.condition[player.id] = w.condition[player.id] || {});
    for (const [k, v] of Object.entries(CONDITION)) if (!num(c[k])) c[k] = v;
    return c;
  }

  /**
   * What one person thinks of another: -100 (enemy) .. 100 (close friend), plus the last reasons.
   * Directed: relation(a, b) is a's view of b. Ids are player ids, or "coach:<teamId>", "club:<teamId>".
   */
  relation(/** @type {any} */ from, /** @type {any} */ to, /** @type {any} */ s) {
    const w = this.world(s);
    if (!w) return { score: 0, why: [] };
    const key = `${from}>${to}`;
    const r = (w.relations[key] = w.relations[key] || { score: 0, why: [] });
    if (!num(r.score)) r.score = 0;
    if (!Array.isArray(r.why)) r.why = [];
    return r;
  }

  /** what `from` thinks of `to`, read only (0 when nothing is known; creates nothing) */
  score(/** @type {any} */ from, /** @type {any} */ to, /** @type {any} */ s) {
    const box = coreBox(this.state(s), false);
    const r = box && box.world && box.world.relations ? box.world.relations[`${from}>${to}`] : null;
    return r && num(r.score) ? r.score : 0;
  }

  /** change what `from` thinks of `to`; small steps add up, one bad day does not end a friendship */
  relate(/** @type {any} */ from, /** @type {any} */ to, /** @type {number} */ delta, /** @type {string} */ why, /** @type {string} */ owner) {
    const state = this.state();
    if (!state || from == null || to == null || !num(delta) || !delta) return null;
    const r = this.relation(from, to, state);
    const before = r.score;
    r.score = clamp(Math.round((r.score + delta) * 10) / 10, -100, 100);
    if (why) {
      r.why.unshift({ date: state.currentDate, d: delta, why });
      r.why.length = Math.min(r.why.length, 8);
    }
    this.kernel.events.emit("career:relation", { from, to, before, after: r.score, why: why || "", by: owner || "" });
    return r;
  }

  /** everyone with an opinion of `to` (or everyone `from` has one of), strongest first */
  relations(/** @type {{ from?: any, to?: any }} */ q = {}, /** @type {any} */ s) {
    const w = this.world(s);
    if (!w) return [];
    const out = [];
    for (const [key, r] of Object.entries(w.relations)) {
      const [from, to] = key.split(">");
      if (q.from != null && String(q.from) !== from) continue;
      if (q.to != null && String(q.to) !== to) continue;
      out.push({ from, to, score: r.score, why: r.why });
    }
    return out.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  }

  /**
   * The career's memory: what happened, written by every feature in one list (newest first), so a later
   * story, a reply on Y or a rival can refer to it. entry: { type, text, players?: id[], teams?: id[], data? }
   */
  remember(/** @type {any} */ entry, /** @type {string} */ owner) {
    const state = this.state();
    const w = this.world(state);
    if (!w || !entry || !entry.type) return null;
    const item = { date: state.currentDate, by: owner || "", ...entry };
    w.timeline.unshift(item);
    if (w.timeline.length > TIMELINE_MAX) w.timeline.length = TIMELINE_MAX;
    this.kernel.events.emit("career:remember", item);
    return item;
  }

  /**
   * The player's wallet book (newest first): every payment a plugin made through money() in a player career,
   * { d: date, a: amount, note, by: plugin }. walletBook({ by, not, since, limit }).
   */
  walletBook(/** @type {{ by?: string, not?: string, since?: string, limit?: number }} */ q = {}, /** @type {any} */ s) {
    const box = coreBox(this.state(s), false);
    const list = box && box.world && Array.isArray(box.world.wallet) ? box.world.wallet : [];
    const out = [];
    for (const e of list) {
      if (q.by != null && e.by !== q.by) continue;
      if (q.not != null && e.by === q.not) continue;
      if (q.since && String(e.d) < q.since) break;
      out.push({ ...e });
      if (q.limit && out.length >= q.limit) break;
    }
    return out;
  }

  /** look back: memory({ type, player, team, since, limit }) */
  memory(/** @type {{ type?: string|string[], player?: any, team?: any, since?: string, limit?: number }} */ q = {}, /** @type {any} */ s) {
    const w = this.world(s);
    if (!w) return [];
    const types = q.type == null ? null : new Set([].concat(/** @type {any} */ (q.type)));
    const out = [];
    for (const e of w.timeline) {
      if (types && !types.has(e.type)) continue;
      if (q.player != null && !(e.players || []).includes(q.player)) continue;
      if (q.team != null && !(e.teams || []).includes(q.team)) continue;
      if (q.since && String(e.date) < q.since) break;
      out.push(e);
      if (q.limit && out.length >= q.limit) break;
    }
    return out;
  }

  /** change a player's condition: nudge(player, { mind: -5, fatigue: +10 }, "why") */
  nudge(/** @type {any} */ player, /** @type {Record<string, number>} */ change, /** @type {string} */ why, /** @type {string} */ owner) {
    if (!player || !change) return null;
    const c = this.condition(player);
    if (!this.world()) return null;
    const before = { ...c };
    for (const [k, d] of Object.entries(change)) if (num(d) && k in CONDITION) c[k] = clamp(Math.round((c[k] + d) * 10) / 10, 0, 100);
    this.kernel.events.emit("career:condition", { playerId: player.id, before, after: { ...c }, why: why || "", by: owner || "" });
    return c;
  }

  // ------------------------------------------------------------------ modifiers

  /**
   * Add a modifier. kind "rating": fn(player, state) returns rating points to add to the match rating.
   * kind "morale": fn(player, delta, state) returns the changed delta. kind "training": fn(player, gain, state)
   * returns the changed gain. Returns a remover; the core also removes it when the plugin stops.
   * @param {string} owner @param {"rating"|"morale"|"training"} kind @param {Function} fn @param {string} [label]
   */
  modify(owner, kind, fn, label) {
    if (!(kind in KINDS)) throw new Error(`unknown modifier "${kind}" (${Object.keys(KINDS).join(", ")})`);
    if (typeof fn !== "function") throw new TypeError("modifier must be a function");
    const list = this.mods.get(kind) || [];
    const entry = { owner, fn, label };
    list.push(entry);
    this.mods.set(kind, list);
    this.install(kind);
    return () => this.drop(kind, (e) => e === entry);
  }

  /** what changes one player's match rating right now: [{ owner, label, delta }] */
  explainRating(/** @type {any} */ player, /** @type {any} */ s) {
    const state = this.state(s);
    const out = [];
    for (const e of this.mods.get("rating") || []) {
      const d = this.safe(e, () => e.fn(player, state));
      if (num(d) && d) out.push({ owner: e.owner, label: e.label || e.owner, delta: Math.round(d * 10) / 10 });
    }
    return out;
  }

  removeOwner(/** @type {string} */ owner) {
    for (const kind of [...this.mods.keys()]) this.drop(kind, (e) => e.owner === owner);
  }

  drop(/** @type {string} */ kind, /** @type {(e: any) => boolean} */ match) {
    const list = (this.mods.get(kind) || []).filter((e) => !match(e));
    this.mods.set(kind, list);
    if (!list.length && this.installed.has(kind)) {
      /** @type {() => void} */ (this.installed.get(kind))();
      this.installed.delete(kind);
    }
  }

  safe(/** @type {any} */ e, /** @type {() => any} */ run) {
    try {
      return run();
    } catch (err) {
      this.kernel.rootLog.child(e.owner).error(`modifier ${e.label || ""} failed:`, err);
      return undefined;
    }
  }

  install(/** @type {string} */ kind) {
    if (this.installed.has(kind)) return;
    if (kind === "training") return this.installTraining();
    const hookId = KINDS[/** @type {keyof typeof KINDS} */ (kind)];
    if (!this.kernel.ensureHook(hookId)) {
      this.kernel.log.warn(`modifier "${kind}": the game has no ${hookId}`);
      return;
    }
    const self = this;
    const list = () => this.mods.get(kind) || [];
    let remove;
    if (kind === "rating") {
      remove = this.kernel.hooks.after(hookId, "core", (/** @type {any} */ rating, /** @type {any[]} */ args) => {
        if (!num(rating) || !list().length) return undefined;
        const state = self.state();
        let add = 0;
        for (const e of list()) {
          const d = self.safe(e, () => e.fn(args[0], state));
          if (num(d)) add += d;
        }
        return add ? clamp(Math.round(rating + add), 40, 99) : undefined;
      });
    } else if (kind === "morale") {
      remove = this.kernel.hooks.around(hookId, "core", function (/** @type {any} */ next, /** @type {any} */ player, /** @type {any} */ delta, /** @type {any[]} */ ...rest) {
        let d = delta;
        if (num(d) && d) {
          const state = self.state();
          for (const e of list()) {
            const r = self.safe(e, () => e.fn(player, d, state));
            if (num(r)) d = r;
          }
        }
        // @ts-ignore
        return next.call(this, player, d, ...rest);
      });
    }
    this.installed.set(kind, remove);
  }

  /**
   * Training gains. The game grows ratings in two places:
   *   manager: runTraining → nudgeRating(player, delta) for every player in a training slot
   *   player:  a drill (applyDrillSession, simulateDrill) → grantXp(state, xp) for the user
   * While one of those runs, the positive gain goes through every training modifier: fn(player, gain, state).
   * nudgeRating and grantXp outside training (other rewards) stay untouched.
   */
  installTraining() {
    const k = this.kernel;
    const self = this;
    const list = () => this.mods.get("training") || [];
    const scale = (/** @type {any} */ player, /** @type {number} */ gain, /** @type {any} */ state) => {
      let v = gain;
      for (const e of list()) {
        const r = self.safe(e, () => e.fn(player, v, state));
        if (num(r)) v = Math.max(0, r);
      }
      return v;
    };
    const removers = [];
    const ctxHook = (/** @type {string} */ id) => {
      if (!k.ensureHook(id)) return;
      removers.push(
        k.hooks.around(k.canonicalHook(id), "core", function (/** @type {any} */ next, /** @type {any[]} */ ...args) {
          self.trainDepth++;
          try {
            // @ts-ignore
            return next.apply(this, args);
          } finally {
            self.trainDepth--;
          }
        })
      );
    };
    for (const id of ["league:runTraining", "league:applyDrillSession", "league:simulateDrill"]) ctxHook(id);
    if (k.ensureHook("league:nudgeRating")) {
      removers.push(
        k.hooks.around("league:nudgeRating", "core", function (/** @type {any} */ next, /** @type {any} */ player, /** @type {any} */ delta, /** @type {any[]} */ ...rest) {
          // @ts-ignore
          if (!self.trainDepth || !num(delta) || delta <= 0 || !list().length) return next.call(this, player, delta, ...rest);
          // @ts-ignore
          return next.call(this, player, scale(player, delta, self.state()), ...rest);
        })
      );
    }
    if (k.ensureHook("league:grantXp")) {
      removers.push(
        k.hooks.around("league:grantXp", "core", function (/** @type {any} */ next, /** @type {any} */ state, /** @type {any} */ xp, /** @type {any[]} */ ...rest) {
          // @ts-ignore
          if (!self.trainDepth || !num(xp) || xp <= 0 || !list().length) return next.call(this, state, xp, ...rest);
          // @ts-ignore
          return next.call(this, state, scale(self.player(state), xp, state), ...rest);
        })
      );
    }
    if (!removers.length) {
      k.log.warn('modifier "training": the game has none of runTraining/nudgeRating/grantXp');
      return;
    }
    this.installed.set("training", () => removers.forEach((r) => r()));
  }

  /**
   * Training XP from a feature of its own (freeplay, a BoostHub drill): the user's rating progress through the
   * game's grantXp, through every training modifier (coach, condition, burnout, ...), the same way as the game's
   * own drills. Player careers only; returns the XP that arrived (after the modifiers).
   */
  train(/** @type {any} */ xp, /** @type {string} */ why, /** @type {string} */ owner, /** @type {any} */ s) {
    const state = this.state(s);
    if (!state || !this.isPlayer(state) || !num(xp) || xp <= 0) return 0;
    const grant = this.fn("grantXp");
    if (typeof grant !== "function") {
      this.kernel.log.warn("train: the game has no grantXp");
      return 0;
    }
    // the modifiers here, then the game's grantXp outside a training depth, so nothing scales twice
    const user = this.player(state);
    let got = xp;
    for (const e of this.mods.get("training") || []) {
      const r = this.safe(e, () => e.fn(user, got, state));
      if (num(r)) got = Math.max(0, r);
    }
    if (got > 0) grant(state, got);
    this.kernel.log.debug(`train: ${xp} XP for ${why || "training"} (${owner || "core"}): ${Math.round(got)} after the modifiers`);
    return got;
  }

  /** a player's condition, read only (the start values when nothing is stored; creates nothing) */
  peekCondition(/** @type {any} */ player, /** @type {any} */ s) {
    const box = player ? coreBox(this.state(s), false) : null;
    const c = box && box.world && box.world.condition ? box.world.condition[player.id] : null;
    const out = { ...CONDITION };
    if (c) for (const k of Object.keys(CONDITION)) if (num(c[k])) out[/** @type {keyof typeof CONDITION} */ (k)] = c[k];
    return out;
  }

  /** the part of the API a plugin gets; career-gated so a manager plugin never changes a player career */
  forPlugin(/** @type {string} */ owner, /** @type {(state: any) => boolean} */ runsFor) {
    const c = this;
    const gate = (/** @type {Function} */ fn) =>
      function (/** @type {any[]} */ ...a) {
        const state = c.state();
        return runsFor(state) ? fn(...a) : undefined;
      };
    return {
      isPlayer: (/** @type {any} */ s) => c.isPlayer(s),
      team: (/** @type {any} */ s, /** @type {any} */ id) => c.team(s, id),
      player: (/** @type {any} */ s, /** @type {any} */ id) => c.player(s, id),
      squad: (/** @type {any} */ s) => c.squad(s),
      mail: (/** @type {any} */ m, /** @type {any} */ s) => c.mail(m, s),
      news: (/** @type {any} */ n, /** @type {any} */ s) => c.news(n, s),
      post: (/** @type {any} */ p, /** @type {any} */ s) => c.post(p, s),
      money: (/** @type {number} */ a, /** @type {string} */ note, /** @type {any} */ s) => c.money(a, note, s, owner),
      walletBook: (/** @type {any} */ q, /** @type {any} */ s) => c.walletBook(q, s),
      morale: (/** @type {any} */ p, /** @type {number} */ d) => c.morale(p, d),
      rand: (/** @type {string} */ key) => c.rand(key),
      condition: (/** @type {any} */ p) => c.condition(p),
      peekCondition: (/** @type {any} */ p) => c.peekCondition(p),
      relation: (/** @type {any} */ a, /** @type {any} */ b) => c.relation(a, b),
      score: (/** @type {any} */ a, /** @type {any} */ b) => c.score(a, b),
      relate: (/** @type {any} */ a, /** @type {any} */ b, /** @type {number} */ d, /** @type {string} */ why) => c.relate(a, b, d, why, owner),
      relations: (/** @type {any} */ q) => c.relations(q),
      remember: (/** @type {any} */ e) => c.remember(e, owner),
      memory: (/** @type {any} */ q) => c.memory(q),
      nudge: (/** @type {any} */ p, /** @type {Record<string, number>} */ ch, /** @type {string} */ why) => c.nudge(p, ch, why, owner),
      train: (/** @type {number} */ xp, /** @type {string} */ why, /** @type {any} */ s) => c.train(xp, why, owner, s),
      explainRating: (/** @type {any} */ p, /** @type {any} */ s) => c.explainRating(p, s),
      modify: (/** @type {"rating"|"morale"|"training"} */ kind, /** @type {Function} */ fn, /** @type {string} */ label) => c.modify(owner, kind, gate(fn), label),
      /** the creators of the scene, read only: list(q), get(x), key(x), isKey(k), pick(rand, q), size */
      get creators() {
        return c.creators;
      },
    };
  }
}

module.exports = { Career, CONDITION, MOD_HOOKS: KINDS };
