"use strict";

/**
 * Optional AI writer for Y posts (main process). The system decides what a post is about (situation, tone,
 * author, facts); the AI only finds the words. Any error, timeout, empty or too long answer = null, and the
 * text engine's text stays. The API key is only put into the request header and never into a log or an error.
 */

const MAX_CHARS = 200;
const TIMEOUT_MS = 6000;

/** never let these through (a safety net on top of the instructions) */
const BLOCK = [
  "fuck", "cunt", "retard", "nigg", "fag", "whore", "slut", "rape", "kys", "kill yourself", "hitler", "nazi",
  "hure", "fotze", "schwuchtel", "spast", "behindert", "missgeburt", "as an ai", "language model", "http://", "https://",
];

/** the settings as a config, or null when the writer is off or incomplete */
function config(get) {
  const provider = get("aiProvider");
  if (provider !== "ollama" && provider !== "openai") return null;
  const url = String(get("aiUrl") || "").trim().replace(/\/+$/, "");
  const model = String(get("aiModel") || "").trim();
  const key = String(get("aiKey") || "").trim();
  if (!url || !model) return null;
  if (provider === "openai" && !/^https?:\/\//.test(url)) return null;
  return { provider, url, model, key };
}

function instructions(lang) {
  return [
    "You write one short post for Y, the social network of a fictional Rocket League esports world.",
    "Write only the post text: one line, at most 180 characters, no quotes, no hashtags, no links.",
    `Language: ${lang === "de" ? "German (Swiss spelling: always 'ss', never the sharp s)" : "English"}. Casual esports-Twitter style.`,
    "Keep it PG-13: trash talk about the game is fine. Never slurs, never insults about looks, origin, gender, religion, health or family.",
    "Never mention real-world people, teams, brands or events. Only use the names and facts you are given.",
    "Follow the given situation, tone and personality exactly. If 'mustInclude' is given, the post must contain it.",
  ].join(" ");
}

/**
 * The HTTP request for a provider. Pure, for tests.
 * @param {{ provider: string, url: string, model: string, key?: string }} cfg
 * @param {any} context compact facts: { situation, tone, personality, relation, facts, mustInclude }
 */
function buildRequest(cfg, context, lang) {
  const messages = [
    { role: "system", content: instructions(lang) },
    { role: "user", content: JSON.stringify(context) },
  ];
  if (cfg.provider === "ollama") {
    return {
      url: `${cfg.url}/api/chat`,
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: cfg.model, messages, stream: false, options: { temperature: 0.9, num_predict: 90 } }),
      },
    };
  }
  const headers = { "Content-Type": "application/json" };
  if (cfg.key) headers.Authorization = `Bearer ${cfg.key}`;
  return {
    url: `${cfg.url}/chat/completions`,
    init: { method: "POST", headers, body: JSON.stringify({ model: cfg.model, messages, max_tokens: 90, temperature: 0.9 }) },
  };
}

/** the text out of a provider's answer */
function parseResponse(provider, json) {
  if (!json || typeof json !== "object") return null;
  if (provider === "ollama") return json.message && typeof json.message.content === "string" ? json.message.content : typeof json.response === "string" ? json.response : null;
  const c = Array.isArray(json.choices) && json.choices[0];
  return c && c.message && typeof c.message.content === "string" ? c.message.content : null;
}

/** a usable post or null */
function clean(text, mustInclude, lang) {
  if (typeof text !== "string") return null;
  let t = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  t = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[0] || "";
  t = t.replace(/^["'“”„«»]+|["'“”„«»]+$/g, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > MAX_CHARS) return null;
  const low = t.toLowerCase();
  if (BLOCK.some((w) => low.includes(w))) return null;
  if ((t.match(/#/g) || []).length > 1) return null;
  if (lang === "de") t = t.replace(/ß/g, "ss");
  if (mustInclude && !low.includes(String(mustInclude).toLowerCase())) {
    t = `${mustInclude} ${t}`;
    if (t.length > MAX_CHARS) return null;
  }
  return t;
}

/**
 * A writer with a small queue: at most two requests at a time, a few waiting, the oldest dropped.
 * @param {{ fetch?: Function, log?: any, timeoutMs?: number }} deps
 */
function createWriter(deps = {}) {
  const doFetch = deps.fetch || (typeof fetch === "function" ? fetch : null);
  const timeoutMs = deps.timeoutMs || TIMEOUT_MS;
  const log = deps.log || { debug() {}, warn() {} };
  let running = 0;
  const waiting = [];
  let failures = 0;
  let pausedUntil = 0;

  async function once(cfg, context, lang) {
    if (!doFetch) return null;
    if (Date.now() < pausedUntil) return null;
    const req = buildRequest(cfg, context, lang);
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    let timer = null;
    try {
      const res = await Promise.race([
        doFetch(req.url, { ...req.init, signal: ctrl ? ctrl.signal : undefined }),
        new Promise((_, rej) => {
          timer = setTimeout(() => {
            if (ctrl) ctrl.abort();
            rej(new Error("timeout"));
          }, timeoutMs);
        }),
      ]);
      if (!res || !res.ok) throw new Error("status " + (res ? res.status : "?"));
      const json = await res.json();
      const text = clean(parseResponse(cfg.provider, json), context.mustInclude, lang);
      if (!text) throw new Error("unusable answer");
      failures = 0;
      return text;
    } catch (e) {
      failures++;
      // after a few failures in a row (writer not running, wrong address) stop asking for a while
      if (failures >= 3) pausedUntil = Date.now() + 5 * 60 * 1000;
      // the error text only: never the request (it can carry the key)
      log.debug(`ai writer: ${cfg.provider} ${e && e.message ? String(e.message).slice(0, 80) : "failed"}`);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function pump() {
    while (running < 2 && waiting.length) {
      const job = waiting.shift();
      running++;
      once(job.cfg, job.context, job.lang)
        .then(job.resolve, () => job.resolve(null))
        .finally(() => {
          running--;
          pump();
        });
    }
  }

  return {
    /** @returns {Promise<string|null>} never rejects */
    write(cfg, context, lang) {
      if (!cfg) return Promise.resolve(null);
      return new Promise((resolve) => {
        waiting.push({ cfg, context, lang, resolve });
        while (waiting.length > 4) waiting.shift().resolve(null);
        pump();
      });
    },
    get busy() {
      return running + waiting.length;
    },
  };
}

module.exports = { config, buildRequest, parseResponse, clean, createWriter, instructions, MAX_CHARS, TIMEOUT_MS };
