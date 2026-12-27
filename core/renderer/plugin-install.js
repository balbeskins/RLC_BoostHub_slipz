"use strict";

/**
 * Installing a plugin from a ZIP and removing one, as the plugins page of the hub's window and the one of the menu
 * inside Rocket League both do it: pick, say what it is and what it may do, then the core's action
 * (boot/plugin-install.js). Everything works from the next start on.
 */

/** @param {any} RLC */
function pluginInstall(RLC) {
  const t = RLC.t;
  const nameOf = (/** @type {any} */ p) => String((p.title && t(p.title)) || p.name || p.id);
  const fail = (/** @type {any} */ r) => {
    const key = "plugins.fail." + (r.code || "other");
    const known = t(key, { msg: r.error || "" });
    const text = known === key ? t("plugins.fail.other", { msg: r.error || r.code || "?" }) : known;
    // what exactly is wrong is for whoever made it
    RLC.ui.toast(["manifest", "core", "path", "program"].includes(r.code) && r.error ? `${text} (${r.error})` : text, "error");
    return false;
  };
  const call = async (/** @type {string} */ action, /** @type {any} */ payload) => {
    try {
      return (await RLC.invoke("core", action, payload)) || { ok: false };
    } catch (e) {
      return { ok: false, error: /** @type {any} */ (e).message };
    }
  };

  return {
    /** @returns {Promise<boolean>} true: installed */
    async install() {
      const r = await call("plugins.pick");
      if (!r.ok) return r.code === "cancelled" ? false : fail(r);
      const p = r.plugin;
      const name = nameOf(p);
      const lines = [
        [p.author ? t("plugins.by", { author: p.author }) : "", `v${p.version}`].filter(Boolean).join(" · ") + ".",
        r.before ? t(r.older ? "plugins.versionBack" : "plugins.versionStep", { from: r.before, to: p.version }) : "",
        r.uses.length ? t("plugins.uses", { what: r.uses.map((/** @type {string} */ u) => t("plugins.uses." + u)).join(", ") }) : "",
        r.missing.length ? t("plugins.missing", { names: r.missing.join(", ") }) : "",
        t("plugins.communityWarn"),
      ].filter(Boolean);
      const yes = await RLC.ui.choice({
        title: t(r.before ? "plugins.updateTitle" : "plugins.installTitle", { name }),
        text: lines.join(" "),
        options: [{ label: t(r.before ? "plugins.updateYes" : "plugins.installYes"), value: true, kind: "primary", primary: true }, { label: t("core.cancel"), value: false }],
      });
      if (!yes) return false;
      const done = await call("plugins.install", { token: r.token });
      if (!done.ok) return fail(done);
      RLC.state.restartNeeded = true;
      RLC.ui.toast(t("plugins.installed", { name }), "success");
      return true;
    },

    /** @param {any} p a plugin of the list @returns {Promise<boolean>} true: removed */
    async remove(p) {
      const name = nameOf(p);
      const yes = await RLC.ui.choice({
        title: t("plugins.removeTitle", { name }),
        text: t("plugins.removeText"),
        options: [{ label: t("plugins.remove"), value: true, kind: "danger" }, { label: t("core.cancel"), value: false }],
      });
      if (!yes) return false;
      const r = await call("plugins.remove", { id: p.id });
      if (!r.ok) return fail(r);
      RLC.state.restartNeeded = true;
      RLC.ui.toast(t("plugins.removed", { name }));
      if (r.alsoOff && r.alsoOff.length) RLC.ui.toast(t("plugins.removeLeaves", { names: r.alsoOff.join(", ") }));
      return true;
    },
  };
}

module.exports = { pluginInstall };
