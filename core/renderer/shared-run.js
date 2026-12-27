"use strict";

/**
 * One run at a time, and at most one waiting. Whoever asks while a run is under way gets the one after it: the running
 * one may have begun before their change, the next one has it for sure, and everybody who waits shares it.
 * @returns {(run: () => Promise<any> | any) => Promise<any>}
 */
function sharedRun() {
  /** @type {Promise<any> | null} */
  let now = null;
  /** @type {Promise<any> | null} */
  let next = null;
  let begun = false;
  const start = (/** @type {() => any} */ run) => {
    begun = false;
    const mine = Promise.resolve().then(() => ((begun = true), run()));
    const done = mine.finally(() => {
      if (now === done) now = null;
    });
    now = done;
    return done;
  };
  return (run) => {
    if (!now) return start(run);
    if (!begun) return now; // asked in the same breath: the run has everything
    if (!next) {
      const wait = now.then(() => {}, () => {}); // (one that failed does not take the next with it)
      const mine = wait.then(() => {
        next = null;
        return start(run);
      });
      next = mine;
    }
    return next;
  };
}

module.exports = { sharedRun };
