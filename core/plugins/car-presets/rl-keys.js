"use strict";

/**
 * The keys of our BakkesMod plugin's own holds and replies in Rocket League (sent as "keys"), the player's choice
 * (Settings → Car presets → Keys in Rocket League): search again after a match, search again in free play, give up
 * in the pause, the two quick replies to a bot's "Nice shot!". Each on a controller button and a keyboard key. The
 * hints in the game name the keys chosen ("Hold Triangle (Y) or G to search again").
 *
 * Before, they were fixed: Square (X) / F after a match and for giving up, Touchpad/View / Tab in free play (Square
 * is the powerslide there), 1 / 2 and the D-pad for the replies. Those stay the defaults.
 */

/** controller buttons (BakkesMod's names); short: as the game's hints name them */
const PAD = [
  { value: "XboxTypeS_X", de: "Controller: Viereck (X)", en: "Controller: Square (X)", short: { de: "Viereck (X)", en: "Square (X)" } },
  { value: "XboxTypeS_Y", de: "Controller: Dreieck (Y)", en: "Controller: Triangle (Y)", short: { de: "Dreieck (Y)", en: "Triangle (Y)" } },
  { value: "XboxTypeS_B", de: "Controller: Kreis (B)", en: "Controller: Circle (B)", short: { de: "Kreis (B)", en: "Circle (B)" } },
  { value: "XboxTypeS_A", de: "Controller: Kreuz (A)", en: "Controller: Cross (A)", short: { de: "Kreuz (A)", en: "Cross (A)" } },
  { value: "XboxTypeS_Back", de: "Controller: Touchpad / View", en: "Controller: Touchpad / View", short: { de: "Touchpad/View", en: "Touchpad/View" } },
  { value: "XboxTypeS_LeftShoulder", de: "Controller: L1 (LB)", en: "Controller: L1 (LB)", short: { de: "L1 (LB)", en: "L1 (LB)" } },
  { value: "XboxTypeS_RightShoulder", de: "Controller: R1 (RB)", en: "Controller: R1 (RB)", short: { de: "R1 (RB)", en: "R1 (RB)" } },
  { value: "XboxTypeS_LeftThumbStick", de: "Controller: linken Stick drücken (L3)", en: "Controller: left stick click (L3)", short: { de: "L3", en: "L3" } },
  { value: "XboxTypeS_RightThumbStick", de: "Controller: rechten Stick drücken (R3)", en: "Controller: right stick click (R3)", short: { de: "R3", en: "R3" } },
  { value: "XboxTypeS_DPad_Up", de: "Controller: Steuerkreuz oben", en: "Controller: D-pad up", short: { de: "Steuerkreuz oben", en: "D-pad up" } },
  { value: "XboxTypeS_DPad_Down", de: "Controller: Steuerkreuz unten", en: "Controller: D-pad down", short: { de: "Steuerkreuz unten", en: "D-pad down" } },
  { value: "XboxTypeS_DPad_Left", de: "Controller: Steuerkreuz links", en: "Controller: D-pad left", short: { de: "Steuerkreuz links", en: "D-pad left" } },
  { value: "XboxTypeS_DPad_Right", de: "Controller: Steuerkreuz rechts", en: "Controller: D-pad right", short: { de: "Steuerkreuz rechts", en: "D-pad right" } },
];

const letters = "FGHRTYQEZXCVBNMJKLUIOP".split("");
const digits = [
  ["One", "1"],
  ["Two", "2"],
  ["Three", "3"],
  ["Four", "4"],
  ["Five", "5"],
  ["Six", "6"],
  ["Seven", "7"],
  ["Eight", "8"],
  ["Nine", "9"],
  ["Zero", "0"],
];
/** keyboard keys (BakkesMod's names) */
const KB = [
  ...letters.map((l) => ({ value: l, de: `Tastatur: ${l}`, en: `Keyboard: ${l}`, short: { de: l, en: l } })),
  { value: "Tab", de: "Tastatur: Tab", en: "Keyboard: Tab", short: { de: "Tab", en: "Tab" } },
  ...digits.map(([v, d]) => ({ value: v, de: `Tastatur: ${d}`, en: `Keyboard: ${d}`, short: { de: d, en: d } })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: `F${n}`, de: `Tastatur: F${n}`, en: `Keyboard: F${n}`, short: { de: `F${n}`, en: `F${n}` } })),
  ...digits.map(([v, d]) => ({ value: `NumPad${v}`, de: `Nummernblock: ${d}`, en: `Numpad: ${d}`, short: { de: `Num ${d}`, en: `Num ${d}` } })),
  { value: "Up", de: "Tastatur: Pfeil hoch", en: "Keyboard: arrow up", short: { de: "Pfeil hoch", en: "Arrow up" } },
  { value: "Down", de: "Tastatur: Pfeil runter", en: "Keyboard: arrow down", short: { de: "Pfeil runter", en: "Arrow down" } },
  { value: "Left", de: "Tastatur: Pfeil links", en: "Keyboard: arrow left", short: { de: "Pfeil links", en: "Arrow left" } },
  { value: "Right", de: "Tastatur: Pfeil rechts", en: "Keyboard: arrow right", short: { de: "Pfeil rechts", en: "Arrow right" } },
];

/** what can be put on a key: search again after a match, in free play, give up in the pause, the two replies */
const ACTIONS = ["search", "searchFree", "forfeit", "reply1", "reply2"];
const SETTING = {
  search: { pad: "keySearchPad", kb: "keySearchKb" },
  searchFree: { pad: "keySearchFreePad", kb: "keySearchFreeKb" },
  forfeit: { pad: "keyForfeitPad", kb: "keyForfeitKb" },
  reply1: { pad: "keyReply1Pad", kb: "keyReply1Kb" },
  reply2: { pad: "keyReply2Pad", kb: "keyReply2Kb" },
};
/** the keys as they were before they could be chosen */
const DEFAULT = {
  search: { pad: "XboxTypeS_X", kb: "F" },
  searchFree: { pad: "XboxTypeS_Back", kb: "Tab" },
  forfeit: { pad: "XboxTypeS_X", kb: "F" },
  reply1: { pad: "XboxTypeS_DPad_Up", kb: "One" },
  reply2: { pad: "XboxTypeS_DPad_Left", kb: "Two" },
};

/** the options of a key setting (for plugin.json): the controller's buttons or the keyboard's keys */
function options(kind) {
  return (kind === "pad" ? PAD : KB).map((k) => ({ value: k.value, label: { de: k.de, en: k.en } }));
}

/** a key's name in a hint ("Square (X)", "G"); the key's own name when not in the lists */
function shortOf(value, lang) {
  const k = [...PAD, ...KB].find((x) => x.value === value);
  return k ? k.short[lang === "de" ? "de" : "en"] : String(value || "");
}

/**
 * The "keys" command from the settings (`get(key)` as ctx.settings.get): { pad: { action: name }, kb: { ... },
 * label: { de: { action: "Square (X) or F" }, en: { ... } } }. A key not in the lists falls back to its default.
 */
function config(get) {
  const g = typeof get === "function" ? get : () => undefined;
  const pads = new Set(PAD.map((k) => k.value));
  const kbs = new Set(KB.map((k) => k.value));
  const out = { pad: {}, kb: {}, label: { de: {}, en: {} } };
  for (const a of ACTIONS) {
    const p = g(SETTING[a].pad);
    const k = g(SETTING[a].kb);
    out.pad[a] = pads.has(p) ? p : DEFAULT[a].pad;
    out.kb[a] = kbs.has(k) ? k : DEFAULT[a].kb;
    out.label.de[a] = `${shortOf(out.pad[a], "de")} oder ${shortOf(out.kb[a], "de")}`;
    out.label.en[a] = `${shortOf(out.pad[a], "en")} or ${shortOf(out.kb[a], "en")}`;
  }
  return out;
}

/** two holds of the same moment on one key (they would both start): after a match search again and give up are
 *  not the same moment (giving up is in the pause), free play has the search alone; the replies come while playing */
function clashes(cfg) {
  const out = [];
  const pairs = [["reply1", "reply2"]];
  for (const [a, b] of pairs) {
    if (cfg.pad[a] === cfg.pad[b]) out.push({ a, b, kind: "pad", key: cfg.pad[a] });
    if (cfg.kb[a] === cfg.kb[b]) out.push({ a, b, kind: "kb", key: cfg.kb[a] });
  }
  return out;
}

/** where the queue bar (the search again offer, the search, "match found") shows: "" with the other notices, or a
 *  spot of its own; "tracker": on the left, just above the free play training tracker */
const QUEUE_SPOTS = ["", "top-right", "tracker", "top-left", "top-center", "middle-left", "middle-right", "bottom-center"];
function queueSpot(v) {
  return QUEUE_SPOTS.includes(v) ? v : "";
}

module.exports = { PAD, KB, ACTIONS, SETTING, DEFAULT, options, shortOf, config, clashes, QUEUE_SPOTS, queueSpot };
