# ghostSelect

[![test](https://github.com/White-GH05T/ghost-select/actions/workflows/test.yml/badge.svg)](https://github.com/White-GH05T/ghost-select/actions/workflows/test.yml)
[![npm](https://img.shields.io/npm/v/@white_ghost/ghost-select.svg)](https://www.npmjs.com/package/@white_ghost/ghost-select)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A searchable select that works anywhere. It handles local options, any API, or options added on the fly, with single or multiple selection, tags and your own templates. It opens above modals without being clipped, and sits next to any CSS framework.

- **No dependencies.** About 12 KB gzipped, CSS included.
- **Data from anywhere:**
  - **Local:** your `<select>` options (with optgroups) or an array.
  - **API:** a `url` (Laravel's paginator works as is) or your own `load()` function, with debounce, cancelled stale requests, caching and infinite scroll.
  - **Dynamic:** add, remove or replace options at any time, or let users create their own.
- **Single and multiple selection,** with chips, a clear button, a limit, and hiding chosen options from the list. A multiple select keeps the same height as a single one: chips that don't fit fold into "+3 more", and hovering that shows the rest in a tooltip (or set `multiline: true` to let the field grow).
- **Search** that ignores case, accents and Arabic diacritics, highlights matches, and can look in any of your fields.
- **Your own elements:** templates for options, chips, group headings, and the empty, loading and "Add" states.
- **Modals just work:** the list opens in the browser's top layer, above Bootstrap modals, `<dialog>` and backdrops, and isn't clipped by `overflow: hidden` or transforms. It stays inside the modal in the page structure, so focus traps keep working, and Escape closes only the list.
- **Any CSS framework:** every class starts with `gs-`. It holds up against Tailwind, Bootstrap and Bulma resets, and adds its own CSS when no stylesheet is loaded.
- **Forms:** the real `<select>` stays in your form. `name`, `required`, `old()`, form reset, Livewire `wire:model`, Alpine and jQuery change handlers all keep working.
- **8 themes and 3 sizes,** English and Arabic with right-to-left support, full keyboard support, and ARIA combobox roles.
- **TypeScript types included.**

**Live playground:** [White-GH05T/ghost-select](https://github.com/White-GH05T/ghost-select)

## Install

### npm

```bash
npm install @white_ghost/ghost-select
```

```js
import GhostSelect from '@white_ghost/ghost-select';
import '@white_ghost/ghost-select/css';   // optional: it adds its CSS itself when missing

const city = new GhostSelect('#city');
city.on('change', value => console.log(value));
```

### Script tag

```html
<script src="https://cdn.jsdelivr.net/npm/@white_ghost/ghost-select@1/dist/ghost-select.min.js"></script>

<select data-ghost-select data-placeholder="Pick a city">
  <option value=""></option>
  <option value="dxb">Dubai</option>
  <option value="auh">Abu Dhabi</option>
</select>
```

Every `<select data-ghost-select>` is enhanced when the page loads. You can set options as attributes: `data-placeholder`, `data-theme`, `data-size`, `data-lang`, `data-dir`, `data-search="false"`, `data-clearable`, `data-max`, `data-max-chips`, `data-multiline`, `data-create`, `data-url`, `data-min-query-length`, `data-preload`, `data-hide-selected` and `data-max-height`. You can also pass JSON: `data-ghost-select='{"max":3}'`.

### Laravel

```blade
<select name="tags[]" multiple data-ghost-select data-create>
    @foreach ($tags as $tag)
        <option value="{{ $tag->id }}" @selected(in_array($tag->id, old('tags', $post->tag_ids)))>{{ $tag->name }}</option>
    @endforeach
</select>
```

Search users through an API. The route returns Laravel's paginator, which works without a `map`:

```blade
<select name="user_id" required data-ghost-select data-url="{{ url('/api/users') }}?q={query}&page={page}">
    @if ($user = \App\Models\User::find(old('user_id', $task->user_id)))
        <option value="{{ $user->id }}" selected>{{ $user->name }}</option>
    @endif
</select>
```

```php
Route::get('/api/users', fn (Request $request) => User::query()
    ->where('name', 'like', '%'.$request->q.'%')
    ->select('id', 'name')
    ->paginate(20));   // { data: [{ id, name }], current_page, last_page, next_page_url }
```

Livewire: the select fires `input` and `change`, so `wire:model` works. Wrap it in `wire:ignore` so Livewire doesn't redraw it:

```blade
<div wire:ignore><select wire:model="country" data-ghost-select>…</select></div>
```

## Options

```js
new GhostSelect('#el', {
  options: null,            // [{ value, label, group, disabled, data, className }] or ['a', 'b']
  multiple: null,           // default: the select's multiple attribute
  placeholder: null,
  searchable: true,
  clearable: null,          // default: true unless the single select is required
  max: null,                // most selections (multiple)
  maxChips: null,           // show at most this many chips, then "+N more"
  multiline: false,         // let chips wrap and the field grow (default: one line, same height as single)
  hideSelected: false,
  closeOnSelect: null,      // default: true for single, false for multiple
  create: false,            // true, or (text) => option | Promise<option>
  createDelimiter: ',',
  searchFields: ['label'],  // also search your data fields: ['label', 'email']
  maxOptions: 300,          // most options rendered at once

  url: null,                // '/api/users?q={query}&page={page}'
  load: null,               // async (query, { page, signal }) => options | { options, more }
  map: null,                // item => ({ value: item.id, label: item.name })
  fetchOptions: {},         // headers, credentials…
  minQueryLength: 0,
  preload: false,           // load on open, before typing (with minQueryLength)
  debounce: 250,
  cache: true,

  theme: 'light',           // light, dark, auto, paper, ocean, contrast, minimal, midnight
  size: 'md',               // sm, md, lg
  lang: 'en',               // 'en' or 'ar'
  labels: {},               // replace any text: { noResults: 'Nothing here' }
  dir: null,
  maxHeight: 280,
  dropdownWidth: null,
  render: {},               // see Templates
  injectStyles: true, nonce: null,
  on: { change: value => {} },
});
```

### API data

`url` accepts a plain array, `{ data }`, `{ results }`, `{ items }`, `{ options }` and Laravel paginators. `more` (or `next_page_url`, or `current_page < last_page`) turns on infinite scroll. Items are mapped from `value`/`id` and `label`/`name`/`text`/`title`, or by your `map`.

```js
new GhostSelect('#repo', {
  minQueryLength: 2,
  load: async (query, { page, signal }) => {
    const res = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&page=${page}`, { signal });
    const json = await res.json();
    return { options: json.items.map(r => ({ value: r.id, label: r.full_name, data: r })), more: page * 30 < json.total_count };
  },
});
```

Requests are debounced, a new search cancels the previous one, and results are cached per search.

### Templates

Return an HTML string or a DOM node. Escape any value that comes from users or an API with `escape`.

```js
new GhostSelect('#people', {
  options: users.map(u => ({ value: u.id, label: u.name, data: u })),
  searchFields: ['label', 'email'],
  render: {
    option: (o, { highlight }, { escape }) =>
      `<img src="${escape(o.data.avatar)}" width="24" height="24" alt=""> ${highlight(o.label)} <small>${escape(o.data.email)}</small>`,
    item: (o, { escape }) => escape(o.label),          // the chosen value or chip
    group: label => `<b>${label}</b>`,
    empty: query => `No one called “${query}”. <a href="/invite">Invite them</a>`,
    loading: () => 'Searching…',
    create: text => `Create “${text}”`,
  },
});
```

## Methods and events

| Method | Description |
| --- | --- |
| `getValue()`, `getSelected()` | Value (single) or values (multiple), and the full option objects |
| `setValue(v)`, `select(v)`, `deselect(v)`, `clear()` | Change the selection (fires `change`; pass `{ silent: true }` to `setValue` to skip it) |
| `setOptions(list)`, `addOption(o)`, `removeOption(v)`, `clearOptions()` | Change the options at any time |
| `createOption(text)` | Create and select an option |
| `refresh()` | Re-read the native `<select>` after you change it in HTML |
| `open()`, `close()`, `toggle()`, `focus()` | |
| `enable()`, `disable()`, `setTheme(t)`, `destroy()` | `destroy()` puts the original `<select>` back |

Events (`select.on(name, fn)`): `ready`, `change`, `select`, `deselect`, `clear`, `create`, `open`, `close`, `search`, `load`, `error`, `destroy`. The native select also fires `input` and `change`.

Static helpers: `GhostSelect.autoInit()`, `GhostSelect.get(el)`, `GhostSelect.css`.

## Modals

There's nothing to configure. The dropdown uses the [Popover API](https://developer.mozilla.org/docs/Web/API/Popover_API), so it renders in the top layer, above every z-index and modal backdrop. It positions itself next to the control, flips above it when there's more room there, and follows when the page or modal scrolls.

The dropdown element stays inside the component, so it's inside your modal in the page structure. Bootstrap's focus trap and `inert` content don't take focus away from the search box, and pressing Escape closes the list without closing the modal. It's tested with a Bootstrap-style modal (fixed, `overflow: hidden`, a transformed dialog and a focus trap) and with `<dialog>.showModal()`. Browsers without the Popover API get a positioned fallback.

## Themes

Each theme is a set of CSS variables, so you can tweak one or write your own:

```css
.gs[data-gs-theme="brand"] {
  --gs-bg: #fff; --gs-fg: #1b1b1b; --gs-border: #ddd; --gs-hover: #fdf0ec;
  --gs-accent: #e4572e; --gs-focus: #e4572e; --gs-chip-bg: #fde3da; --gs-chip-fg: #9c2f10;
  --gs-radius: 4px; --gs-height: 44px;
}
```

You can find every variable at the top of `dist/ghost-select.css`.

## Keyboard

| Keys | Action |
| --- | --- |
| ↓ ↑ Enter Space | Open the list |
| ↓ ↑ PageDown PageUp Home End | Move through options |
| Enter | Choose the highlighted option, or create the typed one |
| Escape | Close the list (not the modal) |
| Backspace | Remove the last chip (multiple) |
| Typing | Search, or jump to a match when search is off |

## Development

```bash
npm install
npm run build      # dist/
npm test           # browser tests with Playwright, including modals
npm run site       # demo site in www/
```

## License

MIT © [Abdul Rahman M](https://www.abdrahman.in)
