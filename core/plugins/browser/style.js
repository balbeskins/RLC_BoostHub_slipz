"use strict";

/** The browser's window, for the core's overlay layer (ctx.ui.addStyle); what lies in the page itself: browser.css. */
module.exports = `
.bb-head { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px; border: 0; border-radius: 10px; background: transparent; color: inherit; cursor: pointer; }
.bb-head:hover { background: rgba(255, 255, 255, .08); }
.bb-head em { position: absolute; top: 2px; right: 0; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: #f0634f; color: #fff; font: 700 10.5px/16px system-ui; text-align: center; }

.rlc-ov.bb-ov { background: none !important; backdrop-filter: none !important; padding: 0 !important; display: block !important; animation: none !important; }
.rlc-ov.bb-ov.y { pointer-events: none !important; }
.bb-ov .rlc-ov-box { position: static !important; width: auto !important; max-width: none !important; height: auto !important; max-height: none !important; padding: 0 !important; margin: 0 !important; border: 0 !important; background: none !important; box-shadow: none !important; animation: none !important; }
.bb-ov :is(.rlc-ov-x, .rlc-ov-foot) { display: none !important; }
.bb-ov .rlc-ov-body { position: static !important; overflow: visible !important; padding: 0 !important; }
.bb-win { position: fixed; inset: var(--bb-y) var(--bb-x); display: grid; grid-template-rows: 54px 58px minmax(0, 1fr); border-radius: 14px; overflow: hidden; contain: layout paint style; color: #eef2f8; font: 400 16px/1.45 Bahnschrift, "Segoe UI", system-ui, sans-serif; background: #10141c; border: 1px solid rgba(160, 185, 215, .28); box-shadow: 0 30px 90px rgba(0, 0, 0, .55); animation: bb-in .2s cubic-bezier(.2, .9, .3, 1); }
.y .bb-win { background: none; }
@keyframes bb-in { from { opacity: 0; transform: translateY(14px); } }
.bb-win *, .bb-win *::before { box-sizing: border-box; }
.bb-win button { font: inherit; color: inherit; cursor: pointer; }

.bb-strip { display: flex; align-items: flex-end; gap: 4px; padding: 8px 10px 0; background: #0a0d13; pointer-events: auto; }
.bb-strip > .ig-key { align-self: center; zoom: .72; margin: 0 6px; }
.bb-tab { position: relative; display: flex; align-items: center; gap: 10px; height: 46px; min-width: 168px; padding: 0 16px; border: 0; border-radius: 10px 10px 0 0; background: transparent; color: #9fabbb !important; font-size: 17px !important; }
.bb-tab:hover { background: rgba(255, 255, 255, .06); color: #fff !important; }
.bb-tab.on { background: #1b212c; color: #fff !important; }
.bb-tab > span:nth-child(2) { flex: 1; text-align: left; }
.bb-gap { flex: 1; }
.bb-x, .bb-nav { display: inline-grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 9px; background: transparent; color: #c5cfdb !important; }
.bb-x { align-self: center; margin-bottom: 6px; } .bb-x:hover { background: #d9463a; color: #fff !important; } .bb-nav:not(:disabled):hover { background: rgba(255, 255, 255, .09); color: #fff !important; } .bb-nav:disabled { opacity: .32; cursor: default; }
.bb-badge { flex: none; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; background: #f0634f; color: #fff; font: 700 13px/22px Bahnschrift, system-ui; text-align: center; }
.bb-bar { display: flex; align-items: center; gap: 4px; padding: 0 12px; background: #1b212c; border-bottom: 1px solid rgba(255, 255, 255, .07); pointer-events: auto; }
.bb-omni { flex: 1; display: flex; align-items: center; gap: 10px; height: 40px; margin-left: 8px; padding: 0 16px; border-radius: 20px; background: #0d1118; border: 1px solid transparent; }
.bb-omni:focus-within { border-color: #6ea8ff; }
.bb-lock { width: 11px; height: 9px; margin-top: 4px; border-radius: 2px; background: #7f8b9b; position: relative; flex: none; } .bb-lock::before { content: ""; position: absolute; left: 2px; top: -6px; width: 7px; height: 8px; border: 1.8px solid #7f8b9b; border-bottom: 0; border-radius: 4px 4px 0 0; }
.bb-win.bb-win.bb-win .bb-url.bb-url.bb-url { flex: 1; min-width: 0; width: auto; height: 100%; padding: 0; border: 0 !important; border-radius: 0; background: none !important; box-shadow: none !important; color: #dfe6ef !important; font: inherit; font-size: 16.5px; outline: none !important; }
.bb-win :is(button, input, [tabindex="0"]).rlc-gp-focus { outline: 2.5px solid #ff9072 !important; outline-offset: 1px; box-shadow: 0 0 0 5px rgba(255, 130, 102, .22) !important; }

/* the sites' small signs, our own drawings */
.bb-fav { flex: none; width: 22px; height: 22px; border-radius: 6px; display: inline-grid; place-items: center; font: 800 14px/1 Bahnschrift, system-ui; color: #fff; }
.bb-fav.y { background: #0b0b0c; border: 1px solid rgba(255, 255, 255, .35); } .bb-fav.y::before { content: "Y"; }
.bb-fav.youtube { width: 25px; height: 18px; border-radius: 5px; background: #ff0033; } .bb-fav.youtube::before { content: ""; border-left: 8px solid #fff; border-top: 5px solid transparent; border-bottom: 5px solid transparent; margin-left: 2px; }
.bb-fav.twitch { background: #9146ff; border-radius: 5px 5px 5px 1px; } .bb-fav.twitch::before { content: ""; width: 8px; height: 7px; border-left: 2.6px solid #fff; border-right: 2.6px solid #fff; }
.bb-fav.discord, .bb-fav.boostcord { background: #5865f2; border-radius: 8px; } .bb-fav.discord::before, .bb-fav.boostcord::before { content: ""; width: 14px; height: 9px; border-radius: 5px; background: radial-gradient(circle at 4px 5px, #5865f2 1.5px, transparent 1.9px), radial-gradient(circle at 10px 5px, #5865f2 1.5px, transparent 1.9px), #fff; }
.bb-fav.chats { background: #10b981; border-radius: 8px; } .bb-fav.chats::before { content: ""; width: 12px; height: 9px; border-radius: 4px 4px 4px 1px; background: #fff; }
.bb-fav.big { width: 74px; height: 74px; border-radius: 24px; } .bb-fav.big.boostcord::before, .bb-fav.big.discord::before, .bb-fav.big.chats::before { zoom: 3.2; }

.bb-views { position: relative; min-height: 0; }
.bb-view { position: absolute; inset: 0; overflow: auto; visibility: hidden; content-visibility: hidden; contain: layout paint style; scrollbar-width: thin; }
.bb-view :is(.bb-page, .shb-chat, .shb-comments, div) { scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .22) transparent; }
.bb-view { scrollbar-color: rgba(255, 255, 255, .22) transparent; }
.bb-view.on { visibility: visible; content-visibility: visible; }
.bb-view.y { pointer-events: none; }
.bb-page { padding: 26px clamp(18px, 2.4vw, 46px) 40px; }
:host-context(html.rlc-ingame) .bb-page { zoom: 1.22; }

/* YouTube and Twitch: the pages of the social hub in the sites' own dress */
.bb-view.youtube { background: #0f0f0f; --rlc-gold: #ff2f4e; --rlc-gold-2: #ff6b80; --rlc-gold-soft: rgba(255, 47, 78, .14); --rlc-text: #f1f1f1; --rlc-text-dim: #aaa; --rlc-text-faint: #8a8a8a; --rlc-line: rgba(255, 255, 255, .11); --rlc-surface: #1b1b1b; --rlc-surface-solid: #1f1f1f; }
.bb-view.twitch { background: #0e0e10; --rlc-gold: #a970ff; --rlc-gold-2: #bf94ff; --rlc-gold-soft: rgba(145, 70, 255, .18); --rlc-text: #efeff1; --rlc-text-dim: #adadb8; --rlc-text-faint: #8b8b96; --rlc-line: rgba(255, 255, 255, .1); --rlc-surface: #18181b; --rlc-surface-solid: #1f1f23; }
.bb-view.youtube :is(.rlc-card, .shb-chat, .shb-comments) { background: #181818 !important; border: 1px solid rgba(255, 255, 255, .08) !important; box-shadow: none !important; }
.bb-view.twitch :is(.rlc-card, .shb-chat, .shb-comments) { background: #18181b !important; border: 1px solid rgba(255, 255, 255, .07) !important; border-radius: 8px !important; box-shadow: none !important; }
.bb-win.bb-win.bb-win.bb-win .bb-view.bb-view :is(.rlc-btn, .rlc-pill):is(.gold, .primary, .active) { background: var(--rlc-gold) !important; border-color: transparent !important; color: #fff !important; }
.bb-view.youtube .rlc-btn { border-radius: 999px !important; } .bb-view.twitch .rlc-btn { border-radius: 6px !important; }
.bb-view .shb-vid { content-visibility: auto; contain-intrinsic-size: auto 260px; }
.bb-view.twitch .shb-chat { height: max(420px, calc(100vh - 330px)); }

/* Discord (Road to Pro) & Chats (Inbox & Chats) */
.bb-view.discord { overflow: hidden; background: #1e1f22; }
.bb-view.discord .rtp-discord { height: 100% !important; max-height: none !important; min-height: 0 !important; border-radius: 0 !important; border: 0 !important; box-shadow: none !important; }
.bb-view.chats, .bb-view.boostcord { overflow: hidden; }
.bc { display: grid; grid-template-columns: 244px 340px minmax(0, 1fr); height: 100%; background: #313338; color: #dbdee1; }
.bc.wide { grid-template-columns: 244px 0 minmax(0, 1fr); }
.bc-rail { display: flex; flex-direction: column; gap: 3px; padding: 14px 10px; background: #1e1f22; overflow: auto; }
.bc-brand { display: flex; align-items: center; gap: 10px; padding: 2px 10px 14px; font-size: 19px; color: #fff; }
.bc-g { display: flex; align-items: center; gap: 11px; min-height: 44px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent; color: #a6abb3 !important; text-align: left; } .bc-g span { flex: 1; } .bc-g:hover { background: #2b2d31; color: #dbdee1 !important; } .bc-g.on { background: #404249; color: #fff !important; }
.bc-list { display: flex; flex-direction: column; gap: 2px; padding: 12px 8px; background: #2b2d31; overflow: auto; scrollbar-width: thin; }
.bc-p { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 8px 10px; border: 0; border-radius: 7px; background: transparent; text-align: left; content-visibility: auto; contain-intrinsic-size: auto 58px; } .bc-p:hover { background: #35373c; } .bc-p.on { background: #404249; }
.bc-p :is(.sx-face, .sx-face img) { width: 40px !important; height: 40px !important; border-radius: 50% !important; }
.bc-pt { min-width: 0; display: grid; } .bc-pt b { font-weight: 550; color: #f2f3f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .bc-pt small { margin-left: 8px; font-size: 13px; font-weight: 400; color: #949ba4; } .bc-pt > span { font-size: 14.5px; color: #949ba4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .bc-p.new .bc-pt > span { color: #dbdee1; }
.bc-pt .rlc-emote { height: 18px; margin: -4px 1px; }
.bc-talk.bc-talk { position: relative; padding: 0 0 18px; overflow: auto; background: #313338; scrollbar-width: thin; }
.bc-none { padding: 26px 18px; color: #949ba4; text-align: center; }
.bc-hello { height: 100%; display: grid; place-content: center; justify-items: center; gap: 10px; text-align: center; color: #949ba4; } .bc-hello b { margin-top: 10px; font-size: 26px; color: #f2f3f5; } .bc-hello p { max-width: 420px; margin: 0; }
.bc-talk .sx { max-width: 980px; padding: 0 26px; gap: 6px; } .bc-talk .sx-head { position: sticky; top: 0; z-index: 2; margin: 0 -26px 8px; padding: 14px 26px; background: #313338; border-bottom: 1px solid #26272b; }
.bc-talk .sx-msgs { gap: 6px; } .bc-talk .sx-msg { max-width: 74%; padding: 9px 14px; border: 0; border-radius: 14px 14px 14px 4px; background: #3f4147; color: #dbdee1; font-size: 16.5px; line-height: 1.4; } .bc-talk .sx-msg.me { border-radius: 14px 14px 4px 14px; background: #5865f2; color: #fff; }
.bc-talk .sx-say { border: 1px solid #45474e; border-radius: 9px; background: #383a40; } .bc-talk .sx-say:hover { border-color: #5865f2; }
.bc-talk .sx-btn.gold { background: #248046; border-color: transparent; color: #fff; } .bc-talk .sx-card { border: 1px solid #45474e; background: #2b2d31; }
@media (max-width: 1300px) { .bc { grid-template-columns: 62px 280px minmax(0, 1fr); } .bc.wide { grid-template-columns: 62px 0 minmax(0, 1fr); } .bc-g span, .bc-brand b { display: none; } .bb-tab { min-width: 120px; } }
`;
if (typeof ctx === "object" && ctx) ctx.browserStyle = module.exports;
