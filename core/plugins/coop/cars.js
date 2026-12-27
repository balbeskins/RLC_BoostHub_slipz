// @ts-check
"use strict";

/**
 * Everybody's car in a match together: the preset each of the people drives, and the decals of their own on it, which
 * are pictures only their PC has.
 *
 *   friend -> host   car:mine  { look }                     what I drive: sent on joining and when it changes
 *   host -> friend   car:pics  { hashes }                   the pictures this party will need: fetched before the match
 *   both ways        car:want  { hash }                     I do not have this picture
 *   both ways        car:p     { t, b }                     a picture on its way (parcel.js)
 *   host -> friend   car:all   { match, list: [{ name, also, look }] }   who wears what in this match
 *
 * look: { code, wrap: { blue: { hash, body } | null, orange } | null }. The host's Rocket League puts the friends'
 * presets on (it is the server: everybody sees them then); the pictures every Rocket League puts on by itself.
 * Everything from the other side is checked here: sizes, names, hashes; the pictures once more in car-presets.
 */

const { Parcels } = require("./parcel");

const HASH = /^[a-f0-9]{20}$/;
const CODE = /^[A-Za-z0-9+/=]{8,400}$/;
const MAX_PIC = 4 * 1024 * 1024;
/** pictures of one party at most: eight players, two teams */
const MAX_PICS = 16;
const ASK_AGAIN_MS = 45 * 1000;
/** asked for at once: a line takes four at a time (parcel.js), and each of them wants its share of it */
const AT_ONCE = 3;
const TRIES = 5;
const obj = (/** @type {any} */ v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const text = (/** @type {any} */ v, /** @type {number} */ n) => String(v == null ? "" : v).replace(/[\x00-\x1f\x7f]/g, "").slice(0, n);

/** a look from the other side, or null @returns {{ code: string, wrap: any } | null} */
function cleanLook(/** @type {any} */ x) {
  const l = obj(x);
  if (!l) return null;
  const one = (/** @type {any} */ w) => (obj(w) && HASH.test(String(w.hash)) && Number.isInteger(w.body) && w.body > 0 && w.body < 1e6 ? { hash: w.hash, body: w.body } : null);
  const blue = one(obj(l.wrap) && l.wrap.blue);
  const orange = one(obj(l.wrap) && l.wrap.orange);
  const code = CODE.test(String(l.code || "")) ? String(l.code) : "";
  return code ? { code, wrap: blue || orange ? { blue, orange } : null } : null;
}
const hashesOf = (/** @type {any} */ look) => (look && look.wrap ? [look.wrap.blue, look.wrap.orange].filter(Boolean).map((w) => w.hash) : []);

/**
 * @param {{ tell: (id: string, type: string, body: any) => void, fast: (id: string, type: string, body: any) => boolean, sure: (id: string, type: string, body: any) => Promise<boolean>,
 *   mine: () => any, small: (hash: string) => Buffer | null, have: (hash: string) => string | null, take: (hash: string, data: Buffer) => Promise<string | null>,
 *   show: (list: any[], opts: { host: boolean }) => void, log: any, now?: () => number }} o
 */
function create(o) {
  const now = o.now || Date.now;
  /** what each of the others drives @type {Map<string, any>} */ const looks = new Map();
  /** @type {Map<string, Parcels>} */ const lines = new Map();
  /** pictures that are not here yet: who has them, when they were last asked for (0: not yet), how often @type {Map<string, { from: string, at: number, tries: number }>} */ const asked = new Map();
  /** pictures being sent: id + hash */ const sending = new Set();
  let saidMine = "";
  /** the friend's side: the last list of the match we are in @type {{ match: string, list: any[] } | null} */ let here = null;
  /** the host's side @type {{ match: string, people: any[], shown: string, sent: Map<string, string> } | null} */ let run = null;

  function line(/** @type {string} */ id) {
    let p = lines.get(id);
    if (!p) {
      p = new Parcels({
        fast: (t, b) => o.fast(id, "car:p", { t, b }),
        sure: (t, b) => o.sure(id, "car:p", { t, b }),
        onParcel: (kind, data, meta) => void arrived(kind, data, meta),
      });
      lines.set(id, p);
    }
    return p;
  }
  async function arrived(/** @type {string} */ kind, /** @type {Buffer} */ data, /** @type {any} */ meta) {
    const hash = String((obj(meta) || {}).hash || "");
    // only what we asked for
    if (kind !== "decal" || !HASH.test(hash) || !((asked.get(hash) || { at: 0 }).at > 0) || data.length > MAX_PIC) return;
    const file = await o.take(hash, data);
    if (file) asked.delete(hash);
    ask();
    if (!file) return void o.log.warn("co-op: a friend's decal could not be used");
    o.log.info(`co-op: a friend's decal is here (${Math.round(data.length / 1024)} KB)`);
    refresh();
    spread(); // the other friends may wait for it too
  }
  /** the pictures of a list that are not on this PC are asked for, from whoever told us of them */
  function fetch(/** @type {string} */ id, /** @type {string[]} */ hashes) {
    for (const h of [...new Set(hashes)].slice(0, MAX_PICS)) {
      if (o.have(h)) continue;
      const had = asked.get(h);
      if (had) had.from = id;
      else if (asked.size < 64) asked.set(h, { from: id, at: 0, tries: 0 });
    }
    ask();
  }
  /** the next few are asked for; one that did not come is asked for again after a while */
  function ask() {
    let room = AT_ONCE;
    for (const [h, a] of asked) {
      if (o.have(h) || a.tries >= TRIES) asked.delete(h);
      else if (a.at && now() - a.at < ASK_AGAIN_MS) room--;
    }
    for (const [h, a] of asked) {
      if (room <= 0) return;
      if (a.at && now() - a.at < ASK_AGAIN_MS) continue;
      a.at = now();
      a.tries++;
      room--;
      o.tell(a.from, "car:want", { hash: h });
    }
  }

  /** a look with the files on this PC, as the plugin in Rocket League wants it; a picture that is not here is left out */
  function local(/** @type {any} */ look) {
    const one = (/** @type {any} */ w) => {
      const file = w && o.have(w.hash);
      return file ? { hash: w.hash, file, body: w.body } : null;
    };
    const wrap = look.wrap ? { blue: one(look.wrap.blue), orange: one(look.wrap.orange) } : null;
    return { code: look.code, wrap: wrap && (wrap.blue || wrap.orange) ? wrap : null };
  }
  const shownHere = (/** @type {any[]} */ list) => list.map((x) => ({ name: x.name, also: x.also || "", ...(x.look ? local(x.look) : {}) }));

  /** our own Rocket League has the newest */
  function refresh() {
    if (run) {
      const list = shownHere(run.people.filter((p) => p.id));
      const sig = JSON.stringify(list);
      if (sig !== run.shown) (run.shown = sig), o.show(list, { host: true });
    } else if (here) o.show(shownHere(here.list), { host: false });
  }
  /** the host: every friend hears who wears what, and which pictures they will need */
  function spread() {
    if (!run) return;
    for (const f of run.people) {
      if (!f.id) continue;
      const list = run.people.filter((p) => p !== f && p.look).map((p) => ({ name: p.name, also: p.also || "", look: p.look }));
      // their own car too: the pictures hang on it in their game as well
      if (f.look) list.push({ name: f.name, also: "", look: f.look });
      const body = { match: run.match, list };
      const sig = JSON.stringify(body);
      if (run.sent.get(f.id) === sig) continue;
      run.sent.set(f.id, sig);
      o.tell(f.id, "car:all", body);
    }
  }

  return {
    /** now and then: pictures that did not come */
    again: ask,
    /** the friend's side, now and then while in a party: what we drive, when it changed (or the host is another one) */
    sayMine(/** @type {string | null} */ hostId) {
      if (!hostId) return void (saidMine = "");
      const look = cleanLook(o.mine());
      const sig = hostId + JSON.stringify(look);
      if (sig === saidMine) return;
      saidMine = sig;
      o.tell(hostId, "car:mine", { look });
    },
    /** the host's side, now and then while there is a party: the pictures everybody will need */
    prepare(/** @type {string[]} */ ids, /** @type {any[]} */ own) {
      const all = [...own.map(cleanLook), ...ids.map((id) => looks.get(id))].filter(Boolean);
      for (const id of ids) {
        const hashes = [...new Set(all.filter((l) => l !== looks.get(id)).flatMap(hashesOf))].filter((h) => o.have(h)).slice(0, MAX_PICS);
        const key = "pics:" + id;
        const sig = hashes.join();
        if (!hashes.length || looks.get(key) === sig) continue;
        looks.set(key, sig);
        o.tell(id, "car:pics", { hashes });
      }
    },
    /**
     * The host's match: who is in it. people: [{ id?, name, also?, look? }], id for a friend (their look is what they
     * told), look for ourselves and the bots.
     */
    match(/** @type {string} */ id, /** @type {any[]} */ people) {
      const list = people.map((p) => ({ id: p.id || null, name: text(p.name, 48), also: text(p.also, 48), look: p.id ? looks.get(p.id) || null : cleanLook(p.look) })).filter((p) => p.name);
      if (!run || run.match !== id) run = { match: id, people: list, shown: "", sent: new Map() };
      else run.people = list;
      refresh();
      spread();
    },
    /** the match is over, or was never one */
    over() {
      run = null;
      here = null;
    },
    /** a friend went: what they told is forgotten */
    forget(/** @type {string} */ id) {
      looks.delete(id);
      looks.delete("pics:" + id);
      const l = lines.get(id);
      if (l) l.stop();
      lines.delete(id);
      for (const [h, a] of asked) if (a.from === id) asked.delete(h);
    },
    /** a message of ours ("car:..."); hostId: the host of the party we are in, isMember: they are in ours */
    got(/** @type {string} */ id, /** @type {string} */ type, /** @type {any} */ body, /** @type {{ hostId: string | null, isMember: boolean }} */ who) {
      const b = obj(body);
      if (!b || (id !== who.hostId && !who.isMember)) return;
      if (type === "car:p") return void line(id).got(String(b.t || ""), b.b);
      if (type === "car:want") {
        const hash = String(b.hash || "");
        const key = id + hash;
        if (!HASH.test(hash) || sending.has(key)) return;
        const data = o.small(hash);
        if (!data || data.length > MAX_PIC) return;
        sending.add(key);
        line(id)
          .send("decal", data, { hash })
          .catch(() => false)
          .then((ok) => {
            sending.delete(key);
            if (!ok) o.log.info("co-op: a decal did not reach a friend");
          });
        return;
      }
      if (type === "car:mine" && who.isMember) {
        const look = cleanLook(b.look);
        if (look) looks.set(id, look);
        else looks.delete(id);
        fetch(id, hashesOf(look));
        if (run) {
          run.people = run.people.map((p) => (p.id === id ? { ...p, look } : p));
          refresh();
          spread();
        }
      } else if (type === "car:pics" && id === who.hostId) fetch(id, (Array.isArray(b.hashes) ? b.hashes : []).filter((/** @type {any} */ h) => HASH.test(String(h))));
      else if (type === "car:all" && id === who.hostId) {
        const list = (Array.isArray(b.list) ? b.list : []).slice(0, 8).map((/** @type {any} */ x) => ({ name: text(obj(x) && x.name, 48), also: text(obj(x) && x.also, 48), look: cleanLook(obj(x) && x.look) })).filter((/** @type {any} */ x) => x.name && x.look);
        here = { match: text(b.match, 24), list };
        fetch(id, list.flatMap((/** @type {any} */ x) => hashesOf(x.look)));
        refresh();
      }
    },
  };
}

module.exports = { create, cleanLook };
