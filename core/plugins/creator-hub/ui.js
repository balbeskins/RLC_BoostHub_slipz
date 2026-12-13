"use strict";

/**
 * Creator hub (window): Career › Socials, the Social Hub. It takes the place of the game's own Socials tab
 * (`replaces: "hub.socials"`): the game's Y window still opens from here (its card, "Create post").
 *
 *   left   the channel switch Y · YouTube · Twitch (L1/R1), the main action of the channel, its cards
 *   right  the profile card (your three channels) and "All channels" (players, clubs, creators by reach)
 *
 * Every block is a card that opens big (a sub-page, or the game's Y). The numbers come from the main part
 * (action "view"); nothing here writes the save.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const kit = ctx.ui.kit;
  const t = (de, en, vars) => ctx.t({ de, en }, vars);
  const L = (de, en) => ({ de, en });
  const TAB = "creator-hub.hub";

  const PLATFORMS = [
    { id: "y", name: "Y", mark: "Y" },
    { id: "youtube", name: "YouTube", mark: "▶" },
    { id: "twitch", name: "Twitch", mark: "●" },
  ];
  const RANKS = [
    { id: "players", title: L("Spieler", "Players") },
    { id: "clubs", title: L("Clubs", "Clubs") },
    { id: "creators", title: L("Creator", "Creators") },
  ];

  let platform = "y";
  let rankKind = "players";
  let cache = null;
  /**
   * Are you live? The page's own view knows it right after "Go live" / "End stream"; the snapshot (what the header
   * reads) only with the game's next redraw. So the view's answer counts until the snapshot moves on (a new day
   * ended the stream): then the snapshot knows better.
   */
  let liveSeen = { sig: undefined, live: null };
  const snapLive = () => {
    const snap = typeof ctx.snapshot === "function" ? ctx.snapshot() : null;
    return (snap && snap.live) || null;
  };
  const liveNow = () => (liveSeen.sig === undefined || (snapLive() ? 1 : 0) !== liveSeen.sig ? snapLive() : liveSeen.live);
  function setCache(v) {
    cache = v;
    const was = JSON.stringify(liveNow());
    const l = v && v.twitch && v.twitch.live;
    liveSeen = { sig: snapLive() ? 1 : 0, live: l ? { title: l.title, viewers: Math.round(Number(l.viewers) || 0) } : null };
    if (JSON.stringify(liveNow()) !== was) {
      if (typeof ctx.ui.update === "function") ctx.ui.update();
      // and a fresh snapshot, so every other screen knows it too (the header reads it after this page is gone)
      if (ctx.game && typeof ctx.game.refresh === "function") Promise.resolve(ctx.game.refresh()).catch(() => {});
    }
  }
  let host = null;

  // ------------------------------------------------------------------ what is new on each platform

  // Y: mentions and followers y-social reports (until you open Y); YouTube and Twitch: the count of the main
  // process (views milestones, payouts, stream summaries), kept in the career until you look at the platform
  let yNews = 0;
  const cleared = {};
  function newsCount(id) {
    if (id === "y") return yNews;
    const snap = typeof ctx.snapshot === "function" ? ctx.snapshot() : null;
    const fromSnap = Number(snap && snap.news && snap.news[id]) || 0;
    const fromView = Number(cache && cache.news && cache.news[id]) || 0;
    const n = Math.max(fromSnap, fromView);
    if (!n) delete cleared[id];
    return n && !(cleared[id] >= n) ? n : 0;
  }
  const newsTotal = () => PLATFORMS.reduce((a, p) => a + newsCount(p.id), 0);
  function markSeen(id) {
    if (id === "y") {
      if (!yNews) return;
      yNews = 0;
    } else {
      const n = newsCount(id);
      if (!n) return;
      cleared[id] = n;
      if (cache && cache.news) cache.news[id] = 0;
      ctx.invoke("seen", { platform: id }).catch(() => {});
    }
    if (typeof ctx.ui.update === "function") ctx.ui.update();
  }
  ctx.events.on("y-social:news", (e) => {
    yNews = Math.min(99, yNews + Math.max(1, Number(e && e.count) || 1));
    if (typeof ctx.ui.update === "function") ctx.ui.update();
    // the Social Hub open on Y: the marker shows at once
    if (host && host.isConnected && !nav.depth) redraw();
  });
  ctx.events.on("y-social:seen", () => {
    if (!yNews) return;
    yNews = 0;
    if (typeof ctx.ui.update === "function") ctx.ui.update();
  });
  /** the marker on a platform switch: a red count */
  const newsDot = (id) => {
    const n = newsCount(id);
    return n ? h("span", { class: "shb-news", title: t("{n} neu", "{n} new", { n }) }, n > 9 ? "9+" : String(n)) : null;
  };

  // ------------------------------------------------------------------ helpers

  const ensureFocus = () => ctx.focus && typeof ctx.focus.ensure === "function" && ctx.focus.ensure();

  const enabled = () => {
    try {
      return ctx.settings.get("replaceSocials") !== false;
    } catch (e) {
      return true;
    }
  };
  const inCareer = () => {
    const s = ctx.game.snapshot();
    return !!(s && s.career);
  };

  /** 35000 -> "35K", 1234567 -> "1.2M" (the same as model.compact) */
  function compact(n) {
    const v = Math.round(Number(n) || 0);
    const abs = Math.abs(v);
    const cut = (x, unit) => (x >= 100 ? String(Math.round(x)) : (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "")) + unit;
    if (abs >= 1e9) return cut(v / 1e9, "B");
    if (abs >= 1e6) return cut(v / 1e6, "M");
    if (abs >= 1e3) return cut(v / 1e3, "K");
    return String(v);
  }
  const initials = (name) =>
    String(name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "?";

  /** a face: the game's photo of a player, a club's logo, else the initials */
  function face(r, cls) {
    const box = h("span", { class: ["shb-face", cls] });
    let html = "";
    if (r && r.kind === "player" && r.id != null) {
      const f = ctx.game.get("xAvatarHtml") || ctx.game.get("accountFaceHtml");
      try {
        html = typeof f === "function" ? String(f({ kind: "player", id: r.id, name: r.name, handle: r.handle || "", key: "p" + r.id }, "shb-face-in") || "") : "";
      } catch (e) {
        html = "";
      }
    } else if (r && (r.kind === "club" || r.logo) && r.logo) {
      const ls = ctx.game.get("logoSrc");
      let src = "";
      try {
        src = typeof ls === "function" ? String(ls(r.logo) || "") : "";
      } catch (e) {
        src = "";
      }
      if (src) box.append(h("img", { src, alt: "" }));
    }
    if (html) box.innerHTML = html;
    if (!box.firstChild) box.append(h("span", { class: "shb-initials" }, initials(r && r.name)));
    return box;
  }
  const check = (on) => (on ? h("span", { class: "shb-check", title: t("Verifiziert", "Verified") }, "✔") : null);
  const mark = (id) => h("span", { class: ["shb-mark", `shb-${id}`] }, (PLATFORMS.find((p) => p.id === id) || {}).mark || "");

  function ago(date) {
    if (!date || !cache || !cache.date) return "";
    const d = Math.round((Date.parse(cache.date) - Date.parse(date)) / 86400000);
    if (!(d >= 0)) return "";
    if (d === 0) return t("heute", "today");
    if (d === 1) return t("gestern", "yesterday");
    return t("vor {n} T.", "{n}d ago", { n: d });
  }

  // ------------------------------------------------------------------ the game's Y (through y-social when it runs)

  const ySocial = () => typeof window !== "undefined" && !!(window.RLC && window.RLC.plugins && window.RLC.plugins.has("y-social"));
  function openY(compose) {
    if (ySocial()) ctx.events.emit("y-social:open", { where: !compose && yNews ? "notifications" : "home", compose: !!compose });
    else ctx.ui.select("hub.socials");
  }

  // ------------------------------------------------------------------ data

  async function load(params) {
    try {
      const v = await ctx.invoke("view", params || { limit: 5 });
      return v && v.ok ? v : null;
    } catch (e) {
      ctx.log.warn("social hub view failed:", e);
      return null;
    }
  }

  // ------------------------------------------------------------------ the home view

  function switchPlatform(step) {
    const i = PLATFORMS.findIndex((p) => p.id === platform);
    platform = PLATFORMS[(i + step + PLATFORMS.length) % PLATFORMS.length].id;
    if (platform !== "y") markSeen(platform);
    redraw();
  }
  function choosePlatform(id) {
    platform = id;
    if (platform !== "y") markSeen(platform);
    redraw();
  }
  function redraw() {
    if (host && host.isConnected && cache && !nav.depth) {
      ctx.dom.keepFocus(host, () => {
        host.textContent = "";
        home(host);
      });
      hints();
    }
  }

  /** the main action of the channel: post on Y, a video on YouTube, a stream on Twitch */
  function mainAction() {
    if (platform === "y") return { label: L("Beitrag erstellen", "Create post"), run: () => openY(true), ready: true };
    if (platform === "youtube") return { label: L("Video hochladen", "Upload video"), run: () => nav.open("upload", {}), ready: true };
    if (cache && cache.twitch && cache.twitch.live) return { label: L("Zum Stream", "To the stream"), run: () => nav.open("stream", {}), ready: true };
    return { label: L("Stream starten", "Start stream"), run: () => nav.open("golive", {}), ready: true };
  }

  function home(el) {
    const v = cache;
    if (!v) {
      el.append(kit.card({ body: h("div", { class: "shb-note" }, t("Lädt …", "Loading …")) }));
      return;
    }
    const act = mainAction();
    const switcher = h(
      "div",
      { class: "shb-switch", role: "tablist" },
      PLATFORMS.map((p) =>
        h(
          "button",
          {
            class: ["shb-switch-btn", `shb-${p.id}`, p.id === platform && "active"],
            role: "tab",
            "aria-selected": String(p.id === platform),
            "data-focus-key": `${TAB}/switch/${p.id}`,
            onclick: () => choosePlatform(p.id),
          },
          mark(p.id),
          p.name,
          newsDot(p.id)
        )
      )
    );
    const top = h(
      "div",
      { class: "shb-top" },
      switcher,
      kit.button(act.label, { kind: "gold", icon: platform === "y" ? "chat" : platform === "youtube" ? "play" : "pulse", key: `${TAB}/main`, onClick: act.run, className: act.ready ? "" : "shb-soon" })
    );
    el.append(
      h(
        "div",
        { class: ["shb-root", `shb-on-${platform}`] },
        h("div", { class: "shb-main" }, top, platform === "y" ? yCards(v) : platform === "youtube" ? youtubeCards(v) : twitchCards(v)),
        h("div", { class: "shb-side" }, profileCard(v), prCard(v), rankingCard(v))
      )
    );
  }

  // ---- Y

  function yCards(v) {
    const posts = v.y.feed.slice(0, 6);
    const channel = channelCard({
      id: "y",
      title: L("Dein Y", "Your Y"),
      stats: [
        { label: L("Follower", "Followers"), value: compact(v.y.followers) },
        { label: L("Beiträge", "Posts"), value: compact(v.y.posts) },
      ],
      hint: L("Öffnen: Für dich, Mitteilungen, Profil", "Open: For you, notifications, profile"),
      onClick: () => openY(false),
    });
    const feed = posts.length
      ? h(
          "div",
          { class: "shb-feed" },
          posts.map((p) =>
            h(
              "button",
              { class: ["shb-post", p.mine && "mine"], "data-focus-key": `${TAB}/post/${p.id}`, onclick: () => openY(false) },
              h(
                "div",
                { class: "shb-post-head" },
                face(p.kind === "club" ? { kind: "club", name: p.name, logo: p.logo } : { kind: p.authorId != null && p.authorId >= 0 ? "player" : "fan", id: p.authorId, name: p.name, handle: p.handle }, "sm"),
                h("b", null, p.name),
                check(p.verified),
                h("span", { class: "shb-dim" }, `@${p.handle}`),
                h("span", { class: "shb-dim shb-right" }, ago(p.date))
              ),
              h("div", { class: "shb-post-text" }, p.text),
              h(
                "div",
                { class: "shb-post-foot" },
                h("span", null, "💬 ", compact(p.replies)),
                h("span", null, "⟲ ", compact(p.reposts)),
                h("span", null, "♥ ", compact(p.likes)),
                h("span", null, "👁 ", compact(p.views))
              )
            )
          )
        )
      : kit.card({ body: h("div", { class: "shb-note" }, t("Noch keine Beiträge.", "No posts yet.")) });
    return [channel, kit.title(L("Neu auf Y", "New on Y")), feed];
  }

  // ---- YouTube and Twitch (their own content comes with the next steps)

  function youtubeCards(v) {
    return [
      channelCard({
        id: "youtube",
        title: L("Dein Kanal", "Your channel"),
        stats: [
          { label: L("Abonnenten", "Subscribers"), value: compact(v.youtube.subs) },
          { label: L("Aufrufe", "Views"), value: compact(v.youtube.views) },
          { label: L("Videos", "Videos"), value: compact(v.youtube.videos) },
          { label: L("Verdient", "Earned"), value: dollars(v.youtube.earned), sub: v.youtube.unpaid ? t("+{n} diesen Monat", "+{n} this month", { n: dollars(v.youtube.unpaid) }) : null },
        ],
        hint: L("Videos: deine letzten Spiele, Titel, Tutorials", "Videos: your latest games, titles, tutorials"),
        onClick: () => nav.open("channel", { id: "youtube" }),
      }),
      videosCard(v, 6),
      topCard(v, "youtube", L("Grösste Kanäle", "Biggest channels")),
    ];
  }

  // ---- videos: thumbnails (a rectangle, your face in the middle, the title on it)

  const dollars = (n) => "$" + compact(n);
  const meFace = (v, cls) => face(v.me.kind === "club" ? { kind: "club", name: v.me.name, logo: v.me.logo } : { kind: "player", id: v.me.id, name: v.me.name, handle: v.me.handle }, cls);

  function thumb(v, video, big) {
    return h(
      "div",
      { class: ["shb-thumb", `shb-cat-${video.cat || "gameplay"}`, big && "big"] },
      h("div", { class: "shb-thumb-glow" }),
      meFace(v, "xl"),
      h("div", { class: "shb-thumb-title" }, video.title || ""),
      video.duration ? h("span", { class: "shb-thumb-time" }, video.duration) : null,
      video.fresh ? h("span", { class: "shb-thumb-new" }, t("NEU", "NEW")) : null
    );
  }
  function videoTile(v, video) {
    return h(
      "button",
      { class: "shb-vid", "data-focus-key": `${TAB}/video/${video.id}`, onclick: () => nav.open("video", { id: video.id }) },
      thumb(v, video),
      h("b", { class: "shb-vid-title" }, video.title),
      h("span", { class: "shb-dim" }, t("{n} Aufrufe", "{n} views", { n: compact(video.views) }), " · ", ago(video.date))
    );
  }
  function videosCard(v, limit) {
    const list = (v.youtube.list || []).slice(0, limit || 24);
    if (!list.length) {
      return kit.card({
        className: "shb-empty",
        body: [
          h("b", null, t("Noch keine Videos", "No videos yet")),
          h("span", { class: "shb-dim" }, t("Lade dein erstes Video hoch: deine letzten Games, ein Tutorial oder dein eigenes.", "Upload your first video: your latest games, a tutorial or your own.")),
          kit.button(L("Video hochladen", "Upload video"), { kind: "gold", icon: "play", key: `${TAB}/upload-first`, onClick: () => nav.open("upload", {}) }),
        ],
      });
    }
    return kit.card({
      className: "shb-videos",
      body: [
        h(
          "div",
          { class: "shb-ranking-head" },
          h("h3", null, t("Deine Videos", "Your videos")),
          limit && (v.youtube.list || []).length > limit ? kit.button(L("Alle anzeigen", "Show all"), { small: true, key: `${TAB}/videos/all`, onClick: () => nav.open("channel", { id: "youtube" }) }) : null
        ),
        h("div", { class: "shb-vids" }, list.map((x) => videoTile(v, x))),
      ],
    });
  }
  function twitchCards(v) {
    const tw = v.twitch;
    return [
      channelCard({
        id: "twitch",
        title: L("Dein Kanal", "Your channel"),
        stats: [
          { label: L("Follower", "Followers"), value: compact(tw.followers) },
          { label: L("Abos", "Subs"), value: compact(tw.subs) },
          { label: L("Streams", "Streams"), value: compact(tw.streams) },
          { label: L("Verdient", "Earned"), value: dollars(tw.earned), sub: tw.unpaid ? t("+{n} diesen Monat", "+{n} this month", { n: dollars(tw.unpaid) }) : null },
        ],
        hint: L("Live gehen: Chat und Zuschauer während deiner Spiele", "Go live: chat and viewers during your games"),
        onClick: () => nav.open("channel", { id: "twitch" }),
      }),
      tw.live ? liveCard(v) : streamsCard(v, 4),
      topCard(v, "twitch", L("Grösste Streamer", "Biggest streamers")),
    ];
  }

  // ---- Twitch: the stream picture, the live card, past streams

  function stage(v, live, big) {
    return h(
      "div",
      { class: ["shb-stage", big && "big"] },
      h("div", { class: "shb-stage-arena" }),
      meFace(v, "xl"),
      live
        ? h("span", { class: "shb-live-badge" }, h("i", null), "LIVE")
        : h("span", { class: "shb-live-badge off" }, t("OFFLINE", "OFFLINE")),
      live ? h("span", { class: "shb-stage-viewers", "data-live": "viewers" }, "👁 ", compact(live.viewers)) : null,
      live && live.games ? h("span", { class: "shb-stage-score" }, t("{n} Spiele · {w} Siege", "{n} games · {w} wins", { n: live.games, w: live.wins })) : null
    );
  }
  function liveCard(v) {
    const live = v.twitch.live;
    return kit.card({
      className: "shb-livecard",
      key: `${TAB}/livecard`,
      onClick: () => nav.open("stream", {}),
      body: [stage(v, live), h("div", { class: "shb-livecard-text" }, h("b", null, live.title), h("span", { class: "shb-dim" }, t("{n} Zuschauer · +{f} Follower · +{s} Abos", "{n} viewers · +{f} followers · +{s} subs", { n: compact(live.viewers), f: live.follows, s: live.subs })))],
    });
  }
  function streamRow(x) {
    return h(
      "div",
      { class: "shb-stream-row" },
      h("div", { class: "shb-rank-name" }, h("b", null, x.title), h("span", { class: "shb-dim" }, ago(x.date), " · ", t("{n} Spiele, {w} Siege", "{n} games, {w} wins", { n: x.games, w: x.wins }), x.raided ? ` · ${t("Raid zu {n}", "raided {n}", { n: x.raided.name })}` : "")),
      h("span", { class: "shb-dim" }, t("Spitze {n}", "peak {n}", { n: compact(x.peak) })),
      h("b", { class: "num" }, "+" + compact(x.follows))
    );
  }
  function streamsCard(v, limit) {
    const list = (v.twitch.last || []).slice(0, limit || 10);
    if (!list.length) {
      return kit.card({
        className: "shb-empty",
        body: [
          h("b", null, t("Noch keine Streams", "No streams yet")),
          h("span", { class: "shb-dim" }, t("Geh live, bevor du spielst: der Chat schaut deine Spiele mit und reagiert auf jedes Tor.", "Go live before you play: the chat watches your games and reacts to every goal.")),
          kit.button(L("Stream starten", "Start stream"), { kind: "gold", icon: "pulse", key: `${TAB}/golive-first`, onClick: () => nav.open("golive", {}) }),
        ],
      });
    }
    return kit.card({ className: "shb-list", title: L("Letzte Streams", "Last streams"), body: list.map(streamRow) });
  }

  function channelCard(def) {
    return kit.card({
      className: `shb-channel shb-${def.id}`,
      key: `${TAB}/channel/${def.id}`,
      onClick: def.onClick,
      body: [
        h("div", { class: "shb-channel-head" }, mark(def.id), h("h3", null, ctx.t(def.title)), h("span", { class: "shb-dim shb-right" }, ctx.t(def.hint))),
        kit.stats(def.stats),
      ],
    });
  }

  function topCard(v, id, title) {
    const rows = (v.top && v.top[id]) || [];
    return kit.card({
      title,
      className: "shb-list",
      body: rows.length
        ? rows.map((r) => rankRow(r, id))
        : h("div", { class: "shb-note" }, t("Noch niemand auf dieser Plattform.", "Nobody on this platform yet.")),
    });
  }

  // ---- the profile card

  function profileCard(v) {
    const me = v.me;
    const onY = platform === "y";
    return kit.card({
      className: "shb-profile",
      key: `${TAB}/profile`,
      onClick: () => (onY ? openY(false) : nav.open("channel", { id: platform })),
      body: [
        h("div", { class: ["shb-banner", `shb-${platform}`] }),
        h(
          "div",
          { class: "shb-profile-id" },
          face(me.kind === "club" ? { kind: "club", name: me.name, logo: me.logo } : { kind: "player", id: me.id, name: me.name, handle: me.handle }, "lg"),
          h("div", { class: "shb-profile-name" }, h("b", null, me.name, check(me.verified)), h("span", { class: "shb-dim" }, `@${me.handle}`), me.club && me.kind === "player" ? h("span", { class: "shb-dim" }, me.club) : null)
        ),
        h(
          "div",
          { class: "shb-reach" },
          reachCell("y", me.reach.y, L("Follower", "Followers")),
          reachCell("youtube", me.reach.youtube, L("Abonnenten", "Subscribers")),
          reachCell("twitch", me.reach.twitch, L("Follower", "Followers"))
        ),
      ],
    });
  }
  function reachCell(id, n, label) {
    return h("div", { class: ["shb-reach-cell", id === platform && "active"] }, h("span", { class: "shb-reach-top" }, mark(id), (PLATFORMS.find((p) => p.id === id) || {}).name), h("b", { class: "num" }, compact(n)), h("small", null, ctx.t(label)));
  }

  // ---- All channels

  function rankRow(r, by) {
    const sub = r.kind === "player" ? r.team || t("Ohne Team", "Free agent") : r.kind === "creator" ? `@${r.handle || ""}` : t("Club", "Club");
    return h(
      "div",
      { class: ["shb-rank", r.me && "me"] },
      h("span", { class: "shb-rank-n num" }, String(r.rank)),
      face(r, "sm"),
      h("div", { class: "shb-rank-name" }, h("b", null, r.name, check(r.verified)), h("span", { class: "shb-dim" }, sub)),
      by && by !== "total" ? mark(by) : null,
      h("b", { class: "shb-rank-num num" }, compact(by && by !== "total" ? r.reach[by] : r.total))
    );
  }

  // ---- the social media manager: a small card beside, a page of his own

  const TIER_NAMES = ["I", "II", "III"];
  function prCard(v) {
    const pr = v.pr;
    if (!pr) return null;
    const who = pr.who;
    return kit.card({
      className: "shb-pr",
      key: `${TAB}/pr`,
      onClick: () => nav.open("pr", {}),
      body: [
        h("div", { class: "shb-pr-head" }, h("h3", null, t("Social-Media-Manager", "Social media manager")), who ? h("span", { class: "shb-pr-tier" }, TIER_NAMES[who.tier - 1]) : null),
        who
          ? h("div", { class: "shb-pr-who" }, h("b", null, who.name), h("span", { class: "shb-dim" }, pr.log[0] ? t("Zuletzt: {x}", "Last: {x}", { x: pr.log[0].text }) : t("Postet für dich, sobald etwas passiert.", "Posts for you once something happens.")))
          : h("span", { class: "shb-dim" }, v.career === "manager" ? t("Keiner im Staff. Er postet für den Club und lässt die Kanäle wachsen.", "None on the staff. He posts for the club and grows the channels.") : t("Keiner angestellt. Er postet für dich und lässt deine Kanäle wachsen.", "Nobody hired. He posts for you and grows your channels.")),
      ],
    });
  }

  function bigPr(body) {
    const v = cache;
    if (!v || !v.pr) return;
    const pr = v.pr;
    const who = pr.who;
    const box = h("div", { class: "shb-big shb-prpage" });
    body.append(box);
    async function act(name, payload, ok) {
      const r = await ctx.invoke(name, payload);
      if (!r || !r.ok) {
        ctx.ui.toast((r && r.error) || t("Das hat nicht geklappt.", "That did not work."), "error");
        return;
      }
      if (ok) ctx.ui.toast(ok);
      reloadGame();
      const fresh = await load();
      if (fresh) setCache(fresh);
      ctx.ui.update();
      ctx.dom.keepFocus(body, () => {
        body.textContent = "";
        bigPr(body);
      });
    }
    const tierText = (e) =>
      [
        t("Postet Ergebnisse, Titel, MVPs und Meilensteine", "Posts results, titles, MVPs and milestones"),
        t("Kanäle wachsen {n} % schneller", "Channels grow {n} % faster", { n: Math.round(e.reach * 100) }),
        e.announce ? t("kündigt Videos und Streams an (mehr Aufrufe und Zuschauer)", "announces videos and streams (more views and viewers)") : null,
        e.calm ? t("beruhigt die Fans nach Niederlagen", "calms the fans after defeats") : null,
      ].filter(Boolean);

    if (who) {
      box.append(
        kit.card({
          title: `${who.name} · ${t("Stufe", "Tier")} ${TIER_NAMES[who.tier - 1]}`,
          body: [
            h("ul", { class: "shb-pr-list" }, tierText({ reach: who.reach, announce: who.tier >= 2, calm: who.tier >= 3 }).map((x) => h("li", null, x))),
            who.kind === "own" ? h("p", { class: "shb-dim" }, t("Kostet {n} pro Monat, vom Konto am Monatsanfang.", "Costs {n} a month, from your wallet at the start of a month.", { n: dollars(who.fee) })) : h("p", { class: "shb-dim" }, t("Ein Mitglied deines Staffs; Lohn und Stufe verwaltest du im Staff.", "A member of your staff; wage and tier are managed in the staff.")),
            who.kind === "own" ? kit.button(L("Entlassen", "Let go"), { small: true, key: `${TAB}/pr-fire`, onClick: () => void act("pr.fire", {}, t("{n} postet nicht mehr für dich.", "{n} no longer posts for you.", { n: who.name })) }) : null,
          ],
        })
      );
    } else if (v.career === "manager") {
      box.append(
        kit.card({
          title: L("Kein Social-Media-Manager", "No social media manager"),
          body: [
            h("p", { class: "shb-dim" }, t("Stell im Staff einen Social-Media-Manager an. Er postet für den Club auf Y und lässt YouTube und Twitch des Clubs wachsen.", "Hire a social media manager in the staff. He posts for the club on Y and grows the club's YouTube and Twitch.")),
            pr.staff ? kit.button(L("Zum Staff", "To the staff"), { kind: "gold", key: `${TAB}/to-staff`, onClick: () => ctx.ui.select("staff.overview") }) : h("p", { class: "shb-dim" }, t("Dafür muss das Plugin Staff eingeschaltet sein.", "The Staff plugin needs to be on for that.")),
          ],
        })
      );
    } else {
      box.append(
        h("h3", { class: "shb-sub" }, t("Kandidaten diesen Monat", "Candidates this month")),
        h(
          "div",
          { class: "shb-pr-cands" },
          pr.candidates.map((c) =>
            kit.card({
              className: "shb-pr-cand",
              body: [
                h("div", { class: "shb-pr-head" }, h("b", null, c.name), h("span", { class: "shb-pr-tier" }, TIER_NAMES[c.tier - 1])),
                h("ul", { class: "shb-pr-list" }, tierText(c.effect).map((x) => h("li", null, x))),
                h("p", { class: "shb-dim" }, t("{f} pro Monat", "{f} a month", { f: dollars(c.fee) }), c.sign ? t(" · Handgeld {s}", " · signing fee {s}", { s: dollars(c.sign) }) : ""),
                kit.button(L("Anstellen", "Hire"), { kind: "gold", key: `${TAB}/pr-hire/${c.tier}`, onClick: () => void act("pr.hire", { tier: c.tier }, t("{n} postet jetzt für dich.", "{n} posts for you now.", { n: c.name })) }),
              ],
            })
          )
        )
      );
    }

    box.append(
      kit.card({
        title: L("Was er postet", "What he posts"),
        body: pr.kinds.map((k) =>
          h(
            "div",
            { class: ["shb-pr-kind", !k.works && "off"] },
            kit.toggle({ value: k.on, key: `${TAB}/pr-kind/${k.id}`, label: k.name, onChange: (on) => void ctx.invoke("pr.prefs", { id: k.id, on }).then(() => load().then((f) => f && (cache = f))) }),
            h("span", null, k.name),
            !k.works ? h("span", { class: "shb-dim" }, t("ab Stufe {n}", "from tier {n}", { n: TIER_NAMES[k.tier - 1] })) : null
          )
        ),
      })
    );
    if (pr.log.length) {
      box.append(
        kit.card({
          className: "shb-list",
          title: L("Seine letzten Posts", "His last posts"),
          body: pr.log.map((x) => h("div", { class: "shb-stream-row" }, h("div", { class: "shb-rank-name" }, h("span", null, x.text), h("span", { class: "shb-dim" }, ago(x.date))))),
        })
      );
    }
  }

  function rankingCard(v) {
    const set = v.ranking[rankKind] || { rows: [] };
    return kit.card({
      className: "shb-list shb-ranking",
      body: [
        h("div", { class: "shb-ranking-head" }, h("h3", null, t("Alle Kanäle", "All channels")), kit.button(L("Alle anzeigen", "Show all"), { small: true, key: `${TAB}/ranking/all`, onClick: () => nav.open("ranking", { kind: rankKind }) })),
        kit.pills({
          items: RANKS,
          value: rankKind,
          key: `${TAB}/ranks`,
          onSelect: (id) => {
            rankKind = id;
            redraw();
          },
        }),
        set.rows.length ? set.rows.slice(0, 5).map((r) => rankRow(r, "total")) : h("div", { class: "shb-note" }, t("Keine Einträge.", "No entries.")),
        set.mine ? [h("div", { class: "shb-gap" }, "···"), rankRow(set.mine, "total")] : null,
      ],
    });
  }

  // ------------------------------------------------------------------ the big views (sub-pages)

  async function bigRanking(body, params) {
    let kind = params.kind || "players";
    let by = "total";
    const box = h("div", { class: "shb-big" });
    body.append(box);
    const draw = async () => {
      const v = await load({ limit: 50, by });
      if (!box.isConnected) return;
      ctx.dom.keepFocus(box, () => {
        box.textContent = "";
        if (!v) {
          box.append(kit.card({ body: h("div", { class: "shb-note" }, t("Gerade nicht verfügbar.", "Not available right now.")) }));
          return;
        }
        const set = v.ranking[kind] || { rows: [] };
        box.append(
          h(
            "div",
            { class: "shb-big-bar" },
            kit.pills({ items: RANKS, value: kind, key: `${TAB}/big/kind`, onSelect: (id) => ((kind = id), draw()) }),
            kit.pills({
              items: [{ id: "total", title: L("Gesamt", "Total") }].concat(PLATFORMS.map((p) => ({ id: p.id, title: p.name }))),
              value: by,
              key: `${TAB}/big/by`,
              onSelect: (id) => ((by = id), draw()),
            })
          ),
          kit.card({
            className: "shb-list",
            body: [
              set.rows.map((r) => rankRow(r, by)),
              set.mine ? [h("div", { class: "shb-gap" }, "···"), rankRow(set.mine, by)] : null,
              h("div", { class: "shb-note" }, t("{n} Kanäle", "{n} channels", { n: set.count })),
            ],
          })
        );
      });
      ensureFocus();
    };
    await draw();
  }

  function bigChannel(body, params) {
    const v = cache;
    const id = params.id === "twitch" ? "twitch" : "youtube";
    if (!v) return;
    const stats =
      id === "youtube"
        ? [
            { label: L("Abonnenten", "Subscribers"), value: compact(v.youtube.subs) },
            { label: L("Aufrufe", "Views"), value: compact(v.youtube.views) },
            { label: L("Videos", "Videos"), value: compact(v.youtube.videos) },
            { label: L("Verdient", "Earned"), value: dollars(v.youtube.earned) },
          ]
        : [
            { label: L("Follower", "Followers"), value: compact(v.twitch.followers) },
            { label: L("Abos", "Subs"), value: compact(v.twitch.subs) },
            { label: L("Streams", "Streams"), value: compact(v.twitch.streams) },
          ];
    body.append(
      h(
        "div",
        { class: "shb-big" },
        h("div", { class: ["shb-banner", "big", `shb-${id}`] }),
        h(
          "div",
          { class: "shb-profile-id big" },
          face(v.me.kind === "club" ? { kind: "club", name: v.me.name, logo: v.me.logo } : { kind: "player", id: v.me.id, name: v.me.name, handle: v.me.handle }, "lg"),
          h("div", { class: "shb-profile-name" }, h("b", null, v.me.name, check(v.me.verified)), h("span", { class: "shb-dim" }, `@${v.me.handle} · ${id === "youtube" ? "YouTube" : "Twitch"}`))
        ),
        kit.card({ body: kit.stats(stats) }),
        id === "youtube"
          ? videosCard(v, 0)
          : streamsCard(v, 10),
        topCard(v, id, id === "youtube" ? L("Grösste Kanäle", "Biggest channels") : L("Grösste Streamer", "Biggest streamers"))
      )
    );
  }

  // ---- upload

  async function reloadGame() {
    try {
      const api = window.hub;
      if (api && typeof api.getState === "function") ctx.game.set("S", await api.getState());
      ctx.game.render();
    } catch (e) {
      ctx.log.warn("could not refresh the game state:", e);
    }
  }

  function bigUpload(body) {
    const v = cache;
    if (!v) return;
    const yt = v.youtube;
    const form = { preset: null, pick: null, title: "", cat: "gameplay", announce: true };
    const first = (yt.presets || []).find((p) => p.ok && p.id !== "custom");
    if (first) form.preset = first.id;
    let previewTitle = "";
    let busy = false;
    const box = h("div", { class: "shb-big shb-upload" });
    body.append(box);

    const preset = () => (yt.presets || []).find((p) => p.id === form.preset) || null;
    async function preview() {
      const p = preset();
      if (!p) return;
      if (p.id === "custom") previewTitle = form.title;
      else {
        try {
          const r = await ctx.invoke("yt.preview", { preset: p.id, pick: form.pick });
          previewTitle = (r && r.ok && r.title) || "";
        } catch (e) {
          previewTitle = "";
        }
      }
      draw();
    }
    function choose(id) {
      form.preset = id;
      const p = preset();
      form.pick = p && p.options && p.options.length ? String(p.options[0].id) : null;
      void preview();
    }
    async function send() {
      if (busy) return;
      busy = true;
      try {
        const r = await ctx.invoke("yt.upload", { preset: form.preset, pick: form.pick, title: form.title, cat: form.cat, announce: form.announce });
        if (!r || !r.ok) {
          ctx.ui.toast((r && r.error) || t("Das hat nicht geklappt.", "That did not work."), "error");
          return;
        }
        ctx.ui.toast(t("Video ist online: {t}", "Video is up: {t}", { t: r.video.title }));
        const fresh = await load();
        if (fresh) setCache(fresh);
        void reloadGame();
        nav.back();
        nav.open("video", { id: r.video.id });
      } catch (e) {
        ctx.ui.toast(t("Fehler: {msg}", "Error: {msg}", { msg: e.message }), "error");
      } finally {
        busy = false;
      }
    }

    function draw() {
      if (!box.isConnected) return;
      const p = preset();
      ctx.dom.keepFocus(box, () => {
        box.textContent = "";
        if (!yt.canUpload) box.append(kit.banner(L("Heute ist schon ein Video online. Morgen kannst du das nächste hochladen.", "A video went up today already. You can upload the next one tomorrow.")));
        box.append(
          h("div", { class: "shb-ranking-head" }, h("h3", null, t("1. Was für ein Video?", "1. What kind of video?"))),
          h(
            "div",
            { class: "shb-presets" },
            (yt.presets || []).map((x) =>
              h(
                "button",
                {
                  class: ["shb-preset", x.id === form.preset && "active", !x.ok && "locked"],
                  "data-focus-key": `${TAB}/preset/${x.id}`,
                  disabled: x.ok ? null : true,
                  title: x.need || null,
                  onclick: () => x.ok && choose(x.id),
                },
                ctx.icon(x.icon || "play"),
                h("b", null, x.name),
                x.ok ? null : h("small", null, x.need)
              )
            )
          )
        );
        if (p && p.options && p.options.length) {
          box.append(
            h("div", { class: "shb-ranking-head" }, h("h3", null, p.pick === "mechanic" ? t("2. Welche Technik?", "2. Which mechanic?") : p.pick === "rival" ? t("2. Welcher Rivale?", "2. Which rival?") : t("2. Welcher Spieler?", "2. Which player?"))),
            kit.pills({ items: p.options.map((o) => ({ id: String(o.id), title: o.name })), value: form.pick, key: `${TAB}/pick`, onSelect: (id) => ((form.pick = id), void preview()) })
          );
        }
        if (p && p.id === "custom") {
          box.append(
            h("div", { class: "shb-ranking-head" }, h("h3", null, t("2. Titel und Art", "2. Title and kind"))),
            kit.input({ value: form.title, placeholder: L("Titel deines Videos", "Your video's title"), maxLength: 80, key: `${TAB}/title`, onInput: (val) => (form.title = val), onChange: () => void preview() }),
            kit.pills({
              items: [
                { id: "gameplay", title: L("Gameplay", "Gameplay") },
                { id: "tutorial", title: L("Tutorial", "Tutorial") },
                { id: "vlog", title: L("Vlog", "Vlog") },
                { id: "question", title: L("Talk", "Talk") },
              ],
              value: form.cat,
              key: `${TAB}/cat`,
              onSelect: (id) => ((form.cat = id), draw()),
            })
          );
        }
        const shown = { title: previewTitle || (p && p.id === "custom" ? form.title : ""), cat: p ? (p.id === "custom" ? form.cat : p.cat) : "gameplay", duration: "", fresh: false };
        box.append(
          h("div", { class: "shb-ranking-head" }, h("h3", null, t("Vorschau", "Preview"))),
          h(
            "div",
            { class: "shb-upload-row" },
            thumb(v, shown, true),
            h(
              "div",
              { class: "shb-upload-side" },
              h("b", { class: "shb-upload-title" }, shown.title || t("Wähle oben ein Video.", "Pick a video above.")),
              h(
                "label",
                { class: "shb-announce" },
                kit.toggle({ value: form.announce, key: `${TAB}/announce`, label: L("Auf Y ankündigen", "Announce on Y"), onChange: (on) => (form.announce = on) }),
                h("span", null, t("Auf Y ankündigen (mehr Aufrufe)", "Announce on Y (more views)"))
              ),
              h("span", { class: "shb-dim" }, t("Ein Video pro Tag. Drehen und Schneiden kosten etwas Energie.", "One video a day. Filming and editing cost a little energy.")),
              kit.button(L("Hochladen", "Upload"), { kind: "gold", icon: "play", key: `${TAB}/send`, disabled: !yt.canUpload || !p || !p.ok, onClick: () => void send() })
            )
          )
        );
      });
      ensureFocus();
    }
    draw();
    void preview();
  }

  // ---- Twitch: go live

  function bigGoLive(body) {
    const v = cache;
    if (!v) return;
    if (v.twitch.live) {
      body.append(kit.card({ body: [h("div", { class: "shb-note" }, t("Du bist schon live.", "You are live already.")), kit.button(L("Zum Stream", "To the stream"), { kind: "gold", key: `${TAB}/to-stream`, onClick: () => (nav.back(), nav.open("stream", {})) })] }));
      return;
    }
    const form = { title: "" };
    let busy = false;
    async function go() {
      if (busy) return;
      busy = true;
      try {
        const r = await ctx.invoke("tw.live", { title: form.title });
        if (!r || !r.ok) {
          ctx.ui.toast((r && r.error) || t("Das hat nicht geklappt.", "That did not work."), "error");
          return;
        }
        const fresh = await load();
        if (fresh) setCache(fresh);
        ctx.ui.update();
        nav.back();
        nav.open("stream", {});
      } finally {
        busy = false;
      }
    }
    body.append(
      h(
        "div",
        { class: "shb-big shb-upload" },
        h(
          "div",
          { class: "shb-upload-row" },
          stage(v, null, true),
          h(
            "div",
            { class: "shb-upload-side" },
            h("b", { class: "shb-upload-title" }, t("Live gehen", "Go live")),
            kit.input({ value: "", placeholder: L("Titel des Streams (leer: einer wird gewählt)", "Stream title (empty: one is picked)"), maxLength: 80, key: `${TAB}/stream-title`, onInput: (val) => (form.title = val) }),
            h(
              "span",
              { class: "shb-dim" },
              t(
                "Der Stream läuft, bis du ihn beendest, sonst bis zum Tag nach einem Spiel. Der Chat schaut jedes Spiel deines Teams und deine Ranked-Spiele mit und reagiert darauf: Tore, Rückstände, Comebacks, Verlängerung. Mehr Zuschauer, mehr Chat. Streamen kostet etwas Energie.",
                "The stream runs until you end it, else until the day after a game. The chat watches every game of your team and your ranked games and reacts: goals, deficits, comebacks, overtime. More viewers, more chat. Streaming costs a little energy."
              )
            ),
            kit.button(L("Live gehen", "Go live"), { kind: "gold", icon: "pulse", key: `${TAB}/go`, onClick: () => void go() })
          )
        )
      )
    );
  }

  // ---- Twitch: the streamer view (the picture left, the chat right)

  const NAME_COLORS = ["#ff7a7a", "#ffb35c", "#f5d76e", "#7ee07e", "#5cd6c9", "#6fb3ff", "#b18cff", "#ff8fd1"];
  const colorOf = (name) => {
    let x = 0;
    for (const ch of String(name)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
    return NAME_COLORS[x % NAME_COLORS.length];
  };
  function chatLine(l) {
    if (!l.name) return h("div", { class: ["shb-chat-line", "sys", `k-${l.kind}`] }, l.text);
    return h("div", { class: "shb-chat-line" }, h("b", { style: { color: colorOf(l.name) } }, l.name), ": ", h("span", null, l.text));
  }

  function bigStream(body) {
    const v = cache;
    if (!v) return;
    const box = h("div", { class: "shb-big" });
    body.append(box);
    let live = v.twitch.live;
    let since = 0;
    let raid = null;
    let timer = null;
    let ended = null;
    const chatBox = h("div", { class: "shb-chat-lines" });
    const stats = h("div", { class: "shb-stream-stats" });
    const picture = h("div", { class: "shb-stream-pic" });

    function drawStats() {
      if (!live) return;
      stats.textContent = "";
      stats.append(
        kit.stats([
          { label: L("Zuschauer", "Viewers"), value: compact(live.viewers) },
          { label: L("Spitze", "Peak"), value: compact(live.peak) },
          { label: L("Neue Follower", "New followers"), value: "+" + compact(live.follows) },
          { label: L("Neue Abos", "New subs"), value: "+" + compact(live.subs) },
        ])
      );
      picture.textContent = "";
      picture.append(stage(v, live, true), h("h2", { class: "shb-video-title" }, live.title));
    }
    function addLines(lines) {
      const atBottom = chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight < 40;
      for (const l of lines || []) {
        chatBox.append(chatLine(l));
        since = Math.max(since, l.id || 0);
      }
      while (chatBox.childNodes.length > 150) chatBox.removeChild(chatBox.firstChild);
      if (atBottom || !chatBox.scrollTop) chatBox.scrollTop = chatBox.scrollHeight;
    }
    async function poll() {
      if (!box.isConnected) return stop();
      try {
        const r = await ctx.invoke("tw.tick", { since });
        if (!box.isConnected) return stop();
        if (r && r.ok && r.live) {
          live = r.live;
          addLines(r.live.chat);
          drawStats();
        } else if (r && r.ok && !r.live && !ended) {
          stop();
          const fresh = await load();
          if (fresh) setCache(fresh);
          nav.back();
        }
      } catch (e) {
        ctx.log.warn("stream tick failed:", e);
      }
    }
    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
    }
    async function end() {
      const r = await ctx.invoke("tw.end", { raid });
      if (!r || !r.ok) {
        ctx.ui.toast((r && r.error) || t("Das hat nicht geklappt.", "That did not work."), "error");
        return;
      }
      stop();
      ended = r.summary;
      const fresh = await load();
      if (fresh) setCache(fresh);
      ctx.ui.update();
      drawEnded();
    }
    function drawEnded() {
      const s = ended;
      ctx.dom.keepFocus(box, () => {
        box.textContent = "";
        box.append(
          kit.card({
            title: t("Stream beendet: {t}", "Stream ended: {t}", { t: s.title }),
            body: [
              kit.stats([
                { label: L("Spiele", "Games"), value: `${s.games} (${s.wins} ${t("Siege", "wins")})` },
                { label: L("Spitze", "Peak"), value: compact(s.peak) },
                { label: L("Schnitt", "Average"), value: compact(s.avg) },
                { label: L("Neue Follower", "New followers"), value: "+" + compact(s.follows) },
                { label: L("Neue Abos", "New subs"), value: "+" + compact(s.subs) },
                { label: L("Einnahmen", "Revenue"), value: dollars(s.revenue) },
              ]),
              s.raided ? h("p", { class: "shb-dim" }, t("Raid zu {n} mit {v} Zuschauern.", "Raided {n} with {v} viewers.", { n: s.raided.name, v: compact(s.raided.viewers) })) : null,
              kit.button(L("Zurück zu Twitch", "Back to Twitch"), { kind: "gold", key: `${TAB}/ended-back`, onClick: () => nav.back() }),
            ],
          })
        );
      });
      ensureFocus();
    }

    if (!live) {
      box.append(kit.card({ body: h("div", { class: "shb-note" }, t("Du bist gerade nicht live.", "You are not live right now.")) }));
      return;
    }
    const targets = v.twitch.raidTargets || [];
    box.append(
      h(
        "div",
        { class: "shb-streamer" },
        h(
          "div",
          { class: "shb-streamer-main" },
          picture,
          stats,
          kit.card({
            title: L("Stream beenden", "End stream"),
            body: [
              targets.length ? h("span", { class: "shb-dim" }, t("Zum Schluss einen anderen Streamer raiden? Er merkt es sich.", "Raid another streamer at the end? They will remember it.")) : null,
              targets.length
                ? kit.pills({
                    items: [{ id: "", title: L("Kein Raid", "No raid") }].concat(targets.map((x) => ({ id: x.id, title: x.name }))),
                    value: "",
                    key: `${TAB}/raid`,
                    onSelect: (id) => {
                      raid = id || null;
                      for (const b of box.querySelectorAll(".shb-raid .rlc-pill")) b.classList.toggle("active", (b.getAttribute("data-focus-key") || "").endsWith("/" + (id || "")));
                    },
                  })
                : null,
              kit.button(L("Stream beenden", "End stream"), { kind: "gold", icon: "exit", key: `${TAB}/end`, onClick: () => void end() }),
            ],
            className: "shb-raid",
          })
        ),
        h("div", { class: "shb-chat" }, h("div", { class: "shb-chat-head" }, t("Stream-Chat", "Stream chat")), chatBox)
      )
    );
    drawStats();
    addLines(live.chat);
    timer = setInterval(() => void poll(), 2500);
    void poll();
    return stop;
  }

  // ---- one video: big, its numbers, its comments

  async function bigVideo(body, params) {
    const box = h("div", { class: "shb-big" });
    body.append(box);
    let r = null;
    try {
      r = await ctx.invoke("yt.video", { id: params.id });
    } catch (e) {
      r = null;
    }
    if (!box.isConnected) return;
    if (!r || !r.ok) {
      box.append(kit.card({ body: h("div", { class: "shb-note" }, (r && r.error) || t("Gerade nicht verfügbar.", "Not available right now.")) }));
      return;
    }
    const v = cache;
    const x = r.video;
    box.append(
      h(
        "div",
        { class: "shb-video" },
        h(
          "div",
          { class: "shb-video-main" },
          v ? thumb(v, x, true) : null,
          h("h2", { class: "shb-video-title" }, x.title),
          h("span", { class: "shb-dim" }, t("{n} Aufrufe", "{n} views", { n: Number(x.views).toLocaleString() }), " · ", ago(x.date), x.announced ? ` · ${t("auf Y angekündigt", "announced on Y")}` : ""),
          kit.card({
            body: kit.stats([
              { label: L("Aufrufe", "Views"), value: compact(x.views) },
              { label: L("Likes", "Likes"), value: compact(x.likes) },
              { label: L("Kommentare", "Comments"), value: compact(x.comments) },
              { label: L("Neue Abos", "New subs"), value: "+" + compact(x.subs) },
              { label: L("Einnahmen", "Revenue"), value: dollars(x.earned) },
            ]),
          })
        ),
        kit.card({
          className: "shb-comments",
          title: t("{n} Kommentare", "{n} comments", { n: compact(x.comments) }),
          body: r.comments.length
            ? r.comments.map((c) => h("div", { class: "shb-comment" }, h("span", { class: "shb-face sm" }, h("span", { class: "shb-initials" }, c.name.slice(0, 1).toUpperCase())), h("div", null, h("b", null, "@" + c.name), h("p", null, c.text), h("span", { class: "shb-dim" }, "👍 ", compact(c.likes)))))
            : h("div", { class: "shb-note" }, t("Noch keine Kommentare. Gib dem Video einen Tag.", "No comments yet. Give the video a day.")),
        })
      )
    );
    ensureFocus();
  }

  const nav = kit.subpages({
    tab: TAB,
    home: (el) => home(el),
    pages: {
      ranking: { title: L("Alle Kanäle", "All channels"), render: (body, params) => void bigRanking(body, params) },
      channel: { title: (p) => (p && p.id === "twitch" ? "Twitch" : "YouTube"), render: (body, params) => bigChannel(body, params) },
      upload: { title: L("Video hochladen", "Upload video"), render: (body) => bigUpload(body) },
      pr: { title: L("Social-Media-Manager", "Social media manager"), render: (body) => bigPr(body) },
      golive: { title: L("Stream starten", "Start stream"), render: (body) => bigGoLive(body) },
      stream: { title: L("Dein Stream", "Your stream"), render: (body) => bigStream(body) },
      video: { title: L("Video", "Video"), render: (body, params) => void bigVideo(body, params) },
    },
  });

  // ------------------------------------------------------------------ buttons

  function hints() {
    if (ctx.ui.page !== TAB || nav.depth) {
      ctx.ui.setContextHints(TAB, []);
      return;
    }
    const act = mainAction();
    ctx.ui.setContextHints(TAB, [
      { action: "sections", label: L("Kanal wechseln", "Switch channel"), run: () => switchPlatform(1) },
      { action: "aux", label: act.label, run: act.run },
    ]);
  }
  // L1/R1 (Q/E) switch the channel on the home view; inside a big view they do what they always do
  if (typeof ctx.ui.onAction === "function") ctx.ui.onAction((action) => {
    if (ctx.ui.page !== TAB || nav.depth || !host || !host.isConnected) return false;
    if (action === "prev" || action === "next") {
      switchPlatform(action === "next" ? 1 : -1);
      return true;
    }
    return false;
  });

  // ------------------------------------------------------------------ LIVE in the header while streaming

  if (typeof ctx.ui.addHeaderItem === "function") {
    ctx.ui.addHeaderItem({
      id: "creator-hub.live",
      order: 5,
      render: () => {
        const live = liveNow();
        if (!live || !enabled()) return null;
        return h(
          "button",
          { class: "shb-head-live", title: live.title, tabindex: "-1", onclick: () => (ctx.ui.select(TAB), nav.open("stream", {})) },
          h("i", null),
          "LIVE",
          h("span", null, compact(live.viewers))
        );
      },
    });
    ctx.ui.addStyle(`
      .shb-head-live { display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; border: 1px solid rgba(229,72,77,.55); background: rgba(229,72,77,.14); color: #fff; font: inherit; font-weight: 800; font-size: 13px; letter-spacing: .04em; cursor: pointer; }
      .shb-head-live i { width: 8px; height: 8px; border-radius: 50%; background: #ff3b3b; box-shadow: 0 0 8px #ff3b3b; animation: shb-pulse 1.4s ease-in-out infinite; }
      .shb-head-live span { color: var(--rlc-text-dim); font-weight: 700; letter-spacing: 0; }
      @keyframes shb-pulse { 50% { opacity: .35; } }
    `);
  }
  // and on the avatar at the top right, where it is seen on every screen
  if (typeof ctx.ui.addAvatarBadge === "function") {
    ctx.ui.addAvatarBadge({
      id: "creator-hub.live",
      order: 10,
      render: () => {
        const live = liveNow();
        if (!live || !enabled()) return null;
        return { text: "LIVE", tone: "live", title: t("Live auf Twitch: {n} Zuschauer", "Live on Twitch: {n} viewers", { n: compact(live.viewers) }) };
      },
    });
  }

  // ------------------------------------------------------------------ the tab

  ctx.ui.addTab({
    id: TAB,
    section: "career",
    title: L("Socials", "Socials"),
    subtitle: L("Y, YouTube und Twitch an einem Ort.", "Y, YouTube and Twitch in one place."),
    replaces: "hub.socials",
    order: 40,
    badge: () => newsTotal(),
    visible: () => enabled() && inCareer(),
    render(el, api) {
      host = el;
      const before = JSON.stringify(cache);
      const off = nav.render(el, api);
      hints();
      if (!nav.depth) {
        load().then((v) => {
          if (!el.isConnected || nav.depth) return;
          if (!v) {
            if (!cache) {
              el.textContent = "";
              el.append(kit.card({ body: h("div", { class: "shb-note" }, t("Der Social Hub ist gerade nicht verfügbar.", "The Social Hub is not available right now.")) }));
            }
            return;
          }
          setCache(v);
          if (JSON.stringify(v) === before) return;
          ctx.dom.keepFocus(el, () => {
            el.textContent = "";
            home(el);
          });
          ensureFocus();
        });
      }
      return () => {
        if (typeof off === "function") off();
        if (ctx.ui.page !== TAB) ctx.ui.setContextHints(TAB, []);
      };
    },
  });

  // ------------------------------------------------------------------ looks

  ctx.ui.addStyle(`
    .shb-root { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(320px, 1fr); gap: var(--rlc-gap); align-items: start; }
    .shb-main, .shb-side { min-width: 0; }
    .shb-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: var(--rlc-gap); }
    .shb-switch { display: inline-flex; gap: 4px; padding: 4px; border: 1px solid var(--rlc-line); border-radius: 999px; background: var(--rlc-surface); }
    .shb-switch-btn { display: inline-flex; align-items: center; gap: 8px; padding: 8px 18px; border: 0; border-radius: 999px; background: transparent; color: var(--rlc-text-dim); font: inherit; font-weight: 700; cursor: pointer; transition: background var(--rlc-speed), color var(--rlc-speed); }
    .shb-switch-btn:hover, .shb-switch-btn.gp-focus { color: var(--rlc-text); background: var(--rlc-surface-2); }
    .shb-switch-btn { position: relative; }
    .shb-news { min-width: 18px; height: 18px; padding: 0 5px; margin-left: 2px; border-radius: 9px; display: inline-grid; place-items: center; background: #e5484d; color: #fff; font: 800 11px/1 var(--rlc-font-num); box-shadow: 0 0 0 2px var(--rlc-surface); }
    .shb-switch-btn.active { color: var(--rlc-text); background: var(--rlc-surface-3); box-shadow: inset 0 -2px 0 var(--ch-accent, var(--rlc-gold)); }
    .shb-y { --ch-accent: #f3f3f5; }
    .shb-youtube { --ch-accent: #e5484d; }
    .shb-twitch { --ch-accent: #9d6bff; }
    .shb-mark { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; font-size: 12px; font-weight: 900; color: #101216; background: var(--ch-accent, var(--rlc-gold)); flex: none; }
    .shb-soon { opacity: .6; }
    .shb-dim { color: var(--rlc-text-dim); font-size: 13px; }
    .shb-right { margin-left: auto; }
    .shb-note { color: var(--rlc-text-dim); padding: 6px 0; }
    .shb-check { color: var(--rlc-gold); font-size: 12px; margin-left: 6px; }
    .shb-gap { text-align: center; color: var(--rlc-text-faint); letter-spacing: 3px; padding: 2px 0; }

    .shb-face { display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; overflow: hidden; background: var(--rlc-surface-3); flex: none; }
    .shb-face.sm { width: 34px; height: 34px; }
    .shb-face.lg { width: 84px; height: 84px; border: 3px solid var(--rlc-surface-solid, #14171d); }
    .shb-face img, .shb-face > * { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
    .shb-face img[src*="logos/"] { object-fit: contain; border-radius: 0; padding: 4px; box-sizing: border-box; }
    .shb-initials { display: grid !important; place-items: center; font-weight: 800; color: var(--rlc-text-dim); font-size: 13px; }

    .shb-channel { border-left: 3px solid var(--ch-accent); }
    .shb-channel-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
    .shb-channel-head h3 { margin: 0; }

    .shb-feed { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--rlc-gap); }
    .shb-post { display: flex; flex-direction: column; gap: 10px; text-align: left; padding: 16px 18px; border: 1px solid var(--rlc-line); border-radius: var(--rlc-radius); background: var(--rlc-surface); color: var(--rlc-text); font: inherit; cursor: pointer; transition: border-color var(--rlc-speed), background var(--rlc-speed); }
    .shb-post:hover, .shb-post.gp-focus { border-color: rgba(229,180,83,.6); background: rgba(28,32,39,.92); }
    .shb-post.mine { border-color: rgba(229,180,83,.35); }
    .shb-post-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .shb-post-head b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .shb-post-text { line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
    .shb-post-foot { display: flex; gap: 16px; color: var(--rlc-text-dim); font-size: 13px; }

    .shb-profile { padding: 0; overflow: hidden; }
    .shb-banner { height: 92px; background: linear-gradient(120deg, var(--ch-accent) -40%, transparent 70%), linear-gradient(0deg, var(--rlc-surface-2), var(--rlc-surface-3)); opacity: .9; }
    .shb-banner.big { height: 140px; border-radius: var(--rlc-radius); }
    /* only the face reaches into the banner; the name starts below it */
    /* above the banner: its opacity paints it over a plain sibling that comes later */
    .shb-profile-id { position: relative; z-index: 1; display: flex; align-items: flex-start; gap: 14px; padding: 0 22px; margin-top: -42px; }
    .shb-profile-id.big { margin-top: -48px; margin-bottom: var(--rlc-gap); }
    .shb-profile-name { display: flex; flex-direction: column; gap: 2px; padding-top: 50px; min-width: 0; }
    .shb-profile-id.big .shb-profile-name { padding-top: 56px; }
    .shb-profile-name b { font-size: 20px; }
    .shb-reach { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 16px 22px 20px; }
    .shb-reach-cell { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: var(--rlc-radius-sm); background: var(--rlc-surface-2); border: 1px solid transparent; }
    .shb-reach-cell.active { border-color: var(--rlc-line-2); }
    .shb-reach-top { display: flex; align-items: center; gap: 6px; color: var(--rlc-text-dim); font-size: 12px; }
    .shb-reach-top .shb-mark { width: 16px; height: 16px; font-size: 9px; border-radius: 4px; }
    .shb-reach-cell b { font-size: 22px; }
    .shb-reach-cell small { color: var(--rlc-text-faint); font-size: 11px; }
    .shb-reach-cell:nth-child(1) { --ch-accent: #f3f3f5; }
    .shb-reach-cell:nth-child(2) { --ch-accent: #e5484d; }
    .shb-reach-cell:nth-child(3) { --ch-accent: #9d6bff; }

    .shb-ranking-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
    .shb-ranking-head h3 { margin: 0; }
    .shb-ranking .rlc-pills { margin-bottom: 8px; }
    .shb-rank { display: flex; align-items: center; gap: 12px; padding: 9px 0; border-top: 1px solid var(--rlc-line); }
    .shb-rank.me { background: var(--rlc-gold-soft); margin: 0 -12px; padding: 9px 12px; border-radius: var(--rlc-radius-sm); }
    .shb-rank-n { width: 26px; text-align: right; color: var(--rlc-text-dim); font-weight: 700; }
    .shb-rank-name { display: flex; flex-direction: column; min-width: 0; flex: 1; }
    .shb-rank-name b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .shb-rank .shb-mark { width: 18px; height: 18px; font-size: 10px; }
    .shb-rank-num { font-size: 16px; }

    .shb-vids { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
    .shb-vid { display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: transparent; color: var(--rlc-text); font: inherit; text-align: left; cursor: pointer; border-radius: 12px; }
    .shb-vid:hover .shb-thumb, .shb-vid.gp-focus .shb-thumb { outline: 2px solid var(--rlc-gold); outline-offset: 2px; }
    .shb-vid-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.3; }
    .shb-thumb { position: relative; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; display: grid; place-items: center; background: linear-gradient(135deg, var(--shb-cat) 0%, #14171d 85%); }
    .shb-thumb.big { border-radius: 16px; }
    .shb-thumb-glow { position: absolute; inset: 0; background: radial-gradient(circle at 50% 48%, rgba(255,255,255,.22), transparent 55%); }
    .shb-thumb .shb-face.xl { width: 38%; height: auto; aspect-ratio: 1; border: 3px solid rgba(255,255,255,.85); box-shadow: 0 8px 24px rgba(0,0,0,.45); z-index: 1; }
    .shb-thumb-title { position: absolute; left: 10px; right: 10px; top: 8px; z-index: 2; font-weight: 900; text-transform: uppercase; font-size: 12px; line-height: 1.15; color: #fff; text-shadow: 0 2px 6px rgba(0,0,0,.8); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .shb-thumb.big .shb-thumb-title { font-size: 22px; left: 18px; right: 18px; top: 14px; }
    .shb-thumb-time { position: absolute; right: 8px; bottom: 8px; z-index: 2; padding: 1px 6px; border-radius: 4px; background: rgba(0,0,0,.8); color: #fff; font-size: 12px; font-weight: 700; }
    .shb-thumb-new { position: absolute; left: 8px; bottom: 8px; z-index: 2; padding: 1px 6px; border-radius: 4px; background: #e5484d; color: #fff; font-size: 11px; font-weight: 800; }
    .shb-cat-gameplay { --shb-cat: #b8323a; }
    .shb-cat-champion { --shb-cat: #d8a640; }
    .shb-cat-tutorial { --shb-cat: #2f7fd0; }
    .shb-cat-vlog { --shb-cat: #2c9a6d; }
    .shb-cat-question { --shb-cat: #7a52d6; }
    .shb-empty { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }

    .shb-presets { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-bottom: var(--rlc-gap); }
    .shb-preset { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 14px 16px; border: 1px solid var(--rlc-line-2); border-radius: 14px; background: var(--rlc-surface); color: var(--rlc-text); font: inherit; text-align: left; cursor: pointer; transition: border-color var(--rlc-speed), background var(--rlc-speed); }
    .shb-preset:hover:not([disabled]), .shb-preset.gp-focus { border-color: var(--rlc-gold); background: var(--rlc-gold-soft); }
    .shb-preset.active { border-color: var(--rlc-gold); box-shadow: inset 0 0 0 1px var(--rlc-gold); }
    .shb-preset.locked { opacity: .5; cursor: default; }
    .shb-preset small { color: var(--rlc-text-dim); font-size: 12px; line-height: 1.3; }
    .shb-upload .rlc-pills, .shb-upload .rlc-input { margin-bottom: var(--rlc-gap); }
    .shb-upload-row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(260px, 1fr); gap: var(--rlc-gap); align-items: start; }
    .shb-upload-side { display: flex; flex-direction: column; gap: 14px; align-items: flex-start; }
    .shb-upload-title { font-size: 20px; line-height: 1.3; }
    .shb-announce { display: flex; align-items: center; gap: 10px; cursor: pointer; }

    .shb-video { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(300px, 1fr); gap: var(--rlc-gap); align-items: start; }
    .shb-video-main { display: flex; flex-direction: column; gap: 10px; }
    .shb-video-title { margin: 6px 0 0; font-size: 24px; }
    .shb-comment { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--rlc-line); }
    .shb-comment p { margin: 4px 0; line-height: 1.4; }
    @media (max-width: 1100px) { .shb-upload-row, .shb-video { grid-template-columns: 1fr; } }

    .shb-stage { position: relative; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; display: grid; place-items: center; background: radial-gradient(circle at 50% 120%, rgba(157,107,255,.55), transparent 60%), linear-gradient(160deg, #241a3d, #0f1117 75%); }
    .shb-stage-arena { position: absolute; inset: 0; background: repeating-linear-gradient(90deg, rgba(255,255,255,.03) 0 2px, transparent 2px 60px), radial-gradient(ellipse at 50% 100%, rgba(255,255,255,.08), transparent 55%); }
    .shb-stage .shb-face.xl { width: 26%; height: auto; aspect-ratio: 1; border: 3px solid rgba(157,107,255,.9); box-shadow: 0 0 30px rgba(157,107,255,.45); z-index: 1; }
    .shb-live-badge { position: absolute; left: 12px; top: 12px; z-index: 2; display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 5px; background: #e5484d; color: #fff; font-weight: 900; font-size: 12px; letter-spacing: .06em; }
    .shb-live-badge i { width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: shb-pulse 1.4s ease-in-out infinite; }
    .shb-live-badge.off { background: rgba(0,0,0,.6); color: var(--rlc-text-dim); }
    .shb-stage-viewers { position: absolute; left: 12px; bottom: 12px; z-index: 2; padding: 3px 9px; border-radius: 5px; background: rgba(0,0,0,.65); color: #fff; font-weight: 800; font-size: 13px; }
    .shb-stage-score { position: absolute; right: 12px; bottom: 12px; z-index: 2; padding: 3px 9px; border-radius: 5px; background: rgba(0,0,0,.65); color: #fff; font-size: 12px; font-weight: 700; }
    .shb-stage.big .shb-live-badge { font-size: 14px; padding: 5px 12px; }
    @keyframes shb-pulse { 50% { opacity: .35; } }
    .shb-livecard { display: grid; grid-template-columns: minmax(220px, 300px) 1fr; gap: 18px; align-items: center; border-color: rgba(229,72,77,.45); }
    .shb-livecard-text { display: flex; flex-direction: column; gap: 6px; }
    .shb-stream-row { display: flex; align-items: center; gap: 14px; padding: 10px 0; border-top: 1px solid var(--rlc-line); }
    .shb-streamer { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(300px, 1fr); gap: var(--rlc-gap); align-items: start; }
    .shb-streamer-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .shb-stream-pic { display: flex; flex-direction: column; gap: 8px; }
    .shb-raid .rlc-pills { margin: 8px 0 14px; }
    .shb-chat { display: flex; flex-direction: column; border: 1px solid var(--rlc-line); border-radius: var(--rlc-radius); background: var(--rlc-surface); height: min(70vh, 720px); overflow: hidden; }
    .shb-chat-head { padding: 12px 16px; border-bottom: 1px solid var(--rlc-line); font-weight: 800; letter-spacing: .04em; text-transform: uppercase; font-size: 12px; color: var(--rlc-text-dim); }
    .shb-chat-lines { flex: 1; overflow-y: auto; padding: 10px 16px; display: flex; flex-direction: column; gap: 6px; font-size: 14px; line-height: 1.35; }
    .shb-chat-line { word-break: break-word; }
    .shb-chat-line.sys { color: var(--rlc-text-dim); font-style: italic; font-size: 13px; }
    .shb-chat-line.k-sub, .shb-chat-line.k-follow { color: #b18cff; }
    .shb-chat-line.k-raid { color: #ffb35c; font-weight: 700; font-style: normal; }
    .shb-chat-line.k-live { color: #ff7a7a; font-style: normal; font-weight: 700; }
    @media (max-width: 1100px) { .shb-streamer, .shb-livecard { grid-template-columns: 1fr; } }

    .shb-pr { cursor: pointer; }
    .shb-pr-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
    .shb-pr-head h3 { margin: 0; font-size: 15px; }
    .shb-pr-tier { padding: 2px 9px; border-radius: 999px; background: rgba(229,180,83,.16); color: var(--rlc-gold); font-weight: 800; font-size: 12px; }
    .shb-pr-who { display: flex; flex-direction: column; gap: 4px; }
    .shb-pr-who .shb-dim { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .shb-pr-list { margin: 6px 0 10px; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
    .shb-pr-cands { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--rlc-gap); margin-bottom: var(--rlc-gap); }
    .shb-pr-kind { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--rlc-line); }
    .shb-pr-kind:first-child { border-top: 0; }
    .shb-pr-kind.off { opacity: .55; }
    .shb-sub { margin: 4px 0 10px; font-size: 15px; color: var(--rlc-text-dim); text-transform: uppercase; letter-spacing: .05em; }
    @media (max-width: 1100px) { .shb-pr-cands { grid-template-columns: 1fr; } }

    .shb-big-bar { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; margin-bottom: var(--rlc-gap); }
    @media (max-width: 1100px) { .shb-root { grid-template-columns: 1fr; } }
  `);
};
