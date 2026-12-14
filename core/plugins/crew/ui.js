"use strict";

/**
 * BoostHub crew (window): the crew icon next to a crew member's name on Y (the game's posts: postHtml). The ranked
 * plugin draws the same badge in its leaderboards, match screen and profiles from the same data.
 */
module.exports = function activate(ctx) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const view = () => {
    const v = ctx.snapshot();
    return v && v.on ? v : null;
  };
  /** the badge's markup: the role icon in its colour, the title and the role as its tooltip */
  function badgeHtml(b) {
    const de = ctx.i18n && typeof ctx.i18n.language === "function" ? ctx.i18n.language() === "de" : false;
    return `<span class="crew-badge crew-${esc(b.role)}" style="color:${esc(b.color)}" title="${esc(`${b.title} · ${de ? b.de : b.en}`)}">${b.icon}</span>`;
  }

  try {
    ctx.hooks.around("hub:postHtml", (next, post, ...rest) => {
      const html = next(post, ...rest);
      try {
        const v = view();
        const b = v && post && post.kind === "player" && post.authorId != null ? v.pids[post.authorId] : null;
        if (!b) return html;
        const tpl = document.createElement("template");
        tpl.innerHTML = String(html);
        const name = tpl.content.querySelector(`.x-name[data-key="p${Number(post.authorId)}"]`);
        if (!name) return html;
        name.insertAdjacentHTML("afterend", badgeHtml(b));
        return tpl.innerHTML;
      } catch (e) {
        ctx.log.warn("crew badge: " + (e && e.message));
        return html;
      }
    });
  } catch (e) {
    ctx.log.warn("game window part not found: postHtml (no crew icon on Y)");
  }
};
