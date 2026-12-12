# Making plugins

The plugin documentation lives in the **[plugin SDK](../sdk/README.md)**, next to its typings, templates, examples
and test helpers, so there is one place to keep up to date:

| | |
| --- | --- |
| Start | [sdk/docs/getting-started.md](../sdk/docs/getting-started.md) |
| `plugin.json`, settings, language packs | [sdk/docs/manifest.md](../sdk/docs/manifest.md) |
| `main.js`: events, hooks, data, actions, services | [sdk/docs/main-api.md](../sdk/docs/main-api.md) |
| `ctx.career`: one career for every feature | [sdk/docs/career.md](../sdk/docs/career.md) |
| `ui.js`: sections, tabs, home cards, dialogs | [sdk/docs/window-api.md](../sdk/docs/window-api.md) |
| UI kit and recipes | [sdk/docs/ui-kit.md](../sdk/docs/ui-kit.md), [sdk/docs/ui-patterns.md](../sdk/docs/ui-patterns.md) |
| Look, controller, texts | [sdk/docs/design.md](../sdk/docs/design.md) |
| Rules, performance, errors | [sdk/docs/quality.md](../sdk/docs/quality.md) |
| Tests | [sdk/docs/testing.md](../sdk/docs/testing.md) |
| Versions, ZIP, sharing | [sdk/docs/publishing.md](../sdk/docs/publishing.md) |

Quick start:

```
node scripts/new-plugin.js my-plugin --template section
node scripts/check-plugin.js my-plugin
```

A new language is a plugin too: in the game, **Settings → Language → Create language pack** writes a ready folder
(see [sdk/docs/manifest.md](../sdk/docs/manifest.md#language-packs)).
