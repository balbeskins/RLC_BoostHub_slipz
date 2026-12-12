"use strict";

/**
 * The game window's line to the core. Wraps window.RLCBridge (added by the core's preload).
 */
function createBridge() {
  const raw = window.RLCBridge;
  const available = !!(raw && typeof raw.invoke === "function");

  async function invoke(target, action, payload) {
    if (!available) throw new Error("the core bridge is missing (preload not loaded)");
    const res = await raw.invoke(target, action, payload);
    if (!res || !res.ok) throw new Error((res && res.error) || "unknown error");
    return res.result;
  }

  function subscribe(fn) {
    if (!available) return () => {};
    return raw.subscribe(fn);
  }

  return { available, invoke, subscribe };
}

module.exports = { createBridge };
