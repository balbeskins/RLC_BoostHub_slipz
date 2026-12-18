"use strict";

/**
 * Controls in career matches (sent to our BakkesMod plugin as "match-binds").
 *
 * The hub's own BakkesMod plugin (rlcareermode) puts its career buttons on 8 keys for every career match, from the
 * moment the hub arms it until full time: the controller's D-pad and the keyboard's 1..4.
 *   D-pad up    / 1: rlcareer_tactic up      (the team's tactic one step more attacking)
 *   D-pad down  / 2: rlcareer_tactic down    (one step more defensive)
 *   D-pad left  / 3: rlcareer_kickoff left   (the first of your two kickoff calls from the hub's tactics screen,
 *                                             "3 / D-pad Left" there), plus the team talk between watched games
 *   D-pad right / 4: rlcareer_kickoff right  (the second one, "4 / D-pad Right"), plus team talk
 * Quick chat on the D-pad (and 1..4) is gone for the match. The setting:
 *   hub: as the hub does it (nothing changes)
 *   own: the 8 keys keep your binds, the four career buttons go on keys you choose
 *   off: the 8 keys keep your binds, the career buttons only in the hub
 */

const MODES = ["hub", "own", "off"];
const ACTIONS = ["tacticUp", "tacticDown", "kickoffLeft", "kickoffRight"];
/** the setting's key per action */
const SETTING = { tacticUp: "bindTacticUp", tacticDown: "bindTacticDown", kickoffLeft: "bindKickoffLeft", kickoffRight: "bindKickoffRight" };
const DEFAULT_KEYS = { tacticUp: "Five", tacticDown: "Six", kickoffLeft: "Seven", kickoffRight: "Eight" };

/**
 * The keys to pick from (BakkesMod key names). `rl`: what Rocket League does with the key by default (a warning
 * when it is picked); `hub`: one of the hub's 8 keys.
 */
const KEYS = [
  { value: "XboxTypeS_LeftThumbStick", de: "Controller: linken Stick drücken (L3)", en: "Controller: left stick click (L3)" },
  { value: "XboxTypeS_RightThumbStick", de: "Controller: rechten Stick drücken (R3)", en: "Controller: right stick click (R3)", rl: { de: "Rückansicht", en: "rear view" } },
  { value: "XboxTypeS_Back", de: "Controller: View/Back", en: "Controller: View/Back", rl: { de: "Punktetafel", en: "scoreboard" } },
  { value: "XboxTypeS_LeftShoulder", de: "Controller: LB", en: "Controller: LB", rl: { de: "Luftrolle", en: "air roll" } },
  { value: "XboxTypeS_RightShoulder", de: "Controller: RB", en: "Controller: RB", rl: { de: "oft belegt (Luftrolle, Boost)", en: "often bound (air roll, boost)" } },
  { value: "XboxTypeS_DPad_Up", de: "Controller: Steuerkreuz oben", en: "Controller: D-pad up", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "XboxTypeS_DPad_Down", de: "Controller: Steuerkreuz unten", en: "Controller: D-pad down", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "XboxTypeS_DPad_Left", de: "Controller: Steuerkreuz links", en: "Controller: D-pad left", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "XboxTypeS_DPad_Right", de: "Controller: Steuerkreuz rechts", en: "Controller: D-pad right", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "One", de: "Tastatur: 1", en: "Keyboard: 1", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "Two", de: "Tastatur: 2", en: "Keyboard: 2", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "Three", de: "Tastatur: 3", en: "Keyboard: 3", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "Four", de: "Tastatur: 4", en: "Keyboard: 4", rl: { de: "Schnellchat", en: "quick chat" }, hub: true },
  { value: "Five", de: "Tastatur: 5", en: "Keyboard: 5" },
  { value: "Six", de: "Tastatur: 6", en: "Keyboard: 6" },
  { value: "Seven", de: "Tastatur: 7", en: "Keyboard: 7" },
  { value: "Eight", de: "Tastatur: 8", en: "Keyboard: 8" },
  { value: "Nine", de: "Tastatur: 9", en: "Keyboard: 9" },
  { value: "Zero", de: "Tastatur: 0", en: "Keyboard: 0" },
  { value: "F1", de: "Tastatur: F1", en: "Keyboard: F1" },
  { value: "F3", de: "Tastatur: F3", en: "Keyboard: F3", rl: { de: "oft das Hub-Menü in BakkesMod", en: "often the hub's menu in BakkesMod" } },
  { value: "F4", de: "Tastatur: F4", en: "Keyboard: F4" },
  { value: "F5", de: "Tastatur: F5", en: "Keyboard: F5" },
  { value: "F7", de: "Tastatur: F7", en: "Keyboard: F7" },
  { value: "F8", de: "Tastatur: F8", en: "Keyboard: F8" },
  // the number pad (testers asked for it: 1..4 and the D-pad stay quick chat, the career buttons go beside the arrows)
  { value: "NumPadOne", de: "Nummernblock: 1", en: "Numpad: 1" },
  { value: "NumPadTwo", de: "Nummernblock: 2", en: "Numpad: 2" },
  { value: "NumPadThree", de: "Nummernblock: 3", en: "Numpad: 3" },
  { value: "NumPadFour", de: "Nummernblock: 4", en: "Numpad: 4" },
  { value: "NumPadFive", de: "Nummernblock: 5", en: "Numpad: 5" },
  { value: "NumPadSix", de: "Nummernblock: 6", en: "Numpad: 6" },
  { value: "NumPadSeven", de: "Nummernblock: 7", en: "Numpad: 7" },
  { value: "NumPadEight", de: "Nummernblock: 8", en: "Numpad: 8" },
  { value: "NumPadNine", de: "Nummernblock: 9", en: "Numpad: 9" },
  { value: "NumPadZero", de: "Nummernblock: 0", en: "Numpad: 0" },
  { value: "Add", de: "Nummernblock: +", en: "Numpad: +" },
  { value: "Subtract", de: "Nummernblock: −", en: "Numpad: −" },
  { value: "Multiply", de: "Nummernblock: ×", en: "Numpad: ×" },
  { value: "Divide", de: "Nummernblock: ÷", en: "Numpad: ÷" },
  { value: "Up", de: "Tastatur: Pfeil hoch", en: "Keyboard: arrow up" },
  { value: "Down", de: "Tastatur: Pfeil runter", en: "Keyboard: arrow down" },
  { value: "Left", de: "Tastatur: Pfeil links", en: "Keyboard: arrow left" },
  { value: "Right", de: "Tastatur: Pfeil rechts", en: "Keyboard: arrow right" },
];

/** the options of a key setting (for plugin.json; "" = none) */
function keyOptions() {
  const opts = [{ value: "", label: { de: "Keine", en: "None" } }];
  for (const k of KEYS) {
    const de = k.rl ? `${k.de} (in RL: ${k.rl.de})` : k.de;
    const en = k.rl ? `${k.en} (in RL: ${k.rl.en})` : k.en;
    opts.push({ value: k.value, label: { de, en } });
  }
  return opts;
}

/** the config for the plugin from the settings (`get(key)` as ctx.settings.get) */
function config(get) {
  const g = typeof get === "function" ? get : () => undefined;
  const m = g("matchBinds");
  const mode = MODES.includes(m) ? m : "hub";
  const keys = {};
  const known = new Set(KEYS.map((k) => k.value));
  for (const a of ACTIONS) {
    const v = g(SETTING[a]);
    keys[a] = v === undefined ? DEFAULT_KEYS[a] : typeof v === "string" && (v === "" || known.has(v)) ? v : "";
  }
  return { mode, keys };
}

/** what to warn about in a config: a key Rocket League uses, one of the hub's own keys, two buttons on one key */
function warnings(cfg) {
  const out = [];
  if (!cfg || cfg.mode !== "own") return out;
  const seen = new Map();
  for (const a of ACTIONS) {
    const v = cfg.keys[a];
    if (!v) continue;
    const k = KEYS.find((x) => x.value === v);
    if (k && k.rl) out.push({ action: a, key: v, why: "rl", what: k.rl });
    if (k && k.hub) out.push({ action: a, key: v, why: "hub" });
    if (seen.has(v)) out.push({ action: a, key: v, why: "twice", with: seen.get(v) });
    else seen.set(v, a);
  }
  return out;
}

module.exports = { MODES, ACTIONS, SETTING, DEFAULT_KEYS, KEYS, keyOptions, config, warnings };
