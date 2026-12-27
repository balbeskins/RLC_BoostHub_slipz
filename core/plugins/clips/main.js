// @ts-check
"use strict";

/**
 * Clips and montages (main process, issue 108).
 *
 *  - Off until the player switches it on (setting "record"). Then, while a match of the hub runs in Rocket League, the
 *    studio window (recorder.js, studio.js) films Rocket League's window, and only that one. The film stays in memory;
 *    only the seconds around a goal, a save or a demolition are written: a clip.
 *  - The moments come from our BakkesMod plugin ("bm:match-event", through car-presets), so online matches, where
 *    nothing of ours runs, are never recorded.
 *  - Clips lie in this plugin's data folder, a list of them in its data file (across all careers). When they take more
 *    than the setting allows, the oldest go; marked ones stay.
 *  - A montage is cut from chosen clips into one film in Videos\BoostHub, as big and as smooth as the player wants.
 *  - Nothing is ever uploaded. The computer's sound (which can have voices of others in it) is only recorded when the
 *    player switches that on as well.
 *
 * Other plugins: the service "clips" ({ at(ms), info(id) }) and the event "clips:saved" ({ id, kinds, at }).
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const { randomBytes } = require("crypto");
const R = require("./rules");
const { createRecorder } = require("./recorder");

const GB = 1024 ** 3;
/** Rocket League is silent this long: the recording ends by itself (the game was closed) */
const SILENT_MS = 12000;
/** from the hub's start of a match to its kickoff, at most (a career that knows its running match says so itself) */
const STARTING_MS = 5 * 60 * 1000;

module.exports = function activate(/** @type {any} */ ctx) {
  const log = ctx.log;
  const L = R.L;
  const electron = safeRequire();
  const pc = { threads: safe(() => os.cpus().length, 0), memGB: safe(() => os.totalmem() / GB, 0) };
  const dir = path.join(ctx.filesDir || os.tmpdir(), "clips");

  function safeRequire() {
    try {
      const e = require("electron");
      return e && e.BrowserWindow ? e : null; // plain Node gives a path instead
    } catch (e) {
      return null;
    }
  }
  function safe(/** @type {Function} */ fn, /** @type {any} */ fallback) {
    try {
      return fn();
    } catch (e) {
      return fallback;
    }
  }
  const german = () => safe(() => ctx.game.language() === "de", false);
  const fill = (/** @type {string} */ s, /** @type {any} */ vars) => String(s).replace(/\{(\w+)\}/g, (all, k) => (vars && vars[k] != null ? String(vars[k]) : all));
  const tr = (/** @type {any} */ o, /** @type {any} */ vars) => (typeof ctx.t === "function" ? ctx.t(o, vars) : fill(german() ? o.de : o.en, vars));
  const fail = (/** @type {any} */ x, /** @type {any} */ vars) => ({ ok: false, error: tr(x, vars) });
  const setting = (/** @type {string} */ k) => safe(() => ctx.settings.get(k), undefined);

  // ------------------------------------------------------------------ the list

  function data() {
    const d = ctx.data.get();
    if (!Array.isArray(d.clips)) d.clips = [];
    if (!Array.isArray(d.montages)) d.montages = [];
    return d;
  }
  const save = () => ctx.data.save();
  const clipOf = (/** @type {any} */ id) => (R.isId(id) ? data().clips.find((/** @type {any} */ c) => c.id === id) || null : null);
  const newId = () => randomBytes(6).toString("hex");
  const filesOf = (/** @type {any} */ c) => c.parts.map((/** @type {any} */ p) => path.join(dir, path.basename(String(p.file)))).concat(path.join(dir, `${c.id}.jpg`));
  function remove(/** @type {any} */ c) {
    for (const f of filesOf(c)) safe(() => fs.rmSync(f, { force: true }));
    const d = data();
    d.clips = d.clips.filter((/** @type {any} */ x) => x !== c);
  }
  /** films somebody deleted by hand leave the list too */
  function tidy() {
    const d = data();
    const sound = (/** @type {any} */ c) => c && R.isId(c.id) && Array.isArray(c.parts) && c.parts.length;
    const broken = d.clips.filter((/** @type {any} */ c) => !sound(c) || !c.parts.every((/** @type {any} */ p) => fs.existsSync(path.join(dir, path.basename(String(p.file))))));
    if (!broken.length) return;
    // with one piece gone the clip is, and what is left of it would only take room
    for (const c of broken) if (sound(c)) remove(c);
    d.clips = d.clips.filter((/** @type {any} */ c) => !broken.includes(c));
    save();
  }
  /** a montage that was being written when the hub or the PC went off left its unfinished file */
  function sweep() {
    for (const f of safe(() => fs.readdirSync(videos()), [])) if (/^\.[0-9a-f]{12}\.part$/.test(f) && !(job && job.tmp.endsWith(f))) safe(() => fs.rmSync(path.join(videos(), f), { force: true }));
  }

  // ------------------------------------------------------------------ recording

  /** what runs now: { since, last (sign of the match), about, marks } or null */
  let run = /** @type {any} */ (null);
  let problem = /** @type {string | null} */ (null);
  const rec = createRecorder({ electron, log, on: heard });

  const plain = (/** @type {any} */ s) => String(s || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
  /** you: Rocket League's own word (our BakkesMod plugin). The name in the game can be another one than the career's */
  const isMine = (/** @type {any} */ name, /** @type {any} */ you) => {
    const state = ctx.game.state();
    const me = state && state.mode === "player" ? ctx.career.player(state) : null;
    // as a manager every player of the club is one's own
    return !state || !me || you === true ? true : !!plain(me.name) && plain(name).includes(plain(me.name));
  };
  function about() {
    const state = ctx.game.state();
    const f = state && state.pendingMatch != null ? (state.fixtures || []).find((/** @type {any} */ x) => x && x.id === state.pendingMatch) : null;
    const team = (/** @type {any} */ id) => ((state.teams || []).find((/** @type {any} */ t) => t && t.id === id) || {}).name || "";
    if (!f) return { match: "", date: (state && state.currentDate) || "" };
    const ev = f.rlcEvent && f.rlcEvent.name ? f.rlcEvent : (state.events || []).find((/** @type {any} */ e) => e && e.id === f.eventId);
    return { match: `${team(f.homeId)} – ${team(f.awayId)}`, event: ev ? String(ev.name || "") : "", date: state.currentDate || "" };
  }
  const feed = () => (ctx.services.has("commentator") ? ctx.services.get("commentator") : null);
  const moments = (/** @type {boolean} */ yes) => {
    const c = feed();
    if (c && typeof c.needMoments === "function") c.needMoments("clips", yes);
  };

  async function start() {
    if (run || setting("record") !== true || !rec.available) return;
    const mine = (run = { since: Date.now(), last: Date.now(), about: about(), started: false });
    problem = null;
    rec.hold();
    try {
      const source = await rec.source();
      if (!source) throw new Error("no-game");
      if (run !== mine) return;
      const q = R.qualityFor(setting("quality"), pc);
      await rec.send({ t: "start", source, w: q.w, h: q.h, fps: q.fps, mbit: q.mbit, sound: setting("sound") === true });
      mine.started = true;
    } catch (e) {
      const why = String((e && /** @type {any} */ (e).message) || e);
      problem = why === "no-game" ? tr(L("Das Fenster von Rocket League war nicht zu finden.", "Rocket League's window could not be found.")) : why;
      log.warn("clips: the recording did not start: " + why);
      if (run === mine) stop();
    }
  }
  function stop() {
    if (!run) return;
    run = null;
    void rec.tell({ t: "stop" });
    rec.done();
  }
  /** a match of the hub is on (its fixture is, or it just started one): one the player opened in Rocket League is his own */
  let startedAt = 0;
  const hubMatch = () => ctx.game.matchRunning() || Date.now() - startedAt < STARTING_MS;
  function onEvent(/** @type {any} */ ev) {
    if (!ev || !ev.type) return;
    if (run) run.last = Date.now();
    if (ev.type === "end") {
      startedAt = 0;
      // the last goal's seconds still belong to it
      const mine = run;
      if (mine) setTimeout(() => run === mine && stop(), 6000);
      return;
    }
    if (!run && hubMatch()) void start();
    const w = run && R.wanted(ev, setting("which") || "mine", isMine);
    if (!w) return;
    if (ev.type === "goal") run.score = ev.score;
    void rec.tell({ t: "mark", mark: { at: ev.at || Date.now(), before: w.before, after: w.after, kind: w.kind, q: w.q, player: String(ev.player || "").slice(0, 40), my: !!ev.my, score: Array.isArray(ev.score) ? ev.score.slice(0, 2).map(Number) : run.score || null, ot: !!ev.ot, left: ev.left == null ? null : Number(ev.left) } });
  }
  ctx.events.on("bm:match-event", (/** @type {any} */ ev) => safe(() => onEvent(ev)));
  ctx.events.on("game:match-starting", () => {
    startedAt = Date.now();
    moments(setting("record") === true);
    if (run) stop();
  });
  const watch = setInterval(() => {
    // no sign of the match any more: Rocket League was closed. (The clock says little in between, so the plugin's status counts too.)
    if (!run) return;
    const bm = ctx.services.has("bm-plugin") ? ctx.services.get("bm-plugin") : null;
    const st = bm && typeof bm.status === "function" ? safe(() => bm.status(), null) : null;
    if (st && st.alive && st.where === "offline-match") run.last = Date.now();
    // (no word about it at all: a quiet match can go a minute without a moment)
    else if (Date.now() - run.last > (st ? SILENT_MS : 75000)) stop();
  }, 3000);
  if (watch.unref) watch.unref();
  ctx.settings.onChange((/** @type {any} */ c) => {
    if (c.key !== "record") return;
    moments(c.value === true);
    if (c.value !== true) stop();
  });
  ctx.events.on("core:started", () => {
    tidy();
    safe(sweep);
    moments(setting("record") === true);
  });

  // ------------------------------------------------------------------ what the studio says

  const bytesOf = (/** @type {any} */ b) => (Buffer.isBuffer(b) ? b : ArrayBuffer.isView(b) ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : null);

  function heard(/** @type {any} */ m) {
    if (m.t === "recording") {
      log.info(`clips: recording ${Math.round(m.w)}x${Math.round(m.h)}, ${m.mime}`);
    } else if (m.t === "clip") {
      const about = (run && run.about) || lastAbout || {};
      writing = writing.then(() => keepClip(m, about)).catch((/** @type {any} */ e) => log.error("clips: a clip failed:", e));
    }
    else if (m.t === "thumb") {
      const c = clipOf(m.id);
      const b = bytesOf(m.bytes);
      if (c && b && b.length < 2e6) safe(() => fs.writeFileSync(path.join(dir, `${c.id}.jpg`), b)), (c.thumb = true), save(), push();
    } else if (m.t === "lost") {
      log.info("clips: Rocket League's window is gone");
      stop();
    } else if (m.t === "problem") {
      problem = m.where === "sound" ? tr(L("Der Ton liess sich nicht aufnehmen, das Bild läuft.", "The sound could not be recorded, the picture is.")) : m.where === "start" || m.where === "record" ? tr(L("Die Aufnahme ging nicht: {why}", "The recording did not work: {why}"), { why: m.why }) : problem;
      log.warn(`clips: ${m.where}: ${m.why}`);
      if (m.where === "start") stop();
    } else if (m.t === "closed") {
      run = null;
      if (job) endJob(tr(L("Das Schnittfenster wurde geschlossen.", "The editing window was closed.")));
    } else if (m.t === "need") void handPart(m);
    else if (m.t.startsWith("montage-")) heardMontage(m);
  }

  /** one clip after the other; the pieces are 30 MB and more: written beside the hub's work, a match may be running */
  let writing = Promise.resolve();
  async function keepClip(/** @type {any} */ m, /** @type {any} */ about) {
    const marks = (Array.isArray(m.marks) ? m.marks : []).filter((/** @type {any} */ x) => x && R.NAMES[/** @type {keyof typeof R.NAMES} */ (x.kind)]);
    const pieces = (Array.isArray(m.parts) ? m.parts : []).map((/** @type {any} */ p) => ({ from: Number(p.from), to: Number(p.to), bytes: bytesOf(p.bytes) })).filter((/** @type {any} */ p) => p.bytes && p.bytes.length);
    const cuts = R.cut(pieces, Number(m.from), Number(m.to));
    if (!marks.length || !cuts.length) return;
    const ext = m.ext === "mp4" ? "mp4" : "webm";
    const id = newId();
    const first = Number(pieces[cuts[0].i].from) + cuts[0].in * 1000;
    const best = marks.slice().sort((/** @type {any} */ a, /** @type {any} */ b) => b.q - a.q || b.at - a.at)[0];
    const c = {
      id,
      at: best.at,
      made: new Date().toISOString(),
      kind: best.kind,
      kinds: [...new Set(marks.map((/** @type {any} */ x) => x.kind))],
      q: best.q,
      player: best.player,
      score: best.score,
      ot: best.ot,
      left: best.left,
      count: marks.length,
      ...about,
      dur: Math.round(cuts.reduce((a, x) => a + x.out - x.in, 0) * 10) / 10,
      /** the moment itself, in seconds of the clip */
      peak: Math.max(0, Math.round((best.at - first) / 100) / 10),
      bytes: 0,
      parts: /** @type {any[]} */ ([]),
    };
    try {
      await fs.promises.mkdir(dir, { recursive: true });
      for (const [n, x] of cuts.entries()) {
        const file = `${id}-${n + 1}.${ext}`;
        c.parts.push({ file, in: x.in, out: x.out });
        await fs.promises.writeFile(path.join(dir, file), pieces[x.i].bytes);
        c.bytes += pieces[x.i].bytes.length;
      }
    } catch (e) {
      log.error("clips: a clip could not be written:", e);
      problem = tr(L("Der Clip liess sich nicht speichern. Ist noch Platz auf der Festplatte?", "The clip could not be saved. Is there room on the disk?"));
      for (const f of filesOf(c)) safe(() => fs.rmSync(f, { force: true }));
      return;
    }
    const d = data();
    d.clips.push(c);
    for (const old of R.tooMany(d.clips, Math.max(1, Number(setting("maxGB")) || 5) * GB)) {
      const x = clipOf(old);
      // (one a montage is being made from stays until the next clip)
      if (x && !(job && job.clips.includes(x.id))) remove(x);
    }
    save();
    ctx.events.emit("clips:saved", { id, kinds: c.kinds, at: c.at });
    makeThumb(c, cuts.map((x) => pieces[x.i].bytes));
    push();
  }
  let lastAbout = /** @type {any} */ (null);
  ctx.events.on("game:match-starting", () => setTimeout(() => safe(() => (lastAbout = about())), 0));

  const typeOf = (/** @type {string} */ f) => (f.endsWith(".mp4") ? "video/mp4" : "video/webm");
  function makeThumb(/** @type {any} */ c, /** @type {any[]} */ films) {
    let past = 0;
    const p = c.parts.find((/** @type {any} */ x) => c.peak < (past += x.out - x.in)) || c.parts[c.parts.length - 1];
    const before = c.parts.slice(0, c.parts.indexOf(p)).reduce((/** @type {number} */ a, /** @type {any} */ x) => a + x.out - x.in, 0);
    rec.hold();
    rec
      .send({ t: "thumb", id: c.id, bytes: films[c.parts.indexOf(p)], type: typeOf(p.file), at: Math.max(p.in, Math.min(p.out - 0.1, p.in + c.peak - before)) })
      .catch(() => {})
      .finally(() => rec.done());
  }

  // ------------------------------------------------------------------ montages

  /** the montage being cut: { id, title, file, tmp, fd, p } */
  let job = /** @type {any} */ (null);
  const videos = () => path.join(safe(() => electron.app.getPath("videos"), null) || path.join(os.homedir(), "Videos"), "BoostHub");
  function musicFiles() {
    const m = ctx.services.has("menu-music") ? ctx.services.get("menu-music") : null;
    const list = m && typeof m.files === "function" ? safe(() => m.files(), []) : [];
    return (Array.isArray(list) ? list : []).filter((/** @type {any} */ f) => f && typeof f.file === "string" && fs.existsSync(f.file));
  }
  const label = (/** @type {any} */ c) => tr(R.NAMES[/** @type {keyof typeof R.NAMES} */ (c.kind)] || R.NAMES.goal);
  const captionOf = (/** @type {any} */ c) => ({ title: [label(c), c.player].filter(Boolean).join(" · "), sub: [c.match, c.score ? `${c.score[0]}:${c.score[1]}` : "", c.ot ? tr(L("Verlängerung", "Overtime")) : ""].filter(Boolean).join("   ") });

  async function montage(/** @type {any} */ p) {
    if (!rec.available) return fail(L("Montagen gehen nur im Hub.", "Montages only work in the hub."));
    if (job) return fail(L("Es wird schon eine Montage geschnitten.", "A montage is being cut already."));
    const list = [...new Set(Array.isArray(p.clips) ? p.clips : [])].map(clipOf).filter(Boolean);
    if (list.length < R.MONTAGE.min) return fail(L("Wähle mindestens {n} Clips.", "Choose at least {n} clips."), { n: R.MONTAGE.min });
    if (list.length > R.MONTAGE.max) return fail(L("Höchstens {n} Clips.", "{n} clips at most."), { n: R.MONTAGE.max });
    const q = R.montageQuality(p, pc);
    const slow = p.slow !== false;
    const state = ctx.game.state();
    const me = state ? ctx.career.player(state) || ctx.career.team(state) : null;
    const title = String(p.title || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 60) || tr(L("Meine besten Szenen", "My best plays"));
    const song = p.music ? musicFiles().find((/** @type {any} */ f) => f.id === p.music) : null;
    const id = newId();
    const folder = videos();
    try {
      fs.mkdirSync(folder, { recursive: true });
      const tmp = path.join(folder, `.${id}.part`);
      job = { id, title, folder, tmp, fd: fs.openSync(tmp, "w"), p: 0, clips: list.map((c) => c.id), at: Date.now(), bytes: 0 };
      const clips = list.map((c) => ({ dur: c.dur, peak: c.peak, ...captionOf(c), parts: c.parts.map((/** @type {any} */ x) => ({ in: x.in, out: x.out, type: typeOf(x.file) })) }));
      const sound = song ? await fs.promises.readFile(song.file) : null;
      rec.hold();
      job.held = true;
      await rec.send({
        t: "montage", id, w: q.w, h: q.h, fps: q.fps, mbit: q.mbit, slow, cinema: p.cinema !== false, sound: p.sound === true, clips,
        music: sound, title, sub: [me && me.name, state && state.currentDate ? String(state.currentDate).slice(0, 4) : ""].filter(Boolean).join(" · "), by: (me && me.name) || "BoostHub",
        length: R.montageLength(list, slow), rules: R.MONTAGE,
      });
      log.info(`clips: cutting a montage of ${list.length} clips, ${q.w}x${q.h} at ${q.fps}`);
      push();
      return { ok: true, id, length: R.montageLength(list, slow) };
    } catch (e) {
      log.error("clips: the montage did not start:", e);
      endJob(null);
      return fail(L("Das hat nicht geklappt: {why}", "That did not work: {why}"), { why: String((e && /** @type {any} */ (e).message) || e) });
    }
  }
  /** the studio asks for the films one after the other: all of them at once would fill the memory of a small PC */
  async function handPart(/** @type {any} */ m) {
    const j = job;
    if (!j || m.id !== j.id) return;
    const c = clipOf(j.clips[Number(m.clip)]);
    const part = c && c.parts[Number(m.part)];
    let bytes = null;
    try {
      if (part) bytes = await fs.promises.readFile(path.join(dir, path.basename(String(part.file))));
    } catch (e) {
      log.warn("clips: a film for the montage cannot be read:", e);
    }
    if (job === j) void rec.tell({ t: "part", id: j.id, clip: Number(m.clip), part: Number(m.part), bytes });
  }
  function endJob(/** @type {string | null} */ error) {
    const j = job;
    job = null;
    if (!j) return;
    safe(() => fs.closeSync(j.fd));
    safe(() => fs.rmSync(j.tmp, { force: true }));
    if (j.held) rec.done();
    if (error) (last = { ok: false, title: j.title, error }), push(true);
  }
  let last = /** @type {any} */ (null);
  function heardMontage(/** @type {any} */ m) {
    if (!job || m.id !== job.id) return;
    if (m.t === "montage-progress") {
      job.p = Math.max(job.p, Math.min(0.99, Number(m.p) || 0));
      push();
    } else if (m.t === "montage-part") {
      const b = bytesOf(m.bytes);
      if (!b) return;
      try {
        fs.writeSync(job.fd, b);
        job.bytes += b.length;
      } catch (e) {
        log.error("clips: the montage could not be written:", e);
        void rec.tell({ t: "cancel", id: job.id });
        endJob(tr(L("Die Montage liess sich nicht speichern. Ist noch Platz auf der Festplatte?", "The montage could not be saved. Is there room on the disk?")));
      }
    } else if (m.t === "montage-failed") {
      const stopped = /cancelled/.test(String(m.why));
      if (!stopped) log.warn("clips: the montage failed: " + m.why);
      endJob(stopped ? null : tr(L("Die Montage ging nicht: {why}", "The montage did not work: {why}"), { why: m.why }));
      push();
    } else if (m.t === "montage-done") {
      const j = job;
      job = null;
      safe(() => fs.closeSync(j.fd));
      if (j.held) rec.done();
      const ext = m.ext === "mp4" ? "mp4" : "webm";
      const name = R.fileName(j.title);
      let file = path.join(j.folder, `${name}.${ext}`);
      for (let n = 2; fs.existsSync(file); n++) file = path.join(j.folder, `${name} ${n}.${ext}`);
      try {
        fs.renameSync(j.tmp, file);
      } catch (e) {
        log.error("clips: the montage could not get its name:", e);
        last = { ok: false, title: j.title, error: String((e && /** @type {any} */ (e).message) || e) };
        return push(true);
      }
      const d = data();
      d.montages.unshift({ id: j.id, title: j.title, file, made: new Date().toISOString(), seconds: Number(m.seconds) || 0, bytes: j.bytes, clips: j.clips.length });
      d.montages.length = Math.min(d.montages.length, 30);
      save();
      last = { ok: true, id: j.id, title: j.title };
      log.info(`clips: montage "${j.title}" is done (${Math.round(j.bytes / 1e6)} MB)`);
      push(true);
    }
  }

  // ------------------------------------------------------------------ the window

  /** news: a montage ended just now, and how; told once */
  const push = (/** @type {boolean} */ news = false) => safe(() => ctx.ui.push("changed", { job: job ? { title: job.title, p: job.p } : null, clips: data().clips.length, last: news ? last : null }));
  const url = (/** @type {string} */ f) => pathToFileURL(f).href;
  function clipOut(/** @type {any} */ c) {
    return { id: c.id, at: c.at, made: c.made, kind: c.kind, kinds: c.kinds, name: label(c), q: c.q, player: c.player, score: c.score, ot: !!c.ot, left: c.left, match: c.match || "", event: c.event || "", date: c.date || "", dur: c.dur, peak: c.peak, star: !!c.star, mb: Math.round(c.bytes / 1e5) / 10, thumb: c.thumb ? url(path.join(dir, `${c.id}.jpg`)) : null, parts: c.parts.map((/** @type {any} */ p) => ({ src: url(path.join(dir, p.file)), in: p.in, out: p.out })) };
  }
  function view() {
    tidy();
    const d = data();
    const clips = d.clips.slice().sort((/** @type {any} */ a, /** @type {any} */ b) => b.at - a.at);
    return {
      ok: true,
      available: rec.available,
      on: setting("record") === true,
      recording: !!(run && run.started),
      sound: setting("sound") === true,
      problem: problem || (setting("record") === true && rec.available && !feed() ? tr(L("Der Kommentator ist ausgeschaltet. Ohne ihn erfährt die Aufnahme nichts von den Toren: Schalte ihn unter Plugins ein.", "The commentator is switched off. Without it the recording hears nothing about the goals: switch it on under Plugins.")) : null),
      quality: R.qualityFor(setting("quality"), pc),
      auto: R.montageQuality({}, pc),
      sizes: Object.keys(R.SIZES).map(Number),
      rates: R.RATES,
      limits: { min: R.MONTAGE.min, max: R.MONTAGE.max },
      clips: clips.map(clipOut),
      best: R.pickBest(d.clips).map((c) => c.id),
      used: Math.round((d.clips.reduce((/** @type {number} */ a, /** @type {any} */ c) => a + (c.bytes || 0), 0) / GB) * 100) / 100,
      maxGB: Number(setting("maxGB")) || 5,
      montages: d.montages.map((/** @type {any} */ m) => ({ ...m, there: fs.existsSync(m.file), src: url(m.file), mb: Math.round(m.bytes / 1e6) })),
      job: job ? { id: job.id, title: job.title, p: job.p } : null,
      last,
      music: musicFiles().map((/** @type {any} */ f) => ({ id: f.id, title: f.title })),
      folder: videos(),
    };
  }
  const ERR = L("Das hat nicht geklappt.", "That did not work.");
  const act = (/** @type {string} */ name, /** @type {Function} */ fn) =>
    ctx.actions.register(name, async (/** @type {any} */ p) => {
      try {
        return await fn(p || {});
      } catch (e) {
        log.error(`${name} failed:`, e);
        return fail(ERR);
      }
    }, { duringMatch: true });
  act("view", view);
  act("record", (/** @type {any} */ p) => {
    ctx.settings.set("record", !!p.on);
    return { ok: true, on: setting("record") === true };
  });
  act("star", (/** @type {any} */ p) => {
    const c = clipOf(p.id);
    if (!c) return fail(L("Diesen Clip gibt es nicht mehr.", "This clip is gone."));
    c.star = !c.star;
    save();
    return { ok: true, star: c.star };
  });
  act("delete", (/** @type {any} */ p) => {
    const c = clipOf(p.id);
    if (!c) return fail(L("Diesen Clip gibt es nicht mehr.", "This clip is gone."));
    if (job && job.clips.includes(c.id)) return fail(L("Aus diesem Clip entsteht gerade eine Montage.", "A montage is being made from this clip."));
    remove(c);
    save();
    return { ok: true };
  });
  act("length", (/** @type {any} */ p) => ({ ok: true, seconds: R.montageLength((Array.isArray(p.clips) ? p.clips : []).map(clipOf).filter(Boolean), p.slow !== false) }));
  act("montage", montage);
  act("cancel", () => {
    if (!job) return { ok: true };
    void rec.tell({ t: "cancel", id: job.id });
    endJob(null);
    push();
    return { ok: true };
  });
  act("folder", (/** @type {any} */ p) => {
    const m = p.id ? data().montages.find((/** @type {any} */ x) => x.id === p.id) : null;
    if (!electron) return { ok: false };
    if (m && fs.existsSync(m.file)) electron.shell.showItemInFolder(m.file);
    else {
      fs.mkdirSync(videos(), { recursive: true });
      electron.shell.openPath(videos());
    }
    return { ok: true };
  });

  ctx.services.provide("clips", {
    version: 1,
    /** the clip that holds this moment (ms since 1970), or null */
    at: (/** @type {number} */ ms) => {
      const c = data().clips.slice().reverse().find((/** @type {any} */ x) => ms >= x.at - x.peak * 1000 - 500 && ms <= x.at + (x.dur - x.peak) * 1000 + 500);
      return c ? { id: c.id, kinds: c.kinds } : null;
    },
    info: (/** @type {string} */ id) => {
      const c = clipOf(id);
      return c ? clipOut(c) : null;
    },
  });

  return {
    view, onEvent, heard, written: () => writing, start, stop, tidy,
    deactivate() {
      clearInterval(watch);
      moments(false);
      if (job) endJob(null);
      rec.close();
    },
  };
};
