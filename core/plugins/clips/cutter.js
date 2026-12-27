"use strict";

/**
 * The recording's memory (studio window; pure, tested in Node): pieces of film follow each other, and only the last ones
 * stay. A mark says "this moment counts"; once its time is over, the pieces that hold it are handed on as a clip.
 * The clock and the pieces come from outside.
 */
(function (root) {
  /** a piece is at most this long; older pieces are dropped once no mark can need them */
  const PIECE_MS = 20000;
  const KEEP_MS = 30000;
  const JOIN_MS = 3000;

  /** @param {{ now: () => number, open: () => any, close: (piece: any) => Promise<any>, clip: (c: any) => void }} io
   *  open starts a new piece ({ from }), close ends one and gives { from, to, blob } */
  function createCutter(io) {
    let piece = null;
    /** finished pieces: { from, to, blob } */
    let done = [];
    let marks = [];
    let busy = false;

    const lastMoment = () => marks.reduce((a, m) => Math.max(a, m.at + m.after * 1000), 0);
    async function next(stop) {
      const old = piece;
      // the new piece starts before the old one ends: nothing is missing between them
      piece = stop ? null : io.open();
      if (!old) return;
      const got = await io.close(old);
      if (got && got.blob) done.push(got);
    }
    function drop() {
      const need = marks.reduce((a, m) => Math.min(a, m.at - m.before * 1000), io.now());
      done = done.filter((p) => p.to >= Math.min(need, io.now() - KEEP_MS));
    }
    function hand(list) {
      const from = Math.min(...list.map((m) => m.at - m.before * 1000));
      const to = Math.max(...list.map((m) => m.at + m.after * 1000));
      const pieces = done.filter((p) => p.to > from + 100 && p.from < to - 100);
      if (pieces.length) io.clip({ from, to, marks: list, pieces });
    }
    return {
      start() {
        if (!piece) piece = io.open();
      },
      mark(m) {
        if (piece) marks.push(m);
      },
      /** looked at a few times a second */
      async tick() {
        if (busy || !piece) return;
        busy = true;
        try {
          const now = io.now();
          if (marks.length) {
            // near moments become one clip: it waits a little for the next one, but not for ever
            const long = now - Math.min(...marks.map((m) => m.at)) > 45000;
            if (now >= lastMoment() + (long ? 0 : JOIN_MS)) {
              // a mark that comes while the piece is closed belongs to the next clip
              const list = marks;
              marks = [];
              await next(false);
              hand(list);
            } else if (now - piece.from >= PIECE_MS) await next(false);
          } else if (now - piece.from >= PIECE_MS) await next(false);
          drop();
        } finally {
          busy = false;
        }
      },
      /** the match is over: what is marked still becomes a clip */
      async stop() {
        while (busy) await new Promise((r) => setTimeout(r, 20));
        busy = true;
        try {
          await next(true);
          if (marks.length) hand(marks);
        } finally {
          done = [];
          marks = [];
          busy = false;
        }
      },
      state: () => ({ on: !!piece, pieces: done.length, marks: marks.length }),
    };
  }
  const api = { createCutter, PIECE_MS, KEEP_MS, JOIN_MS };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Cutter = api;
})(typeof window === "undefined" ? globalThis : window);
