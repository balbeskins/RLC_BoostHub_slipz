// @ts-check
"use strict";

/**
 * Player photos: the rules, without the game (tested in test/player-photos.test.js).
 *
 * A player's picture, in this order:
 *   1. the user's own picture for him (by name key, so it holds in every career)
 *   2. the game's own photo (its photoOf)
 *   3. our pack's photo (photos.json, real players only: a made-up player who shares a name gets none)
 * The card falls back to a drawn avatar after that (squad-cards).
 */

/** the game's name key for photos (main.js playerPhotos): lower case, letters and digits only */
const keyOf = (/** @type {any} */ s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** an own picture we take: a small data URL of a picture (the window shrinks it first) */
const MAX_PICTURE = 700 * 1024;
const isPicture = (/** @type {any} */ src) => typeof src === "string" && src.length <= MAX_PICTURE && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src);

/**
 * @param {any} p the game's player
 * @param {{ own: Record<string, string>, pack: Record<string, { file: string }>, ownOn: boolean, packOn: boolean, url: (file: string) => string }} src
 * @param {() => any} hub the game's own photo (next in the hook)
 * @returns {{ src?: string, file?: string, x: number, y: number, own?: boolean } | null}
 */
function photoFor(p, src, hub) {
  const key = p ? keyOf(p.name) : "";
  if (key && src.ownOn && src.own[key]) return { src: src.own[key], x: 50, y: 50, own: true };
  const game = hub();
  if (game) return game;
  if (key && src.packOn && p.real && src.pack[key]) return { src: src.url(src.pack[key].file), x: 50, y: 30 };
  return null;
}

module.exports = { keyOf, isPicture, photoFor, MAX_PICTURE };
// in the game window the files of a plugin share its ctx (there is no require there): ui.js finds this module there
if (typeof ctx === "object" && ctx) ctx.playerPhotosModel = module.exports;
