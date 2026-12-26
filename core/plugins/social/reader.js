// @ts-check
"use strict";

/**
 * Friends & messages: reading a conversation for the panel without making the user wait for it.
 * Loaded in the game window before ui.js (ctx.socialReader); tested in test/social.test.js.
 *
 * A chat that was open before shows at once as it was, and is read again behind that: what is new comes as soon as
 * the main part has answered, and the panel is drawn again only when there is something new.
 *
 * @param {(action: string, query: any) => Promise<any>} invoke
 */
function chatReader(invoke) {
  /** what is on its way: not asked twice */
  const reading = new Set();
  /** what was opened again: shown as it was, and to be read anew */
  const stale = new Set();
  const id = (/** @type {string} */ action, /** @type {any} */ key) => `${action}/${key}`;

  return {
    /** opened: a copy from before may show, but it is read again @param {string} action @param {any} key */
    again: (action, key) => void stale.add(id(action, key)),
    /**
     * Called with every drawing of the chat; asks the main part only when it has to.
     * @param {{ store: Map<any, any>, key: any, action: string, query: any, open: () => boolean, close: () => void, seen: (r: any) => void, refresh: () => void }} o
     *   store: the chats read so far; open: is this chat the one on the screen; close: leave it (it is gone);
     *   seen: the answer, before it is kept (mark it read)
     */
    read(o) {
      const me = id(o.action, o.key);
      // opened again while the answer is on its way: `stale` stays, and the drawing after the answer asks again
      if (reading.has(me) || (o.store.has(o.key) && !stale.has(me))) return;
      reading.add(me);
      stale.delete(me);
      const gone = () => {
        reading.delete(me);
        o.store.delete(o.key);
        if (!o.open()) return; // another chat is on the screen by now: it stays
        o.close();
        o.refresh();
      };
      invoke(o.action, o.query)
        .then((r) => {
          if (!r || !r.ok) return gone();
          reading.delete(me);
          const had = JSON.stringify(o.store.get(o.key));
          o.seen(r);
          o.store.set(o.key, r);
          if (o.open() && (stale.has(me) || had !== JSON.stringify(r))) o.refresh();
        })
        .catch(gone);
    },
  };
}

module.exports = { chatReader };
// in the game window the files of a plugin share its ctx (there is no require there): ui.js finds this module there
// @ts-ignore
if (typeof ctx === "object" && ctx) ctx.socialReader = module.exports;
