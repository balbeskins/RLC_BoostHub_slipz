"use strict";

/**
 * Tiny DOM helper used by every core screen and offered to plugins (RLC.dom).
 *
 *   h("button", { class: "btn", onclick: save }, t("core.saved"))
 *
 * Children can be strings (always inserted as text, never as HTML), nodes, arrays, or null.
 */
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = Array.isArray(v) ? v.filter(Boolean).join(" ") : v;
    else if (k === "style" && typeof v === "object") {
      // custom properties ("--x") only take effect through setProperty, not as plain style fields
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith("--") && typeof el.style.setProperty === "function") el.style.setProperty(sk, String(sv));
        else el.style[sk] = sv;
      }
    }
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/**
 * Redraw `el` with `draw()` and keep the focus on the same control, found by its data-focus-key.
 * Needed for controller use: a redraw must not throw the player out of the place they were in.
 */
function keepFocus(el, draw) {
  const root = el.getRootNode();
  const active = root && root.activeElement;
  const holder = active && el.contains(active) ? active.closest("[data-focus-key]") : null;
  const key = holder && holder.getAttribute("data-focus-key");
  // somebody types: the new field starts with its caret in front, and the next letter would stand before the others
  const caret = active && typeof active.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
  draw();
  if (key) {
    const again = [...el.querySelectorAll("[data-focus-key]")].find((x) => x.getAttribute("data-focus-key") === key);
    const focusable = "button, select, input, [tabindex]";
    const target = again && (again.matches(focusable) ? again : again.querySelector(focusable));
    if (target) target.focus();
    if (target && caret && typeof target.setSelectionRange === "function") {
      const end = String(target.value || "").length;
      try {
        target.setSelectionRange(Math.min(caret[0], end), Math.min(caret[1], end));
      } catch (e) {
        // a field without a caret (a number, a colour)
      }
    }
  }
}

module.exports = { h, append, clear, keepFocus };
