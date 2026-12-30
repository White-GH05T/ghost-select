import GhostSelect from '/dist/ghost-select.js';

/* ---------- shared data ---------- */

const COUNTRIES = {
  'Middle East': ['United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Oman', 'Kuwait', 'Bahrain', 'Jordan', 'Egypt'],
  'South Asia': ['India', 'Pakistan', 'Sri Lanka', 'Bangladesh', 'Nepal'],
  Europe: ['United Kingdom', 'France', 'Germany', 'España', 'Österreich', 'Ireland', 'Italy'],
  Americas: ['United States', 'Canada', 'México', 'Brasil', 'São Paulo State', 'Perú'],
  'Asia Pacific': ['Japan', 'Singapore', 'Malaysia', 'Australia', 'New Zealand'],
};
const slug = n => n.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\W+/g, '-');
const COUNTRY_OPTIONS = Object.entries(COUNTRIES).flatMap(([group, names]) => names.map(n => ({ value: slug(n), label: n, group })));
const SKILLS = ['Laravel', 'Vue', 'React', 'Alpine.js', 'Livewire', 'Tailwind CSS', 'Node.js', 'Python'];

const PEOPLE = [
  ['Aisha Rahman', 'Product designer', '#7c3aed', 'online'], ['Omar Haddad', 'Backend developer', '#0e7c86', 'away'],
  ['Priya Nair', 'Frontend developer', '#d35400', 'online'], ['Lucas Silva', 'Designer', '#2471a3', 'offline'],
  ['Fatima Ali', 'QA engineer', '#c2185b', 'online'], ['Chen Wei', 'DevOps', '#1e8449', 'away'], ['Sara Khan', 'Project manager', '#6c3483', 'online'],
].map(([name, role, color, status], i) => ({ value: `u${i + 1}`, label: name, data: { role, color, status } }));
const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2);
const statusColor = { online: '#22c55e', away: '#f59e0b', offline: '#9ca3af' };
const personTemplate = {
  option: (o, { highlight }, { escape }) => `<span class="avatar" style="background:${escape(o.data.color)}">${escape(initials(o.label))}</span>
    <span class="person"><span>${highlight(o.label)}</span><small>${escape(o.data.role)}</small></span>
    <span class="dot" style="background:${statusColor[o.data.status]}" title="${escape(o.data.status)}"></span>`,
  item: (o, { escape }) => `<span class="avatar" style="background:${escape(o.data.color)};width:18px;height:18px;font-size:9px">${escape(initials(o.label))}</span>${escape(o.label)}`,
};

// a simulated API: 1,000 products, 20 per page, 350 ms delay, Laravel paginator shape
const ADJ = ['Compact', 'Wireless', 'Smart', 'Classic', 'Pro', 'Eco', 'Ultra', 'Mini', 'Portable', 'Studio'];
const NOUN = ['Speaker', 'Lamp', 'Keyboard', 'Backpack', 'Kettle', 'Monitor', 'Chair', 'Headphones', 'Bottle', 'Camera'];
const PRODUCTS = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `${ADJ[i % 10]} ${NOUN[Math.floor(i / 10) % 10]} ${Math.floor(i / 100) + 1}`, price: 9 + (i * 37) % 300 }));
const fakeApi = (query, { page, signal }) => new Promise((resolve, reject) => {
  const t = setTimeout(() => {
    const q = query.toLowerCase();
    const all = PRODUCTS.filter(p => p.name.toLowerCase().includes(q));
    resolve({ data: all.slice((page - 1) * 20, page * 20).map(p => ({ value: p.id, label: p.name, data: p })), current_page: page, last_page: Math.max(1, Math.ceil(all.length / 20)) });
  }, 350);
  signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); });
});
const priceTemplate = { option: (o, { highlight }, { escape }) => `<span class="gs-option-label">${highlight(o.label)}</span><small style="opacity:.7">AED ${escape(o.data.price)}</small>` };

const THEMES = [['light', '#fff'], ['dark', '#17191f'], ['auto', 'linear-gradient(90deg,#fff 50%,#17191f 50%)'], ['paper', '#fbf8f1'],
  ['ocean', '#e1f1f4'], ['contrast', '#000'], ['minimal', 'transparent'], ['midnight', '#0d1424']];

/* ---------- playground ---------- */

const SOURCES = {
  countries: { label: 'Country', id: 'country', name: 'country', plural: 'countries', template: false, note: '31 countries in 5 groups, from a local array. Search ignores accents: try “sao”.' },
  skills: { label: 'Skills', id: 'skills', name: 'skill', plural: 'skills', template: false, note: 'A plain list of strings.' },
  team: { label: 'Assign to', id: 'assignee', name: 'user_id', plural: 'user_ids', template: true, note: 'Objects with extra data. Search also looks in the role: try “design”.' },
  api: { label: 'Product', id: 'product', name: 'product_id', plural: 'product_ids', template: true, note: '1,000 products, 20 per page, from a simulated API with a 350 ms delay. Scroll the list to load more.' },
};

const opts = document.getElementById('pg-opts');
const stage = document.getElementById('pg-stage');
const holder = document.getElementById('pg-holder');
const pgForm = document.getElementById('pg-form');
const result = document.getElementById('pg-result');
const valueOut = document.getElementById('pg-value');
const log = document.getElementById('pg-log');
const codeOut = document.getElementById('pg-code');
const addBtn = document.getElementById('pg-add');
let current = null;   // { inst, source, multiple }
let tab = 'js';
let added = 0;

document.getElementById('pg-themes').innerHTML = THEMES.map(([t, c], i) =>
  `<label><input type="radio" name="theme" value="${t}"${i === 0 ? ' checked' : ''}><span><i style="background:${c}"></i>${t}</span></label>`).join('');

function readState() {
  const f = new FormData(opts);
  const on = n => f.get(n) === 'on';
  const num = n => (f.get(n) === '' || f.get(n) == null ? null : Number(f.get(n)));
  const tri = n => (f.get(n) === '' ? null : f.get(n) === 'true');
  const source = f.get('source');
  return {
    source, template: on('template') && SOURCES[source].template,
    multiple: on('multiple'), max: num('max'), maxChips: num('maxChips'), multiline: on('multiline'), hideSelected: on('hideSelected'),
    create: on('create'), closeOnSelect: tri('closeOnSelect'), clearable: tri('clearable'),
    blockRemove: on('blockRemove'), selectOnClose: on('selectOnClose'), minOptionsForSearch: num('minOptionsForSearch') ?? 0,
    searchable: on('searchable'), minQueryLength: num('minQueryLength') ?? 0, debounce: num('debounce') ?? 250, preload: on('preload'),
    required: on('required'), disabled: on('disabled'), placeholder: (f.get('placeholder') || '').trim(),
    theme: f.get('theme'), size: f.get('size'), lang: f.get('lang'), maxHeight: num('maxHeight') ?? 280,
    separators: f.get('separators') ?? ',', autoWidth: on('autoWidth'),
  };
}

/** Turns the state into GhostSelect options. Only what differs from the defaults is set. */
function toOptions(s) {
  const o = {};
  if (s.source === 'countries') o.options = COUNTRY_OPTIONS;
  if (s.source === 'skills') o.options = SKILLS;
  if (s.source === 'team') { o.options = PEOPLE; o.searchFields = ['label', 'role']; if (s.template) o.render = personTemplate; }
  if (s.source === 'api') { o.load = fakeApi; if (s.template) o.render = priceTemplate; }
  if (s.multiple) {
    if (s.max) o.max = s.max;
    if (s.maxChips) o.maxChips = s.maxChips;
    if (s.multiline) o.multiline = true;
    if (s.hideSelected) o.hideSelected = true;
  }
  if (s.create) o.create = true;
  if (s.create && s.multiple && s.separators !== ',') o.createDelimiter = [...s.separators];
  if (s.minQueryLength) o.minQueryLength = s.minQueryLength;
  if (s.autoWidth) o.dropdownWidth = 'auto';
  if (s.closeOnSelect !== null) o.closeOnSelect = s.closeOnSelect;
  if (s.clearable !== null) o.clearable = s.clearable;
  if (!s.searchable) o.searchable = false;
  if (!s.multiple && s.selectOnClose) o.selectOnClose = true;
  if (!s.multiple && s.minOptionsForSearch) o.minOptionsForSearch = s.minOptionsForSearch;
  if (s.source === 'api') {
    if (s.debounce !== 250) o.debounce = s.debounce;
    if (s.preload) o.preload = true;
  }
  if (s.placeholder) o.placeholder = s.placeholder;
  if (s.theme !== 'light') o.theme = s.theme;
  if (s.size !== 'md') o.size = s.size;
  if (s.lang !== 'en') o.lang = s.lang;
  if (s.maxHeight !== 280) o.maxHeight = s.maxHeight;
  return o;
}

function logEvent(name, detail = '') {
  const li = document.createElement('li');
  const b = document.createElement('b');
  b.textContent = name;
  li.append(b, detail);
  // typing fires search on every key: keep one line for it
  if (name === 'search' && log.firstElementChild?.firstElementChild?.textContent === 'search') log.firstElementChild.replaceWith(li);
  else log.prepend(li);
  while (log.children.length > 7) log.lastElementChild.remove();
}

function showValue() {
  valueOut.textContent = current ? JSON.stringify(current.inst.getValue()) : '';
}

function build() {
  const s = readState();
  const src = SOURCES[s.source];
  // keep the selection when only other options change
  const keep = current && current.source === s.source ? current.inst.getSelected() : [];
  if (current) current.inst.destroy();
  holder.replaceChildren();
  result.textContent = '';

  const sel = document.createElement('select');
  sel.id = 'pg-field';
  sel.name = s.multiple ? `${src.plural}[]` : src.name;
  sel.multiple = s.multiple;
  sel.required = s.required;
  sel.disabled = s.disabled;
  holder.append(sel);
  document.getElementById('pg-label').textContent = src.label;

  const inst = new GhostSelect(sel, toOptions(s));
  current = { inst, source: s.source };
  if (keep.length) {
    if (s.source === 'api') keep.forEach(o => inst.addOption(o, { silent: true }));
    inst.setValue(s.multiple ? keep.map(o => o.value) : keep[0].value, { silent: true });
  }
  inst.on('change', v => { logEvent('change', JSON.stringify(v)); showValue(); });
  inst.on('select', o => logEvent('select', o.label));
  inst.on('deselect', o => o && logEvent('deselect', o.label));
  inst.on('clear', () => logEvent('clear'));
  inst.on('create', o => logEvent('create', `“${o.label}”`));
  inst.on('open', () => logEvent('open'));
  inst.on('close', () => logEvent('close'));
  inst.on('search', q => logEvent('search', `“${q}”`));
  inst.on('load', e => logEvent('load', `page ${e.page}, ${e.options.length} results${e.more ? ', more to load' : ''}`));
  inst.on('error', e => logEvent('error', e.message));
  inst.on('limit', e => logEvent('limit', `max ${e.max}`));
  inst.on('focus', () => logEvent('focus'));
  inst.on('blur', () => logEvent('blur'));
  if (s.blockRemove) {
    // a cancelable event: stop the removal before it happens
    inst.on('deselecting', e => { e.preventDefault(); logEvent('deselecting', `${e.option.label}: stopped`); result.textContent = `A deselecting listener stopped “${e.option.label}” from being removed.`; });
    inst.on('clearing', e => { e.preventDefault(); logEvent('clearing', 'stopped'); result.textContent = 'A clearing listener stopped the clear button.'; });
  }

  stage.dataset.stage = s.theme;
  stage.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
  addBtn.disabled = s.source === 'api';
  addBtn.title = s.source === 'api' ? 'API results come from the server' : '';
  document.getElementById('pg-source-note').textContent = src.note;
  // dim the options that don't apply right now
  const applies = { multiple: s.multiple, single: !s.multiple, api: s.source === 'api', template: src.template, tags: s.multiple && s.create };
  for (const el of opts.querySelectorAll('[data-needs]')) {
    const ok = applies[el.dataset.needs];
    el.classList.toggle('is-off', !ok);
    el.querySelectorAll('input').forEach(i => { i.disabled = !ok; });
  }
  showValue();
  renderCode(s);
}

/* ---------- generated code ---------- */

function jsCode(s) {
  const src = SOURCES[s.source];
  const L = [];
  if (s.source === 'countries') L.push("options: countries,   // [{ value: 'united-arab-emirates', label: 'United Arab Emirates', group: 'Middle East' }, …]");
  if (s.source === 'skills') L.push(`options: [${SKILLS.slice(0, 4).map(x => `'${x}'`).join(', ')}, …],`);
  if (s.source === 'team') L.push("options: people,      // [{ value: 'u1', label: 'Aisha Rahman', data: { role, color, status } }, …]", "searchFields: ['label', 'role'],");
  if (s.source === 'api') {
    L.push("url: '/api/products?q={query}&page={page}',   // Laravel: Product::where(…)->paginate(20)");
    if (s.template) L.push('map: p => ({ value: p.id, label: p.name, data: p }),');
  }
  const o = toOptions(s);
  for (const k of ['max', 'maxChips', 'multiline', 'hideSelected', 'create', 'closeOnSelect', 'clearable', 'searchable', 'minOptionsForSearch', 'selectOnClose', 'createDelimiter', 'dropdownWidth', 'minQueryLength', 'debounce', 'preload', 'placeholder', 'theme', 'size', 'lang', 'maxHeight']) {
    if (k in o) L.push(`${k}: ${JSON.stringify(o[k]).replace(/"/g, "'")},`);
  }
  if (s.template && s.source === 'team') {
    L.push('render: {',
      '  option: (o, { highlight }, { escape }) =>',
      "    `<span class=\"avatar\">${escape(initials(o.label))}</span> ${highlight(o.label)} <small>${escape(o.data.role)}</small>`,",
      '  item: (o, { escape }) => `<span class="avatar">${escape(initials(o.label))}</span> ${escape(o.label)}`,',
      '},');
  }
  if (s.template && s.source === 'api') {
    L.push('render: {', '  option: (o, { highlight }, { escape }) => `${highlight(o.label)} <small>AED ${escape(o.data.price)}</small>`,', '},');
  }
  const attrs = [s.multiple && 'multiple', s.required && 'required', s.disabled && 'disabled'].filter(Boolean).map(a => ` ${a}`).join('');
  const name = s.multiple ? `${src.plural}[]` : src.name;
  return `// <select id="${src.id}" name="${name}"${attrs}></select>
import GhostSelect from '@white_ghost/ghost-select';

const select = new GhostSelect('#${src.id}', {
${L.map(l => `  ${l}`).join('\n')}
});

select.on('change', value => console.log(value));${s.blockRemove ? `
select.on('deselecting', event => {
  if (!confirm(\`Remove \${event.option.label}?\`)) event.preventDefault();
});` : ''}`;
}

function htmlCode(s) {
  const src = SOURCES[s.source];
  const o = toOptions(s);
  const name = s.multiple ? `${src.plural}[]` : src.name;
  const old = s.multiple ? v => `@selected(in_array(${v}, old('${src.plural}', [])))` : v => `@selected(old('${src.name}') == ${v})`;
  const attr = [`name="${name}"`];
  if (s.multiple) attr.push('multiple');
  if (s.required) attr.push('required');
  if (s.disabled) attr.push('disabled');
  // options that have no data attribute go into the attribute's JSON
  const json = {};
  if ('closeOnSelect' in o) json.closeOnSelect = o.closeOnSelect;
  if ('debounce' in o) json.debounce = o.debounce;
  if (s.source === 'team') json.searchFields = ['label', 'role'];
  attr.push(Object.keys(json).length ? `data-ghost-select='${JSON.stringify(json)}'` : 'data-ghost-select');
  if (s.source === 'api') attr.push('data-url="/api/products?q={query}&page={page}"');
  const map = { placeholder: 'placeholder', theme: 'theme', size: 'size', lang: 'lang', max: 'max', maxChips: 'max-chips', minQueryLength: 'min-query-length', maxHeight: 'max-height', minOptionsForSearch: 'min-options-for-search', dropdownWidth: 'dropdown-width' };
  if (o.createDelimiter) attr.push(`data-create-delimiter="${o.createDelimiter.join('').replace(/"/g, '&quot;')}"`);
  for (const [k, a] of Object.entries(map)) if (k in o) attr.push(`data-${a}="${String(o[k]).replace(/"/g, '&quot;')}"`);
  const flags = { multiline: 'multiline', create: 'create', preload: 'preload', hideSelected: 'hide-selected', selectOnClose: 'select-on-close' };
  for (const [k, a] of Object.entries(flags)) if (o[k]) attr.push(`data-${a}`);
  if ('searchable' in o) attr.push('data-search="false"');
  if ('clearable' in o) attr.push(`data-clearable="${o.clearable}"`);

  const lines = [];
  for (let i = 0; i < attr.length; i += 3) lines.push(attr.slice(i, i + 3).join(' '));
  const open = `<select ${lines.join('\n        ')}>`;
  let body;
  const blank = s.multiple ? '' : '  <option value=""></option>\n';
  if (s.source === 'countries') {
    body = `${blank}  @foreach ($regions as $region => $countries)
    <optgroup label="{{ $region }}">
      @foreach ($countries as $code => $country)
        <option value="{{ $code }}" ${old('$code')}>{{ $country }}</option>
      @endforeach
    </optgroup>
  @endforeach`;
  } else if (s.source === 'skills') {
    body = `${blank}  @foreach ($skills as $skill)
    <option ${old('$skill')}>{{ $skill }}</option>
  @endforeach`;
  } else if (s.source === 'team') {
    body = `${blank}  @foreach ($users as $user)
    <option value="{{ $user->id }}" data-role="{{ $user->role }}" ${old('$user->id')}>{{ $user->name }}</option>
  @endforeach`;
  } else {
    body = s.multiple
      ? `  @foreach (\\App\\Models\\Product::find(old('${src.plural}', [])) as $product)
    <option value="{{ $product->id }}" selected>{{ $product->name }}</option>
  @endforeach`
      : `  @if ($product = \\App\\Models\\Product::find(old('${src.name}')))
    <option value="{{ $product->id }}" selected>{{ $product->name }}</option>
  @endif`;
  }
  const note = s.template ? '\n{{-- The custom option design is a JavaScript function: see the JavaScript tab. --}}' : '';
  return `<script src="https://cdn.jsdelivr.net/npm/@white_ghost/ghost-select@1/dist/ghost-select.min.js"></script>
${note ? `${note.trim()}\n` : ''}
${open}
${body}
</select>${s.blockRemove ? `

<script>
  document.querySelector('[name="${name}"]').addEventListener('gs:deselecting', e => {
    if (!confirm(\`Remove \${e.detail.option.label}?\`)) e.preventDefault();
  });
</script>` : ''}`;
}

function renderCode(s = readState()) {
  codeOut.textContent = tab === 'js' ? jsCode(s) : htmlCode(s);
  codeOut.setAttribute('aria-labelledby', `tab-${tab}`);
}

for (const t of ['js', 'html']) {
  document.getElementById(`tab-${t}`).addEventListener('click', () => {
    tab = t;
    for (const x of ['js', 'html']) document.getElementById(`tab-${x}`).setAttribute('aria-selected', String(x === t));
    renderCode();
  });
}
document.getElementById('pg-copy').addEventListener('click', async e => {
  try { await navigator.clipboard.writeText(codeOut.textContent); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Press Ctrl+C'; }
  setTimeout(() => { e.target.textContent = 'Copy'; }, 1600);
});

let timer = 0;
opts.addEventListener('input', e => {
  clearTimeout(timer);
  // wait while typing in text and number boxes, rebuild at once for the rest
  timer = setTimeout(build, e.target.type === 'text' || e.target.type === 'number' ? 300 : 0);
});
opts.addEventListener('reset', () => setTimeout(() => { log.replaceChildren(); build(); }));

pgForm.addEventListener('submit', e => {
  e.preventDefault();
  const data = new FormData(pgForm);
  const sent = [...data.entries()].map(([k, v]) => `${k}=${v}`).join('&');
  result.textContent = sent ? `The form sends: ${sent}` : 'The form sends nothing for this field: no value is chosen.';
});
pgForm.addEventListener('invalid', () => {
  result.textContent = 'The browser stopped the form: this field is required.';
}, true);
addBtn.addEventListener('click', () => {
  if (!current) return;
  added += 1;
  const s = readState();
  const option = { value: `new-${added}`, label: `New option ${added}` };
  if (s.source === 'countries') option.group = 'Added';
  if (s.source === 'team') option.data = { role: 'New member', color: '#555', status: 'offline' };
  current.inst.addOption(option);
  result.textContent = `Added “${option.label}” with addOption(). Open the list to see it.`;
});
document.getElementById('pg-clear').addEventListener('click', () => current?.inst.clear());

build();

/* ---------- examples ---------- */

const country = document.getElementById('country');
for (const [region, names] of Object.entries(COUNTRIES)) {
  const g = document.createElement('optgroup');
  g.label = region;
  names.forEach(n => g.append(new Option(n, slug(n))));
  country.append(g);
}
country.prepend(new Option('', ''));
country.value = '';

const show = (id, v) => { document.getElementById(id).textContent = `value: ${JSON.stringify(v)}`; };
const make = (sel, o, out) => { const s = new GhostSelect(sel, { ...o, on: { change: v => out && show(out, v) } }); if (out) show(out, s.getValue()); return s; };

make('#country', {}, 'out-country');
make('#skills', { create: true }, 'out-skills');
make('#products', { load: fakeApi, render: priceTemplate }, 'out-products');
make('#people', { options: PEOPLE, searchFields: ['label', 'role'], render: personTemplate, maxChips: 2 }, 'out-people');
make('#arabic', { lang: 'ar' });
make('#assignee', { options: PEOPLE, searchFields: ['label', 'role'], render: personTemplate });
make('#priority', { searchable: false });

const modal = document.getElementById('modal');
document.getElementById('open-modal').addEventListener('click', () => modal.showModal());
document.getElementById('close-modal').addEventListener('click', () => modal.close());

/* ---------- methods and events playground ---------- */

const EMIRATES = [['auh', 'Abu Dhabi'], ['dxb', 'Dubai'], ['shj', 'Sharjah'], ['ajm', 'Ajman'], ['uaq', 'Umm Al Quwain'], ['rak', 'Ras Al Khaimah'], ['fuj', 'Fujairah']]
  .map(([value, label]) => ({ value, label }));
const apiConsole = document.getElementById('api-console');
const apiEvents = document.getElementById('api-events');
const apiArg = document.getElementById('api-arg');
const STOPPABLE = ['opening', 'closing', 'selecting', 'deselecting', 'clearing', 'creating'];
const stops = new Set();
let api = null;

document.getElementById('api-stops').innerHTML = STOPPABLE.map(n => `<label><input type="checkbox" value="${n}"><span>${n}</span></label>`).join('');
document.getElementById('api-stops').addEventListener('change', e => { if (e.target.checked) stops.add(e.target.value); else stops.delete(e.target.value); });

const short = v => {
  if (v === api && v) return 'select (the same select, so calls chain)';
  if (v && typeof v === 'object' && 'label' in v && 'value' in v) return JSON.stringify({ value: v.value, label: v.label, ...(v.disabled ? { disabled: true } : {}) });
  if (Array.isArray(v) && v.some(x => x && typeof x === 'object' && 'label' in x)) return JSON.stringify(v.map(x => x.label));
  return v === undefined ? 'undefined' : JSON.stringify(v);
};
const quote = s => `'${String(s).replace(/'/g, "\\'")}'`;
const argList = () => apiArg.value.split(',').map(x => x.trim()).filter(Boolean);
const arg = () => apiArg.value.trim();

function logLine(list, cls, html) {
  const li = document.createElement('li');
  li.className = cls;
  li.innerHTML = html;
  list.prepend(li);
  while (list.children.length > 60) list.lastElementChild.remove();
  return li;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const summary = (name, p) => {
  if (p && typeof p === 'object' && 'preventDefault' in p) {
    const extra = p.reason ?? p.value ?? p.text ?? (p.options ? p.options.map(o => o.label).join(', ') : '');
    return extra ? String(extra) : '';
  }
  if (name === 'change') return JSON.stringify(p);
  if (name === 'limit') return `max ${p.max}, tried ${p.option.label}`;
  if (name === 'update') return `${p.length} options`;
  if (name === 'search') return `“${p}”`;
  if (name === 'highlight') return p.label ?? `create “${p.create}”`;
  if (Array.isArray(p)) return p.map(o => o.label).join(', ') || '(none)';
  if (p && typeof p === 'object' && 'label' in p) return p.label;
  return '';
};

function makeApi() {
  const sel = document.getElementById('api-select');
  api = new GhostSelect(sel, { options: EMIRATES, multiple: true, max: 5, create: true, placeholder: 'Choose emirates' });
  api.setValue(['dxb', 'auh'], { silent: true });
  for (const name of STOPPABLE) api.on(name, e => { if (stops.has(name)) e.preventDefault(); });
  api.on('*', (name, payload) => {
    if (!document.getElementById('api-noisy').checked && (name === 'highlight' || name === 'search')) return;
    const stopped = payload && typeof payload === 'object' && payload.defaultPrevented;
    logLine(apiEvents, stopped ? 'stopped' : '', `<b>${esc(name)}</b>${esc(summary(name, payload))}`);
  });
  renderValues();
}
// the same events as DOM events, heard on the document
document.addEventListener('gs:change', e => {
  if (e.target.id === 'api-select') logLine(apiEvents, 'dom', `<b>gs:change</b>DOM event on &lt;select&gt;, detail ${esc(JSON.stringify(e.detail))}`);
});

function renderValues() {
  const box = document.getElementById('api-values');
  box.innerHTML = 'Values: ' + (api ? api.getOptions() : EMIRATES).map(o => `<button type="button" data-v="${esc(o.value)}" title="${esc(o.label)}">${esc(o.value)}</button>`).join('');
}
document.getElementById('api-values').addEventListener('click', e => {
  const b = e.target.closest('button[data-v]');
  if (b) { apiArg.value = b.dataset.v; apiArg.focus(); }
});

const METHODS = [
  ['Value', [
    ['getValue()', s => s.getValue()],
    ['getText()', s => s.getText()],
    ['getSelected()', s => s.getSelected()],
    ['isSelected(arg)', s => s.isSelected(arg())],
    ['setValue([args])', s => s.setValue(argList()), () => `setValue([${argList().map(quote).join(', ')}])`],
    ['select(arg)', s => s.select(arg())],
    ['deselect(arg)', s => s.deselect(arg())],
    ['selectAll()', s => s.selectAll()],
    ['selectAll({ visible: true })', s => s.selectAll({ visible: true })],
    ['deselectAll()', s => s.deselectAll()],
    ['clear()', s => s.clear()],
  ]],
  ['Options', [
    ['getOptions()', s => s.getOptions()],
    ['getOption(arg)', s => s.getOption(arg())],
    ['addOption({ value: arg, label })', s => s.addOption({ value: arg().toLowerCase().replace(/\s+/g, '-'), label: arg() }), () => `addOption({ value: ${quote(arg().toLowerCase().replace(/\s+/g, '-'))}, label: ${quote(arg())} })`],
    ['createOption(arg)', s => s.createOption(arg())],
    ['updateOption(arg, { label })', s => s.updateOption(arg(), { label: `${s.getOption(arg())?.label ?? arg()} ✓` }), () => `updateOption(${quote(arg())}, { label: ${quote(`${api.getOption(arg())?.label ?? arg()} ✓`)} })`],
    ['disableOption(arg)', s => s.disableOption(arg())],
    ['enableOption(arg)', s => s.enableOption(arg())],
    ['removeOption(arg)', s => s.removeOption(arg())],
  ]],
  ['List', [
    ['open()', s => s.open()],
    ['close()', s => s.close()],
    ['toggle()', s => s.toggle()],
    ['searchFor(arg)', s => s.searchFor(arg())],
    ['focus()', s => s.focus()],
  ]],
  ['State', [
    ['disable()', s => s.disable()],
    ['enable()', s => s.enable()],
    ['setPlaceholder(arg)', s => s.setPlaceholder(arg())],
    ['setTheme(arg)', s => s.setTheme(arg())],
    ['isOpen', s => s.isOpen, () => 'isOpen'],
    ['destroy()', s => { s.destroy(); api = null; return undefined; }],
    ['new GhostSelect(…)', () => { if (!api) makeApi(); return 'created again'; }, () => "new GhostSelect('#api-select', { options, multiple: true, max: 5, create: true })"],
  ]],
];

document.getElementById('api-methods').innerHTML = METHODS.map(([group, list], gi) => `<div class="api-group"><h3>${group}</h3><div class="api-btns">${
  list.map(([label], i) => `<button type="button" data-m="${gi}.${i}">${esc(label)}</button>`).join('')}</div></div>`).join('');

document.getElementById('api-methods').addEventListener('click', async e => {
  const b = e.target.closest('button[data-m]');
  if (!b) return;
  const [gi, i] = b.dataset.m.split('.').map(Number);
  const [label, run, code] = METHODS[gi][1][i];
  const call = code ? code() : label.replace(/\(arg\)|\(arg, /, m => (m === '(arg)' ? `(${quote(arg())})` : `(${quote(arg())}, `));
  logLine(apiConsole, 'call', esc(`${label.startsWith('new ') ? '' : 'select.'}${call}`));
  if (!api && !label.startsWith('new ')) { logLine(apiConsole, 'err', 'The select was destroyed. Click new GhostSelect(…) to create it again.'); return; }
  try {
    let out = run(api);
    if (out instanceof Promise) out = await out;
    logLine(apiConsole, 'ret', esc(short(out)));
  } catch (err) {
    logLine(apiConsole, 'err', esc(err.message));
  }
  renderValues();
});
document.getElementById('api-console-clear').addEventListener('click', () => apiConsole.replaceChildren());
document.getElementById('api-events-clear').addEventListener('click', () => apiEvents.replaceChildren());

makeApi();
