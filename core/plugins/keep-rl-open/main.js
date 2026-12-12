// @ts-check
"use strict";

/**
 * Keep Rocket League open (main process).
 *
 * After a series the game calls closeGameAfterSeries() (main.js): it sends "exit" to Rocket League, stops the
 * RLBot server and kills the game if it is still there. We take that call over: the in-game curtain is lowered
 * as usual, but the game and RLBot stay up, so the next match starts in the open game the way the next game of
 * a series does. The game's own match start (playMatchRlbot) already accepts an open Rocket League with RLBot
 * running, and still restarts it when it must (event posters in the arena).
 *
 * After a drill the game's drills.js shows "Heading back to your career", asks Rocket League to close (taskkill,
 * then taskkill /F) and finishes once its game-window watcher reports the game gone. drills.js is created when
 * the hub window opens and takes its watcher from setup/drill-game-watch.js at that moment, so we wrap that
 * export: while a drill is in its "closing" phase we tell the drill the game has gone, before the first
 * taskkill (600 ms in). The drill ends straight away and nothing closes Rocket League.
 *
 * Event posters: when a series ends the game also takes its arena posters down (boards.cleanup("series over")).
 * The next match puts them back, sees that the files changed and restarts the open Rocket League so it loads
 * them. While Rocket League stays open we leave the posters up instead: the next match of the same event finds
 * them in place and starts in the open game. A different event (other poster) still restarts, as it must.
 * When the hub quits we take any posters we kept down again, the way the game would have.
 *
 * Back to the hub: the game shows the hub when a series ends, but Rocket League stays in front with its
 * series card and podium. Once the card is done (where the game would have closed Rocket League) we bring
 * the hub to the front again, so the career menu is what you see.
 */

const CLOSING_POLL_MS = 100;
/** after a series, wait this long before the hub comes back (celebration and scoreboard first); the tests set 0 */
const hubDelayMs = () => {
  const v = Number(process.env.RLC_KEEP_HUB_DELAY_MS);
  return Number.isFinite(v) && v >= 0 ? v : 6000;
};

/**
 * Wrap a drill-game-watch style `watchGame(onUpdate, onError)`: the wrapped one reports `running: false`
 * once `isClosing()` says the drill is heading back, so the drill ends without closing the game.
 * @param {Function} watchGame the game's watcher
 * @param {{ isClosing: () => boolean, keep: () => boolean, onKept?: () => void, pollMs?: number }} opts
 */
function wrapWatchGame(watchGame, opts) {
  const pollMs = opts.pollMs || CLOSING_POLL_MS;
  /** @this {any} */
  const wrapped = function (/** @type {any} */ onUpdate, /** @type {any} */ onError) {
    if (typeof onUpdate !== "function") return watchGame.apply(this, arguments);
    let released = false;
    /** @type {any} */
    let timer = null;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const handle = watchGame.call(
      this,
      function (/** @type {any} */ info) {
        // once we said the game is gone, the drill is over: later window reports would only confuse it
        if (released) return undefined;
        // @ts-ignore
        return onUpdate.apply(this, arguments);
      },
      onError
    );
    timer = setInterval(() => {
      let closing = false;
      try {
        closing = opts.keep() && opts.isClosing();
      } catch (e) {
        closing = false;
      }
      if (!closing || released) return;
      released = true;
      stop();
      if (opts.onKept) opts.onKept();
      try {
        onUpdate({ running: false, bounds: null });
      } catch (e) {
        /* the drill is already gone */
      }
    }, pollMs);
    if (timer && typeof timer.unref === "function") timer.unref();
    if (handle && typeof handle.close === "function") {
      const close = handle.close;
      handle.close = function () {
        stop();
        return close.apply(this, arguments);
      };
    } else {
      stop();
    }
    return handle;
  };
  // @ts-ignore
  wrapped.__keepRlOpen = true;
  return wrapped;
}

/** @param {any} ctx */
module.exports = function activate(ctx) {
  const setting = (/** @type {string} */ key) => {
    try {
      return ctx.settings.get(key) !== false;
    } catch (e) {
      return true;
    }
  };
  const keepAfter = (/** @type {string} */ when) => setting("enabled") && setting(when);
  const mainFn = (/** @type {string} */ name) => {
    const v = ctx.game.get("main", name);
    return typeof v === "function" ? v : null;
  };
  const undo = [];

  // ---- after a series ----
  if (mainFn("closeGameAfterSeries")) {
    ctx.hooks.around("main:closeGameAfterSeries", async (/** @type {Function} */ next, /** @type {any[]} */ ...args) => {
      if (!keepAfter("afterSeries")) return next(...args);
      const state = ctx.game.state();
      // the game's own guard: nothing to do while a series is still going (or without a career)
      if (!state || state.pendingMatch != null) return undefined;
      ctx.log.info("series over: Rocket League stays open, RLBot keeps running for the next match");
      const lower = mainFn("lowerCurtain");
      try {
        if (lower) lower();
      } catch (e) {
        ctx.log.warn("could not lower the in-game curtain:", e);
      }
      if (setting("hubToFront")) toHub();
      return undefined;
    });
  } else {
    ctx.log.warn("closeGameAfterSeries not found in this game version: Rocket League still closes after a series");
  }

  // ---- back to the hub after a series ----
  /** @type {any[]} */
  const hubTimers = [];
  const toHub = () => {
    const back = mainFn("hubBack");
    if (!back) return;
    for (const t of hubTimers.splice(0)) clearTimeout(t);
    let told = false;
    const show = () => {
      const st = ctx.game.state();
      // a new match was started in the meantime: Rocket League is where the player wants to be
      if (!st || st.pendingMatch != null) return;
      try {
        back();
        if (!told) ctx.log.info("series over: the hub comes to the front");
        told = true;
      } catch (e) {
        /* the window is gone */
      }
    };
    // Not at once: after the final whistle Rocket League has its own moment (the winners celebrate and drive
    // around, then the scoreboard), and it takes the focus back while that runs. The hub comes after it, and
    // asks again a few times in case the podium (longer after a forfeit or a goal at 0:00) is still on.
    const delay = hubDelayMs();
    if (delay <= 0) show();
    for (const ms of [delay, delay + 2500, delay + 5500, delay + 9500]) {
      if (ms <= 0) continue;
      const t = setTimeout(show, ms);
      if (t && typeof t.unref === "function") t.unref();
      hubTimers.push(t);
    }
  };
  undo.push(() => {
    for (const t of hubTimers.splice(0)) clearTimeout(t);
  });

  // ---- the next match: Rocket League to the front ----
  // The hub is in front after a series (see above). When the next match starts in the open Rocket League, no
  // new game window opens that would take the focus, so the game would stay behind the hub. We bring it
  // forward: a short PowerShell call (started by the hub, which is the foreground app at that moment, so
  // Windows lets it hand the focus over), a few times while the match loads, and only while a match is on.
  /** @type {any[]} */
  const gameTimers = [];
  const onEvent = ctx.events && typeof ctx.events.on === "function" ? ctx.events.on.bind(ctx.events) : () => null;
  const offMatch = onEvent("game:match-starting", () => {
    if (!setting("enabled") || !setting("gameToFront") || process.platform !== "win32") return;
    for (const t of gameTimers.splice(0)) clearTimeout(t);
    for (const t of hubTimers.splice(0)) clearTimeout(t);
    let told = false;
    const bring = () => {
      const st = ctx.game.state();
      if (!st || st.pendingMatch == null) return; // the match is over or was cancelled: leave the focus alone
      focusRocketLeague((/** @type {string} */ res) => {
        if (res === "ok" && !told) { told = true; ctx.log.info("next match: Rocket League comes to the front"); }
      });
    };
    for (const ms of [400, 2500, 6000]) {
      const t = setTimeout(bring, ms);
      if (t && typeof t.unref === "function") t.unref();
      gameTimers.push(t);
    }
  });
  undo.push(() => {
    for (const t of gameTimers.splice(0)) clearTimeout(t);
    if (typeof offMatch === "function") offMatch();
  });

  // ---- event posters stay up while Rocket League stays open ----
  const boardsMod = gameModule(ctx, "./boards");
  let postersKept = false;
  if (boardsMod && typeof boardsMod.cleanup === "function" && !boardsMod.cleanup.__keepRlOpen) {
    const originalCleanup = boardsMod.cleanup;
    /** @this {any} */
    const wrappedCleanup = function (/** @type {any} */ reason) {
      if (reason === "series over" && keepAfter("afterSeries")) {
        postersKept = true;
        ctx.log.info("series over: the event posters stay up, so the next match needs no Rocket League restart");
        return { removed: 0, stuck: 0 };
      }
      if (typeof reason === "string" && reason !== "series over") postersKept = false;
      return originalCleanup.apply(this, arguments);
    };
    // @ts-ignore
    wrappedCleanup.__keepRlOpen = true;
    boardsMod.cleanup = wrappedCleanup;
    undo.push(() => {
      if (boardsMod.cleanup === wrappedCleanup) boardsMod.cleanup = originalCleanup;
      // the hub quits (or the plugin is switched off): take kept posters down, as the game would have
      if (postersKept) {
        postersKept = false;
        try {
          originalCleanup.call(boardsMod, "series over (kept open, hub closing)");
        } catch (e) {
          /* best effort: the game cleans up at its next start */
        }
      }
    });
  } else if (!boardsMod) {
    ctx.log.warn("the event poster module was not found: a new series may still restart Rocket League");
  }

  // ---- after training ----
  const watchMod = gameModule(ctx, "./setup/drill-game-watch");
  if (watchMod && typeof watchMod.watchGame === "function" && !watchMod.watchGame.__keepRlOpen) {
    const original = watchMod.watchGame;
    const wrapped = wrapWatchGame(original, {
      keep: () => keepAfter("afterTraining"),
      isClosing: () => {
        const drills = ctx.game.get("main", "drills");
        const st = drills && typeof drills.status === "function" ? drills.status() : null;
        return !!(st && st.phase === "closing");
      },
      onKept: () => ctx.log.info("drill over: Rocket League stays open"),
    });
    watchMod.watchGame = wrapped;
    undo.push(() => {
      if (watchMod.watchGame === wrapped) watchMod.watchGame = original;
    });
    if (ctx.game.get("main", "drills")) {
      // drills.js read the watcher already (the core was started late): our wrapper only reaches the next start
      ctx.log.warn("the drills were set up before this plugin: after training takes effect after a restart");
    }
  } else if (!watchMod) {
    ctx.log.warn("the drill window watcher was not found: Rocket League still closes after training");
  }

  return {
    deactivate() {
      for (const fn of undo.splice(0)) {
        try {
          fn();
        } catch (e) {
          /* best effort */
        }
      }
    },
  };
};

/**
 * One of the game's main-process modules (setup/drill-game-watch.js, boards/), loaded through the game's own
 * require: the same module instance the game's main.js and drills.js use.
 * @param {any} ctx
 * @param {string} id
 */
function gameModule(ctx, id) {
  try {
    const req = ctx.game.get("main", "require");
    if (typeof req !== "function") return null;
    const mod = req(id);
    return mod && typeof mod === "object" ? mod : null;
  } catch (e) {
    return null;
  }
}

/**
 * Bring the Rocket League window to the front (Windows). Does nothing when the game is not running or is
 * minimised away on purpose by nobody: a minimised window is restored first. Calls back with "ok", "none"
 * (no game window) or "fail".
 * @param {(res: string) => void} [done]
 */
function focusRocketLeague(done) {
  const script = [
    "$p = Get-Process RocketLeague -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1",
    "if (-not $p) { \"none\"; exit }",
    "Add-Type -Namespace RlcCore -Name Win -MemberDefinition @\"",
    "[DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(System.IntPtr h);",
    "[DllImport(\"user32.dll\")] public static extern bool ShowWindowAsync(System.IntPtr h, int n);",
    "[DllImport(\"user32.dll\")] public static extern bool IsIconic(System.IntPtr h);",
    "[DllImport(\"user32.dll\")] public static extern System.IntPtr GetForegroundWindow();",
    "[DllImport(\"user32.dll\")] public static extern void keybd_event(byte k, byte s, uint f, System.UIntPtr e);",
    "\"@",
    "$h = $p.MainWindowHandle",
    // already in front: nothing to do, and above all no key press (it could start a held kickoff)
    "if ([RlcCore.Win]::GetForegroundWindow() -eq $h) { \"ok\"; exit }",
    "if ([RlcCore.Win]::IsIconic($h)) { [void][RlcCore.Win]::ShowWindowAsync($h, 9) }",
    // a released Alt key lets Windows accept the focus change even when the hub lost the foreground meanwhile
    "[RlcCore.Win]::keybd_event(0x12, 0, 0, [System.UIntPtr]::Zero); [RlcCore.Win]::keybd_event(0x12, 0, 2, [System.UIntPtr]::Zero)",
    "if ([RlcCore.Win]::SetForegroundWindow($h)) { \"ok\" } else { \"fail\" }",
  ].join("\n");
  try {
    const { execFile } = require("child_process");
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true, timeout: 8000 },
      (err, out) => { if (done) done(err ? "fail" : String(out || "").trim().split(/\s+/).pop() || "fail"); });
  } catch (e) {
    if (done) done("fail");
  }
}

module.exports.wrapWatchGame = wrapWatchGame;
module.exports.focusRocketLeague = focusRocketLeague;
