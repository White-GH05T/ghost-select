# AGENTS.md: ghostSelect

Notes for AI coding agents. If you are working in a project that uses `@white_ghost/ghost-select`, read "Using ghostSelect". If you are working on this repository, read "Working on this repo".

## Using ghostSelect

A searchable select for local, API and dynamic data, with single and multiple selection, tags, templates and cancelable events. No dependencies. Full reference: `README.md` in this package; types: `types/index.d.ts`.

```js
import GhostSelect from '@white_ghost/ghost-select';
const s = new GhostSelect('#city', { placeholder: 'Choose a city' });
s.on('change', value => {});            // string, or string[] when multiple
```

Or, without a build step, load `dist/ghost-select.min.js` and add `data-ghost-select` to a `<select>`. Options can be set as `data-*` attributes (`data-placeholder`, `data-url`, `data-create`, `data-max`, `data-theme`, …).

Rules of thumb:

- Keep the native `<select>` with its `name`: it stays in the form and receives the value. Don't replace it with a hidden input.
- For server data, use `url` or `load`; don't fetch and rebuild options yourself. Laravel `paginate()` responses work without `map`.
- Use templates (`render.option`, `render.item`) for custom designs, and escape data with the `escape` helper.
- To react to changes, use `on('change')` or the `gs:change` DOM event. To stop an action, use the -ing events (`selecting`, `deselecting`, `closing`, …) and `preventDefault()`.
- Don't set z-index or move the dropdown for modals: it already opens in the top layer.
- Theme with `theme` or the `--gs-*` CSS variables, not by overriding internal classes.

## Working on this repo

- `npm install`, then `npm run build` (writes `dist/`), `npm test` (Playwright browser tests), `npm run site` (demo site in `www/`).
- Source: `src/select.js` (component), `src/ghost-select.css`, `src/i18n.js`, `src/index.js` (auto-init and data attributes), `types/index.d.ts`.
- Add a test in `test/select.test.mjs` for every behaviour change, and keep the types and README in step.
