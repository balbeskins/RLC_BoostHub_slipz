"use strict";

/**
 * The studio: a window nobody sees (recorder.js opens it). It records Rocket League's picture in short pieces and hands
 * on the ones with a moment in them (cutter.js), and it cuts montages: every clip is played once onto a canvas with a
 * title, captions, slow motion around the moment and soft cuts, and the canvas is recorded.
 *
 * Nothing here knows the career, and nothing leaves this PC: everything goes to the plugin's main part.
 */
(() => {
  const S = window.studio;
  const send = (t, m) => S.send({ t, ...m });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (e) => String((e && e.message) || e || "error").slice(0, 200);

  /** the best film format this PC can write; mp4 opens everywhere, webm in browsers and most players */
  function format(prefer) {
    const mp4 = ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4;codecs=avc1.640033", "video/mp4;codecs=avc1.4d002a", "video/mp4"];
    const webm = ["video/webm;codecs=h264", "video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"];
    for (const m of prefer === "mp4" ? mp4.concat(webm) : webm) if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: m.startsWith("video/mp4") ? "mp4" : "webm" };
    return { mime: "", ext: "webm" };
  }

  // ------------------------------------------------------------------ recording

  let stream = null;
  let cutter = null;
  let beat = 0;

  function piece(o, fmt) {
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: fmt.mime || undefined, videoBitsPerSecond: o.mbit * 1e6, audioBitsPerSecond: 160000 });
    const p = { rec, from: Date.now(), done: null };
    p.done = new Promise((ok) => {
      rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
      rec.onstart = () => (p.from = Date.now());
      rec.onerror = (e) => send("problem", { where: "record", why: clean(e.error) });
      rec.onstop = () => ok({ from: p.from, to: Date.now(), blob: chunks.length ? new Blob(chunks, { type: fmt.mime || "video/webm" }) : null });
    });
    rec.start(1000);
    return p;
  }

  async function start(o) {
    await stop();
    const video = { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: o.source, maxWidth: o.w, maxHeight: o.h, maxFrameRate: o.fps } };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: o.sound ? { mandatory: { chromeMediaSource: "desktop" } } : false, video });
    } catch (e) {
      // without the sound rather than not at all
      if (!o.sound) throw e;
      send("problem", { where: "sound", why: clean(e) });
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    }
    const track = stream.getVideoTracks()[0];
    track.contentHint = "motion";
    track.onended = () => send("lost", {});
    const fmt = format("webm");
    cutter = window.Cutter.createCutter({
      now: Date.now,
      open: () => piece(o, fmt),
      close: async (p) => {
        if (p.rec.state !== "inactive") p.rec.stop();
        return p.done;
      },
      clip: (c) => void hand(c, fmt),
    });
    cutter.start();
    beat = setInterval(() => void cutter.tick().catch((e) => send("problem", { where: "cut", why: clean(e) })), 250);
    const s = track.getSettings();
    send("recording", { w: s.width, h: s.height, fps: s.frameRate, mime: fmt.mime });
  }
  async function hand(c, fmt) {
    const parts = [];
    for (const p of c.pieces) parts.push({ from: p.from, to: p.to, bytes: new Uint8Array(await p.blob.arrayBuffer()) });
    send("clip", { from: c.from, to: c.to, marks: c.marks, ext: fmt.ext, parts });
  }
  async function stop() {
    clearInterval(beat);
    const c = cutter;
    cutter = null;
    if (c) await c.stop();
    if (stream) for (const t of stream.getTracks()) t.stop();
    stream = null;
  }

  // ------------------------------------------------------------------ films as they can be played

  /** a recorded piece as a video that can be put to any second (a recording does not say how long it is) */
  async function film(bytes, type) {
    const v = document.createElement("video");
    v.muted = false;
    v.preload = "auto";
    v.src = URL.createObjectURL(new Blob([bytes], { type }));
    document.body.append(v);
    await new Promise((ok, no) => {
      // (neither word came: nothing may wait for this film for ever)
      const late = setTimeout(() => no(new Error("this film does not load")), 15000);
      v.onloadeddata = () => (clearTimeout(late), ok());
      v.onerror = () => (clearTimeout(late), no(new Error("this film cannot be read")));
    }).catch((e) => {
      drop(v);
      throw e;
    });
    if (!Number.isFinite(v.duration)) {
      await new Promise((ok) => {
        const t = setTimeout(ok, 4000);
        v.ondurationchange = () => Number.isFinite(v.duration) && (clearTimeout(t), ok());
        v.currentTime = 1e9;
      });
      v.ondurationchange = null;
    }
    return v;
  }
  async function seek(v, s) {
    if (Math.abs(v.currentTime - s) < 0.01 && !v.seeking) return;
    await new Promise((ok) => {
      const t = setTimeout(ok, 3000);
      v.onseeked = () => (clearTimeout(t), ok());
      v.currentTime = s;
    });
    v.onseeked = null;
  }
  function drop(v) {
    v.pause();
    const url = v.src;
    v.removeAttribute("src");
    v.load();
    v.remove();
    URL.revokeObjectURL(url);
  }

  // ------------------------------------------------------------------ a montage

  const cancelled = new Set();
  /** the films of a montage come one by one, as they are needed */
  let waiting = null;
  const need = (id, clip, part) =>
    new Promise((ok, no) => {
      const t = setTimeout(() => ((waiting = null), no(new Error("a film did not come"))), 60000);
      waiting = { id, clip, part, ok: (bytes) => (clearTimeout(t), (waiting = null), bytes && bytes.length ? ok(bytes) : no(new Error("a film is missing"))) };
      send("need", { id, clip, part });
    });
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

  async function montage(o) {
    const M = o.rules;
    if (cancelled.has(o.id)) throw new Error("cancelled");
    const canvas = document.createElement("canvas");
    canvas.width = o.w;
    canvas.height = o.h;
    document.body.append(canvas);
    const g = canvas.getContext("2d", { alpha: false });
    g.imageSmoothingQuality = "high";
    const u = o.h / 1080; // sizes are thought for 1080
    const font = (px, w = 600) => `${w} ${Math.round(px * u)}px "Bahnschrift","Segoe UI",sans-serif`;
    const audio = new AudioContext({ sampleRate: 48000 });
    const mix = audio.createMediaStreamDestination();
    const out = canvas.captureStream(o.fps);
    let music = null;
    if (o.music) {
      try {
        const buf = await audio.decodeAudioData(o.music.slice().buffer);
        music = audio.createBufferSource();
        music.buffer = buf;
        music.loop = true;
        const vol = audio.createGain();
        vol.gain.value = o.sound ? 0.45 : 0.8;
        music.connect(vol).connect(mix);
        music.fade = vol.gain;
      } catch (e) {
        send("problem", { where: "music", why: clean(e) });
        music = null;
      }
    }
    if (music || o.sound) for (const t of mix.stream.getAudioTracks()) out.addTrack(t);
    const fmt = format("mp4");
    const rec = new MediaRecorder(out, { mimeType: fmt.mime || undefined, videoBitsPerSecond: o.mbit * 1e6, audioBitsPerSecond: 192000 });
    let sent = 0;
    let chain = Promise.resolve();
    // the film goes to the disk while it is made: a long one in 4K would not fit into memory
    rec.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      chain = chain.then(async () => {
        const bytes = new Uint8Array(await e.data.arrayBuffer());
        sent += bytes.length;
        send("montage-part", { id: o.id, bytes });
      });
    };
    const stopped = new Promise((ok) => (rec.onstop = ok));
    let failed = null;
    rec.onerror = (e) => (failed = e.error || new Error("record"));

    const total = Math.max(1, o.length);
    const t0 = performance.now();
    let told = 0;
    const progress = () => {
      const now = performance.now();
      if (now - told < 400) return;
      told = now;
      send("montage-progress", { id: o.id, p: Math.min(0.99, (now - t0) / 1000 / total) });
    };
    const check = () => {
      if (cancelled.has(o.id)) throw new Error("cancelled");
      if (failed) throw failed;
    };
    const black = () => {
      g.globalAlpha = 1;
      g.fillStyle = "#07080c";
      g.fillRect(0, 0, o.w, o.h);
    };
    const bars = () => {
      if (!o.cinema) return;
      // the wide picture of the cinema: 2.39 to 1
      const bar = Math.round((o.h - o.w / 2.39) / 2);
      g.globalAlpha = 1;
      g.fillStyle = "#000";
      g.fillRect(0, 0, o.w, bar);
      g.fillRect(0, o.h - bar, o.w, bar);
    };
    /** draws with every picture of the screen until `s` seconds are over; fn(0..1, seconds) */
    async function run(s, fn) {
      const from = performance.now();
      for (;;) {
        const at = (performance.now() - from) / 1000;
        if (at >= s) break;
        check();
        fn(at / s, at);
        progress();
        await frame();
      }
    }
    // no requestAnimationFrame in a window nobody sees: a clock of its own
    const step = 1000 / o.fps;
    let due = performance.now();
    async function frame() {
      due = Math.max(due + step, performance.now() - step);
      await wait(Math.max(0, due - performance.now()));
    }
    const words = (text, x, y, px, a, colour = "#fff", w = 600, align = "center") => {
      g.globalAlpha = Math.max(0, Math.min(1, a));
      g.font = font(px, w);
      g.textAlign = align;
      g.textBaseline = "alphabetic";
      g.fillStyle = colour;
      g.fillText(String(text || ""), x, y, o.w * 0.86);
      g.globalAlpha = 1;
    };

    try {
      black();
      rec.start(1000);
      if (music) music.start();
      await run(M.titleS, (p) => {
        black();
        const a = ease(p / 0.25) * ease((1 - p) / 0.2);
        words(o.title, o.w / 2, o.h * 0.5, 84, a, "#fff", 700);
        words(o.sub, o.w / 2, o.h * 0.5 + 62 * u, 34, a * 0.8, "#c9ced9", 400);
        g.globalAlpha = a;
        g.fillStyle = "#e5b453";
        const line = 220 * u * ease(p / 0.5);
        g.fillRect(o.w / 2 - line / 2, o.h * 0.5 + 92 * u, line, 4 * u);
        bars();
      });
      for (let i = 0; i < o.clips.length; i++) {
        const c = o.clips[i];
        let past = 0; // seconds of the clip before this part
        for (let n = 0; n < c.parts.length; n++) {
          const part = c.parts[n];
          check();
          const v = await film(await need(o.id, i, n), part.type);
          let node = null;
          try {
            await seek(v, part.in);
            if (o.sound) {
              node = audio.createMediaElementSource(v);
              node.connect(mix);
            } else v.muted = true;
            await v.play();
            let seen = -1, movedAt = performance.now();
            for (;;) {
              check();
              // a film that stands still would be recorded until the disk is full
              if (v.error) throw new Error("this film cannot be read");
              if (v.currentTime !== seen) (seen = v.currentTime), (movedAt = performance.now());
              else if (performance.now() - movedAt > 8000) throw new Error("a clip stopped playing");
              const at = past + (v.currentTime - part.in);
              const slow = o.slow && at > c.peak - M.slowFrom && at < c.peak + M.slowTo;
              const rate = slow ? M.slow : 1;
              if (v.playbackRate !== rate) v.playbackRate = rate;
              if (v.currentTime >= part.out - 0.02 || v.ended) break;
              // a small push towards the moment
              const near = o.cinema ? 1 + 0.06 * ease(1 - Math.min(1, Math.abs(at - c.peak) / 1.6)) : 1;
              black();
              const k = Math.max(o.w / v.videoWidth, o.h / v.videoHeight) * near;
              const w = v.videoWidth * k, h = v.videoHeight * k;
              g.globalAlpha = Math.min(ease(at / M.fade), ease((c.dur - at) / M.fade));
              g.drawImage(v, (o.w - w) / 2, (o.h - h) / 2, w, h);
              const a = ease((at - 0.3) / 0.4) * ease((Math.min(c.dur, 4.5) - at) / 0.4);
              const y = o.h * (o.cinema ? 0.79 : 0.89);
              if (a > 0) {
                g.globalAlpha = a * 0.55;
                g.fillStyle = "#07080c";
                g.font = font(40, 700);
                const width = Math.max(g.measureText(c.title).width, 260 * u) + 60 * u;
                g.fillRect(70 * u, y - 52 * u, width, 96 * u);
                g.globalAlpha = a;
                g.fillStyle = "#e5b453";
                g.fillRect(70 * u, y - 52 * u, 6 * u, 96 * u);
                words(c.title, 100 * u, y - 6 * u, 40, a, "#fff", 700, "left");
                words(c.sub, 100 * u, y + 28 * u, 24, a * 0.85, "#c9ced9", 400, "left");
              }
              bars();
              progress();
              await frame();
            }
          } finally {
            if (node) node.disconnect();
            drop(v);
          }
          past += part.out - part.in;
        }
      }
      if (music) music.fade.linearRampToValueAtTime(0, audio.currentTime + M.endS);
      await run(M.endS, (p) => {
        black();
        words(o.by, o.w / 2, o.h * 0.52, 56, ease(p / 0.3) * ease((1 - p) / 0.25), "#fff", 700);
        bars();
      });
    } finally {
      if (rec.state !== "inactive") rec.stop();
      await Promise.race([stopped, wait(5000)]);
      await chain;
      if (music) music.stop();
      for (const t of out.getTracks()) t.stop();
      audio.close();
      canvas.remove();
    }
    if (failed) throw failed;
    if (!sent) throw new Error("nothing was recorded");
    send("montage-done", { id: o.id, ext: fmt.ext, seconds: Math.round((performance.now() - t0) / 1000) });
  }

  // ------------------------------------------------------------------ a small picture of a clip

  async function thumb(o) {
    const v = await film(o.bytes, o.type);
    try {
      await seek(v, o.at);
      const c = document.createElement("canvas");
      c.width = 480;
      c.height = 270;
      const k = Math.max(480 / v.videoWidth, 270 / v.videoHeight);
      c.getContext("2d").drawImage(v, (480 - v.videoWidth * k) / 2, (270 - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k);
      const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
      send("thumb", { id: o.id, bytes: new Uint8Array(await blob.arrayBuffer()) });
    } finally {
      drop(v);
    }
  }

  // ------------------------------------------------------------------ what the main part asks for

  // recording and cutting do not wait for each other; within each it goes one after the other
  const queue = { rec: Promise.resolve(), cut: Promise.resolve() };
  S.on((m) => {
    if (!m) return;
    if (m.t === "mark") return void (cutter && cutter.mark(m.mark));
    if (m.t === "cancel") return void cancelled.add(m.id);
    if (m.t === "part") return void (waiting && m.id === waiting.id && m.clip === waiting.clip && m.part === waiting.part && waiting.ok(m.bytes));
    const line = m.t === "start" || m.t === "stop" ? "rec" : "cut";
    queue[line] = queue[line].then(async () => {
      try {
        if (m.t === "start") await start(m);
        else if (m.t === "stop") await stop(), send("stopped", {});
        else if (m.t === "montage") await montage(m);
        else if (m.t === "thumb") await thumb(m);
      } catch (e) {
        send(m.t === "montage" ? "montage-failed" : "problem", { id: m.id, where: m.t, why: clean(e) });
      }
    });
  });
  send("ready", { mp4: format("mp4").ext === "mp4", mime: format("mp4").mime, webm: format("webm").mime });
})();
