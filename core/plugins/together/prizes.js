// @ts-check
"use strict";

/**
 * Prize money in a career together. An event ends on the host's hub, and the game pays its share only to "the user"
 * there: a friend of the same club got nothing, and their event showed the host's share as theirs. So the host writes
 * down what every friend is owed, in the book that travels with the world (club.js), and the friend's own hub pays
 * each entry out once: it alone keeps their wallet. What a friend's hub would pay by itself does not count (day
 * by day it lives through the same events), so nothing is paid twice.
 *
 * Pure. An entry: { id, pid, name, amount, place?, ev?, date }.
 */

const KEPT = 300;

/** the host: this friend is owed that; false when it is written down already or nothing @param {any} book @param {any} x */
function owe(book, x) {
  const amount = Math.round(Number(x.amount) || 0);
  if (!book || !(amount > 0) || !x.id || !Number.isFinite(Number(x.pid))) return false;
  const list = (book.prizes = Array.isArray(book.prizes) ? book.prizes : []);
  const id = `${x.id}|${Number(x.pid)}`;
  if (list.some((/** @type {any} */ y) => y && y.id === id)) return false;
  list.push({ id, pid: Number(x.pid), name: String(x.name || "").slice(0, 80), amount, date: x.date || null, ...(x.place ? { place: Number(x.place) } : null), ...(x.ev != null ? { ev: x.ev } : null) });
  if (list.length > KEPT) list.splice(0, list.length - KEPT);
  return true;
}

/**
/** what the book holds of somebody who joins now: from before their time here, so it counts as paid @param {any} book @param {number} pid */
const before = (book, pid) => ((book && book.prizes) || []).filter((/** @type {any} */ x) => x && Number(x.pid) === Number(pid)).map((/** @type {any} */ x) => x.id);

/**
 * The friend: what is still to be paid out to them, and the marks for next time. box: their own store ({ prizes: ids,
 * written when they joined: before }). Without the list they were here before their hub knew of prize money: all of
 * it is still to come.
 * @param {any} book @param {number} pid @param {any} box
 * @returns {any[]} the entries to pay now
 */
function collect(book, pid, box) {
  const list = ((book && book.prizes) || []).filter((/** @type {any} */ x) => x && Number(x.pid) === Number(pid) && Number(x.amount) > 0);
  const had = new Set(Array.isArray(box.prizes) ? box.prizes : []);
  const due = list.filter((/** @type {any} */ x) => !had.has(x.id));
  if (due.length || !Array.isArray(box.prizes)) box.prizes = [...had, ...due.map((/** @type {any} */ x) => x.id)].slice(-2 * KEPT);
  return due;
}

/** a member's events say what they got themselves, never the host's share @param {any} state @param {any} book @param {number} pid */
function shares(state, book, pid) {
  for (const x of (book && book.prizes) || []) {
    if (!x || x.ev == null || Number(x.pid) !== Number(pid)) continue;
    const e = (state.events || []).find((/** @type {any} */ y) => y && y.id === x.ev);
    if (e) e.myShare = x.amount;
  }
}

module.exports = { owe, before, collect, shares, KEPT };
