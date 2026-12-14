"use strict";

/**
 * BoostHub crew (window): the crew tag next to a crew member's name on Y (the game's posts: postHtml): his name as
 * it is, then "| Developer" in his role's colour. The ranked plugin draws the same tag in its lists from the same data.
 */
module.exports = function activate(ctx) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const view = () => {
    const v = ctx.snapshot();
    return v && v.on ? v : null;
  };
  /** the tag's markup: "| Developer" in the role's colour, what he did as its tooltip */
  function badgeHtml(b) {
    const de = ctx.i18n && typeof ctx.i18n.language === "function" ? ctx.i18n.language() === "de" : false;
    return `<span class="crew-tag crew-${esc(b.role)}" style="color:${esc(b.color)}" title="${esc(de ? b.de : b.en)}">| ${esc(b.tag)}</span>`;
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
        ctx.log.warn("crew tag: " + (e && e.message));
        return html;
      }
    });
  } catch (e) {
    ctx.log.warn("game window part not found: postHtml (no crew tag on Y)");
  }
};
