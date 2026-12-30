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
- **Methods and events for everything:** cancel a choice, a removal or closing before it happens, listen with `on()` or plain DOM events (`gs:select`) from jQuery and Alpine, select all, update options in place, and more.
- **TypeScript types included.**

**Live playground:** [ghost-select.vercel.app](https://ghost-select.vercel.app)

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

Every `<select data-ghost-select>` is enhanced when the page loads. You can set options as attributes: `data-placeholder`, `data-theme`, `data-size`, `data-lang`, `data-dir`, `data-search="false"`, `data-clearable`, `data-max`, `data-max-chips`, `data-multiline`, `data-create`, `data-url`, `data-min-query-length`, `data-preload`, `data-hide-selected`, `data-max-height`, `data-min-options-for-search`, `data-max-query-length`, `data-select-on-close`, `data-close-on-select`, `data-width`, `data-dropdown-class`, `data-control-class`, `data-dropdown-width="auto"`, `data-create-delimiter=",; "` (each character separates tags) and `data-debug`. You can also pass JSON: `data-ghost-select='{"max":3}'`.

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
  createDelimiter: ',',     // or several: [',', ';', ' '], or a RegExp
  tokenizer: null,          // your own splitting: (text) => ({ tokens: ['a', 'b'], rest: 'c' })
  searchFields: ['label'],  // also search your data fields: ['label', 'email']
  maxOptions: 300,          // most options rendered at once
  minOptionsForSearch: 0,   // single: hide the search box for lists shorter than this
  maxQueryLength: null,     // longest search text
  match: null,              // your own search: (option, query, { fold }) => boolean
  sort: null,               // order the matches: (options, query) => options
  selectOnClose: false,     // single: Tab or a click outside picks the highlighted option

  url: null,                // '/api/users?q={query}&page={page}'
  load: null,               // async (query, { page, signal }) => options | { options, more }
  map: null,                // item => ({ value: item.id, label: item.name })
  fetchOptions: {},         // method, headers, credentials…
  params: null,             // extra parameters: { country: 'ae' } or (query, page) => ({ … })
  minQueryLength: 0,        // letters needed before searching (local lists too)
  preload: false,           // load on open, before typing (with minQueryLength)
  debounce: 250,
  cache: true,

  theme: 'light',           // light, dark, auto, paper, ocean, contrast, minimal, midnight
  size: 'md',               // sm, md, lg
  lang: 'en',               // 'en' or 'ar'
  labels: {},               // replace any text: { noResults: 'Nothing here' }
  dir: null,
  maxHeight: 280,
  dropdownWidth: null,      // px, 'auto' to fit the longest option, or null to match the field
  width: null,              // '320px', '100%'
  className: '',            // extra classes on the field
  dropdownClass: '',        // extra classes on the dropdown
  controlClass: '',         // extra classes on the box that shows the value
  debug: false,             // log every event to the console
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

Without `{query}` in the URL, `q` and `page` are added for you. `params` adds more, and a POST sends them as JSON:

```js
new GhostSelect('#user', {
  url: '/api/users',                                   // GET /api/users?q=ab&page=1&team=5
  params: (query, page) => ({ team: teamId }),
});

new GhostSelect('#product', {
  url: '/api/products/search',
  fetchOptions: { method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken } },
  params: { scope: 'active' },                         // body: {"q":"ab","page":1,"scope":"active"}
});
```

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

## Methods

| Method | Description |
| --- | --- |
| `getValue()` | The value (single) or values (multiple) |
| `getSelected()`, `getText()` | The chosen options, or their labels |
| `isSelected(value)` | |
| `setValue(value, { silent })` | Set the selection; fires `change` unless silent |
| `select(value)`, `deselect(value)` | Return `false` when the option is disabled, over `max`, or a listener cancelled it |
| `selectAll({ visible })`, `deselectAll()`, `clear()` | `visible: true` selects only the options the search shows |
| `getOptions()`, `getOption(value)` | |
| `setOptions(list)`, `addOption(option)`, `removeOption(value)`, `clearOptions()` | Change the options at any time |
| `updateOption(value, changes)` | Change a label, group, data or disabled state in place |
| `disableOption(value)`, `enableOption(value)` | |
| `createOption(text)` | Create and select an option |
| `open()`, `close()`, `toggle()`, `focus()` | `isOpen` tells you whether the list is open |
| `searchFor(text)` | Open the list and search |
| `reload()` | Remote: forget cached results and load again |
| `refresh()` | Re-read the native `<select>` after you change it in HTML |
| `enable()`, `disable()`, `setTheme(theme)`, `setPlaceholder(text)` | |
| `destroy()` | Puts the original `<select>` back |

Most methods return the select, so calls chain: `city.setValue('dxb').open()`.

## Events

```js
const tags = new GhostSelect('#tags', { multiple: true });

tags.on('select', option => console.log('added', option.label));
tags.on('select deselect', (option, select) => save(select.getValue()));   // several at once
tags.once('open', () => console.log('opened for the first time'));
tags.on('*', (name, payload) => console.log(name, payload));                // every event
tags.off('select');                                                          // stop listening
```

### Stop something before it happens

The events ending in **-ing** fire first. Call `event.preventDefault()` or return `false` to stop the action.

```js
// ask before removing a tag
tags.on('deselecting', event => {
  if (!confirm(`Remove ${event.option.label}?`)) event.preventDefault();
});

// keep the list open while a form loads
tags.on('closing', event => { if (event.reason === 'outside' && busy) return false; });

// change what gets created from typed text
tags.on('creating', event => { event.text = event.text.trim().toLowerCase(); });
```

| Event | Fires | Payload | Can stop it |
| --- | --- | --- | --- |
| `opening`, `open` | Before and after the list opens | event, select | `opening` |
| `closing`, `close` | Before and after it closes | `{ reason }`: `select`, `escape`, `tab`, `outside`, `toggle` or `api` | `closing` |
| `selecting`, `select` | Before and after an option is chosen | `{ value, option }`, then the option | `selecting` |
| `deselecting`, `deselect` | Before and after an option is removed | `{ value, option }`, then the option | `deselecting` |
| `clearing`, `clear` | Before and after everything is removed | `{ options }`, then the removed options | `clearing` |
| `creating`, `create` | Before and after a typed option is created | `{ text }` (you can change it), then the option | `creating` |
| `change` | The value changed | the value | |
| `limit` | Someone tried to choose more than `max` | `{ max, value, option }` | |
| `highlight` | The highlighted option changed (keyboard or mouse) | the option | |
| `search` | The search text changed | the text | |
| `loading`, `load`, `error` | A remote request started, finished or failed | `{ query, page }`, `{ query, page, options, more }`, `{ message, error }` | |
| `update` | The options changed | all options | |
| `focus`, `blur` | The field gained or lost focus | select | |
| `ready`, `destroy` | | select | |

### DOM events

Every event is also fired on the `<select>` as a DOM event named `gs:` plus the event name. It bubbles, and the payload is in `event.detail`. So you can listen without a reference to the select, from jQuery, Alpine or Livewire. The -ing events can be stopped from here too.

```js
document.addEventListener('gs:change', e => console.log(e.target.name, e.detail));
document.querySelector('#city').addEventListener('gs:selecting', e => {
  if (e.detail.value === 'closed') e.preventDefault();
});
$('#tags').on('gs:select', e => console.log(e.detail.label));   // jQuery
```

```html
<select x-on:gs:select="added = $event.detail.label" data-ghost-select>…</select>   <!-- Alpine -->
```

The native select also fires the usual `input` and `change` events, so `wire:model` and form libraries keep working.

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

## Use with AI assistants

- **Skill:** `npx skills add White-GH05T/ghost-select` installs a skill that tells Claude Code, Cursor and other coding agents when and how to use ghostSelect.
- **In your project:** the package ships an `AGENTS.md`, so agents read the real API from `node_modules/@white_ghost/ghost-select/AGENTS.md` instead of guessing.
- **Docs for AI tools:** [ghost-select.vercel.app/llms.txt](https://ghost-select.vercel.app/llms.txt).

## Development

```bash
npm install
npm run build      # dist/
npm test           # browser tests with Playwright, including modals
npm run site       # demo site in www/
```

## License

MIT © [Abdul Rahman M](https://www.abdrahman.in)
