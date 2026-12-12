"use strict";

/**
 * Remote control for the game window while developing. Start the game with --remote-debugging-port=9333, then:
 *
 *   node scripts/cdp.js eval "document.title"        run JS in the game window (await works), print the result
 *   node scripts/cdp.js evalfile some.js             same, from a file
 *   node scripts/cdp.js shot out.png                 screenshot of the game window
 *   node scripts/cdp.js key F10                      press a key
 *   node scripts/cdp.js reload                       reload the game window (rebuilds the core UI)
 *   node scripts/cdp.js size 1600 900                set the window content size
 *
 * Needs Node 22+ (global WebSocket). Port: CDP_PORT (default 9333).
 */

const fs = require("fs");
const PORT = Number(process.env.CDP_PORT) || 9333;

async function target() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t = list.find((x) => x.type === "page" && /renderer[\\/]index\.html/.test(x.url)) || list.find((x) => x.type === "page");
  if (!t) throw new Error("no game window found");
  return t;
}

async function connect() {
  const t = await target();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      waiting.get(msg.id)(msg);
      waiting.delete(msg.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const n = ++id;
      waiting.set(n, (msg) => (msg.error ? rej(new Error(msg.error.message)) : res(msg.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  return { send, close: () => ws.close() };
}

async function evaluate(c, code) {
  const r = await c.send("Runtime.evaluate", {
    expression: `(async () => { ${/^\s*(return|const|let|var|await|for|if)\b|;/.test(code) ? code : "return (" + code + ")"} })()`,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const c = await connect();
  try {
    if (cmd === "eval" || cmd === "evalfile") {
      const code = cmd === "eval" ? args.join(" ") : fs.readFileSync(args[0], "utf8");
      const v = await evaluate(c, code);
      console.log(typeof v === "string" ? v : JSON.stringify(v, null, 2));
    } else if (cmd === "shot") {
      const r = await c.send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(args[0] || "shot.png", Buffer.from(r.data, "base64"));
      console.log("saved", args[0] || "shot.png");
    } else if (cmd === "front") {
      // a covered window stops drawing (no screenshots, no animation frames): bring it up
      await c.send("Page.bringToFront", {});
      console.log("in front");
    } else if (cmd === "key") {
      const key = args[0];
      const code = key.length === 1 ? "Key" + key.toUpperCase() : key;
      const vk = { F10: 121, F11: 122, Escape: 27, Enter: 13, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Tab: 9 }[key] || key.toUpperCase().charCodeAt(0);
      for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk });
      console.log("pressed", key);
    } else if (cmd === "reload") {
      await c.send("Page.reload", { ignoreCache: true });
      console.log("reloaded");
    } else if (cmd === "size") {
      await c.send("Emulation.setDeviceMetricsOverride", { width: Number(args[0]), height: Number(args[1]), deviceScaleFactor: 1, mobile: false });
      console.log("size set");
    } else if (cmd === "unsize") {
      await c.send("Emulation.clearDeviceMetricsOverride");
    } else {
      console.log("commands: eval, evalfile, shot, key, reload, size, unsize");
    }
  } finally {
    c.close();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
