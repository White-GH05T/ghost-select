// Browser tests: run the built package in Chromium with Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const CITIES = Array.from({ length: 45 }, (_, i) => ({ id: i + 1, name: i === 0 ? 'Dubai' : i === 1 ? 'Doha' : `City ${i + 1}` }));
let server, browser, base, apiHits = [];

before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/cities') {
      // a Laravel-style paginated response: { data, current_page, last_page, next_page_url }
      apiHits.push(url.search);
      if (url.searchParams.get('q') === 'boom') { res.writeHead(500).end('{}'); return; }
      const q = (url.searchParams.get('q') || '').toLowerCase(), page = +url.searchParams.get('page') || 1;
      const all = CITIES.filter(c => c.name.toLowerCase().includes(q)), per = 20, last = Math.max(1, Math.ceil(all.length / per));
      const body = { data: all.slice((page - 1) * per, page * per), current_page: page, last_page: last, next_page_url: page < last ? `/api/cities?page=${page + 1}` : null };
      setTimeout(() => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body)), 60);
      return;
    }
    const path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
    let body;
    try { body = await readFile(path); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body);
  });
  await new Promise(r => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open(path = '/test/fixture.html') {
  const p = await browser.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(`${base}${path}`);
  await p.waitForFunction(() => window.ready);
  return p;
}
const texts = (p, sel) => p.$$eval(sel, els => els.map(e => e.textContent.trim()));

test('single select from a native <select>: groups, placeholder, label, sync and change events', async () => {
  const p = await open();
  const r = await p.evaluate(() => ({
    placeholder: city.values.textContent, labelled: document.getElementById(city.focusEl.getAttribute('aria-labelledby')).textContent,
    role: city.focusEl.getAttribute('role'), nativeHidden: getComputedStyle(document.getElementById('city')).opacity,
  }));
  assert.deepEqual(r, { placeholder: 'Choose a city', labelled: 'City', role: 'combobox', nativeHidden: '0' });
  await p.click('#city + * , .gs-single .gs-control');
  assert.deepEqual(await texts(p, '.gs-single .gs-group'), ['UAE', 'Brazil']);
  assert.equal(await p.getAttribute('.gs-single .gs-option[data-value="rio"]', 'aria-disabled'), 'true');
  await p.click('.gs-single .gs-option[data-value="auh"]');
  const after = await p.evaluate(() => ({ value: city.getValue(), native: document.getElementById('city').value, shown: city.values.textContent, changes, open: city.isOpen, form: new FormData(document.getElementById('form')).get('city') }));
  assert.deepEqual(after, { value: 'auh', native: 'auh', shown: 'Abu Dhabi', changes: ['auh'], open: false, form: 'auh' });
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('keyboard: open, search ignoring accents, highlight, Enter, Escape', async () => {
  const p = await open();
  await p.focus('.gs-single .gs-control');
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement === city.search), true, 'search box gets focus');
  await p.keyboard.type('sao');
  assert.deepEqual(await texts(p, '.gs-single .gs-option'), ['São Paulo']);
  assert.equal(await p.innerHTML('.gs-single .gs-option-label'), '<mark>São</mark> Paulo');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => city.getValue()), 'sao');
  assert.equal(await p.evaluate(() => document.activeElement === city.control), true, 'focus returns to the control');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => [city.isOpen, city.getValue()].join()), 'false,sao');
  await p.close();
});

test('multiple: chips, toggle, Backspace, max, hideSelected and maxChips', async () => {
  const p = await open();
  assert.deepEqual(await texts(p, '.gs-multiple .gs-chip'), ['PHP']);
  await p.click('.gs-multiple .gs-control');
  await p.click('.gs-multiple .gs-option[data-value="js"]');
  await p.click('.gs-multiple .gs-option[data-value="py"]');
  assert.equal(await p.evaluate(() => tags.isOpen), true, 'stays open for more picks');
  assert.deepEqual(await p.evaluate(() => [...document.getElementById('tags').selectedOptions].map(o => o.value)), ['php', 'js', 'py']);
  await p.keyboard.press('Backspace');
  assert.deepEqual(await p.evaluate(() => tags.getValue()), ['php', 'js']);
  await p.click('.gs-multiple .gs-chip[data-value="php"] .gs-chip-remove');
  assert.deepEqual(await p.evaluate(() => tags.getValue()), ['js']);
  const r = await p.evaluate(() => {
    const m = new GS(Object.assign(document.createElement('select'), { multiple: true }), { options: ['a', 'b', 'c', 'd'], max: 2, maxChips: 1, hideSelected: true });
    document.getElementById('spare').append(m.wrap);
    m.setValue(['a', 'b', 'c']);
    m.open();
    return { value: m.getValue(), chips: [...m.values.querySelectorAll('.gs-chip')].map(c => c.textContent), more: m.values.querySelector('.gs-more')?.textContent,
      listed: [...m.list.querySelectorAll('.gs-option')].map(o => o.dataset.value), disabled: [...m.list.querySelectorAll('[aria-disabled=true]')].map(o => o.dataset.value),
      hint: m.list.querySelector('.gs-hint')?.textContent };
  });
  assert.deepEqual(r, { value: ['a', 'b'], chips: ['a'], more: '+1 more', listed: ['c', 'd'], disabled: ['c', 'd'], hint: 'You can choose up to 2' });
  await p.close();
});

test('create tags by typing, with a comma or Enter, and with a create function', async () => {
  const p = await open();
  await p.evaluate(() => {
    const s = document.createElement('select'); s.multiple = true; s.name = 'skills[]'; s.id = 'skills';
    document.getElementById('form').append(s);
    window.sk = new GS(s, { options: ['Laravel'], create: true });
  });
  await p.click('#skills ~ * , .gs-multiple:last-of-type .gs-control');
  await p.evaluate(() => sk.input.focus());
  await p.keyboard.type('Vue,React,');
  await p.keyboard.type('laravel');
  assert.deepEqual(await p.evaluate(() => [...sk.list.querySelectorAll('.gs-option')].map(o => o.textContent)), ['Laravel'], 'no "Add" entry for an existing option');
  await p.keyboard.press('Enter');
  await p.keyboard.type('Alpine');
  assert.equal(await p.evaluate(() => sk.list.querySelector('.gs-create').textContent), 'Add “Alpine”');
  await p.keyboard.press('Enter');
  const r = await p.evaluate(() => ({ value: sk.getValue(), form: new FormData(document.getElementById('form')).getAll('skills[]') }));
  assert.deepEqual(r, { value: ['Vue', 'React', 'Laravel', 'Alpine'], form: ['Vue', 'React', 'Laravel', 'Alpine'] });
  const fn = await p.evaluate(async () => {
    const t = new GS(document.createElement('select'), { multiple: true, create: async text => ({ value: `new:${text.toLowerCase()}`, label: text.toUpperCase() }) });
    await t.createOption('Rust');
    return { value: t.getValue(), label: t.getSelected()[0].label };
  });
  assert.deepEqual(fn, { value: ['new:rust'], label: 'RUST' });
  await p.close();
});

test('remote data: Laravel pagination, debounce, infinite scroll, cache and errors', async () => {
  const p = await open();
  apiHits = [];
  await p.evaluate(() => {
    const s = document.createElement('select'); s.id = 'remote'; s.name = 'city_id';
    document.getElementById('form').append(s);
    window.rm = new GS(s, { url: '/api/cities?q={query}&page={page}', map: c => ({ value: c.id, label: c.name }), debounce: 100 });
  });
  await p.evaluate(() => rm.open());
  await p.waitForFunction(() => rm.list.querySelectorAll('.gs-option').length === 20);
  await p.evaluate(() => { rm.list.scrollTop = rm.list.scrollHeight; rm.list.dispatchEvent(new Event('scroll')); });
  await p.waitForFunction(() => rm.list.querySelectorAll('.gs-option').length === 40);
  assert.deepEqual(apiHits, ['?q=&page=1', '?q=&page=2']);
  apiHits = [];
  await p.evaluate(() => rm.search.focus());
  await p.keyboard.type('do', { delay: 20 });
  assert.equal(await p.evaluate(() => rm.list.querySelector('.gs-loading')?.textContent), 'Loading…');
  await p.waitForFunction(() => !rm.list.querySelector('.gs-loading'));
  assert.deepEqual(apiHits, ['?q=do&page=1'], 'typing is debounced into one request');
  assert.deepEqual(await texts(p, '#gs-' + await p.evaluate(() => rm.id.slice(3)) + '-list .gs-option'), ['Doha']);
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => ({ v: rm.getValue(), native: document.getElementById('remote').value, label: rm.values.textContent })), { v: '2', native: '2', label: 'Doha' });
  apiHits = [];
  await p.evaluate(() => { rm.open(); rm.setQuery('do'); });
  assert.deepEqual(apiHits, [], 'a repeated search comes from the cache');
  await p.evaluate(() => rm.setQuery('boom'));
  await p.waitForFunction(() => rm.list.querySelector('.gs-error'));
  assert.equal(await p.evaluate(() => rm.list.querySelector('.gs-error').textContent), 'Could not load results. Try again.');
  const viaLoad = await p.evaluate(async () => {
    const l = new GS(document.createElement('select'), { minQueryLength: 2, load: async q => [{ value: 1, label: `Result for ${q}` }], debounce: 0 });
    document.getElementById('spare').append(l.wrap);
    l.open();
    const hint = l.list.textContent;
    l.setQuery('ab');
    await new Promise(r => setTimeout(r, 30));
    return { hint, result: l.list.querySelector('.gs-option')?.textContent };
  });
  assert.deepEqual(viaLoad, { hint: 'Type at least 2 characters to search', result: 'Result for ab' });
  await p.close();
});

test('custom templates for options, chips, groups and the empty state', async () => {
  const p = await open();
  const r = await p.evaluate(() => {
    const u = new GS(document.createElement('select'), {
      multiple: true,
      options: [{ value: 'u1', label: 'Aisha', data: { role: 'Admin' } }, { value: 'u2', label: 'Omar', data: { role: 'Editor' }, className: 'vip' }],
      searchFields: ['label', 'role'],
      render: {
        option: (o, { highlight }, { escape }) => `<b class="avatar">${escape(o.label[0])}</b><span>${highlight(o.label)}</span><small>${escape(o.data.role)}</small>`,
        item: (o, { escape }) => `<i>${escape(o.label)}</i>`,
        empty: q => { const el = document.createElement('em'); el.textContent = `Nobody called ${q}`; return el; },
      },
    });
    document.getElementById('spare').append(u.wrap);
    u.open();
    const first = u.list.querySelector('.gs-option').innerHTML, vip = u.list.querySelector('.vip')?.dataset.value;
    u.setQuery('editor');
    const byRole = [...u.list.querySelectorAll('.gs-option')].map(o => o.dataset.value);
    u.setQuery('zzz');
    const empty = u.list.textContent;
    u.setValue(['u1']);
    return { first, vip, byRole, empty, chip: u.values.querySelector('.gs-chip-label').innerHTML };
  });
  assert.deepEqual(r, { first: '<b class="avatar">A</b><span>Aisha</span><small>Admin</small>', vip: 'u2', byRole: ['u2'], empty: 'Nobody called zzz', chip: '<i>Aisha</i>' });
  await p.close();
});

test('dynamic options and outside changes', async () => {
  const p = await open();
  const r = await p.evaluate(() => {
    tags.addOption([{ value: 'rs', label: 'Rust' }, 'Kotlin']);
    tags.setValue(['rs', 'Kotlin']);
    const a = { v: tags.getValue(), native: [...document.getElementById('tags').selectedOptions].map(o => o.value) };
    tags.removeOption('rs');
    const b = tags.getValue();
    tags.setOptions([{ value: 'x', label: 'X', selected: true }], { keepSelected: false });
    const c = tags.getValue();
    const sel = document.getElementById('city');
    sel.value = 'shj'; sel.dispatchEvent(new Event('change'));
    return { a, b, c, outside: city.getValue(), shown: city.values.textContent };
  });
  assert.deepEqual(r, { a: { v: ['rs', 'Kotlin'], native: ['rs', 'Kotlin'] }, b: ['Kotlin'], c: ['x'], outside: 'shj', shown: 'Sharjah' });
  await p.close();
});

test('required: invalid form submit marks the field and focuses it', async () => {
  const p = await open();
  await p.evaluate(() => document.getElementById('form').addEventListener('submit', e => { e.preventDefault(); window.sent = true; }));
  await p.click('#submit');
  const r = await p.evaluate(() => ({ sent: !!window.sent, invalid: city.wrap.classList.contains('gs-invalid'), focused: document.activeElement === city.control }));
  assert.deepEqual(r, { sent: false, invalid: true, focused: true });
  await p.evaluate(() => city.setValue('dxb'));
  await p.click('#submit');
  assert.deepEqual(await p.evaluate(() => ({ sent: !!window.sent, invalid: city.wrap.classList.contains('gs-invalid') })), { sent: true, invalid: false });
  await p.close();
});

test('in a Bootstrap-style modal: not clipped or covered, keeps focus, Escape closes only the dropdown', async () => {
  const p = await open('/test/modal.html');
  await p.click('#modal .gs-control');
  const r = await p.evaluate(() => {
    const opt = ms.list.querySelectorAll('.gs-option')[5], box = opt.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + 10, box.top + box.height / 2);
    const body = document.querySelector('.modal-body').getBoundingClientRect();
    return { hitIsOption: hit === opt || opt.contains(hit), belowBody: box.top > body.bottom, focused: document.activeElement === ms.search, inModal: document.getElementById('modal').contains(ms.dropdown) };
  });
  assert.deepEqual(r, { hitIsOption: true, belowBody: true, focused: true, inModal: true });
  await p.keyboard.type('Item 33');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => ms.getValue()), 'i33');
  await p.click('#modal .gs-control');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(() => ({ open: ms.isOpen, modalClosed: window.modalClosed })), { open: false, modalClosed: false });
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('in a <dialog> opened with showModal()', async () => {
  const p = await open('/test/modal.html');
  await p.evaluate(() => document.getElementById('dlg').showModal());
  await p.click('#dlg .gs-control');
  const r = await p.evaluate(() => {
    const opt = ds.list.querySelectorAll('.gs-option')[4], box = opt.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + 10, box.top + box.height / 2);
    return { hitIsOption: hit === opt || opt.contains(hit), focused: document.activeElement === ds.search };
  });
  assert.deepEqual(r, { hitIsOption: true, focused: true });
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => [ds.getValue(), document.getElementById('dlg').open].join()), 'c2,true');
  await p.close();
});

test('holds up against framework resets', async () => {
  const p = await open('/test/frameworks.html');
  await p.click('.gs-control');
  const r = await p.evaluate(() => {
    const dd = getComputedStyle(fs.dropdown), ctl = fs.control.getBoundingClientRect(), d = fs.dropdown.getBoundingClientRect();
    return {
      ddPadding: dd.paddingTop, ddBorder: dd.borderTopWidth, alignedLeft: Math.round(d.left) === Math.round(ctl.left), below: d.top >= ctl.bottom,
      chipRadius: getComputedStyle(fs.values.querySelector('.gs-chip')).borderTopLeftRadius !== '0px',
      inputHeight: parseFloat(getComputedStyle(fs.input).height) < 40, optDisplay: getComputedStyle(fs.list.querySelector('.gs-option')).display,
      removeCase: getComputedStyle(fs.values.querySelector('.gs-chip-remove')).textTransform,
    };
  });
  assert.deepEqual(r, { ddPadding: '0px', ddBorder: '1px', alignedLeft: true, below: true, chipRadius: true, inputHeight: true, optDisplay: 'flex', removeCase: 'none' });
  await p.close();
});

test('script tag only: adds its own CSS and auto-inits from data attributes', async () => {
  const p = await open('/test/nocss.html');
  const r = await p.evaluate(() => {
    const s = GhostSelect.get('select');
    return { style: document.head.firstElementChild.id, theme: s.wrap.dataset.gsTheme, placeholder: s.values.textContent, radius: getComputedStyle(s.wrap).getPropertyValue('--gs-radius').trim() };
  });
  assert.deepEqual(r, { style: 'ghost-select-styles', theme: 'dark', placeholder: 'Pick a fruit', radius: '8px' });
  await p.close();
});

test('Arabic, right to left, disable and destroy', async () => {
  const p = await open();
  const r = await p.evaluate(() => {
    const a = new GS(document.createElement('select'), { lang: 'ar', options: ['دبي', 'الشارقة'] });
    document.getElementById('spare').append(a.wrap);
    a.open();
    a.setQuery('xyz');
    const out = { dir: getComputedStyle(a.wrap).direction, empty: a.list.textContent, placeholder: a.values.textContent };
    a.close();
    city.disable();
    city.open();
    out.disabledOpen = city.isOpen;
    city.enable();
    const native = document.getElementById('city');
    city.destroy();
    out.restored = { visible: !native.classList.contains('gs-native'), wrapper: !!document.querySelector('#city')?.closest('.gs'), instance: !!native.ghostSelect };
    return out;
  });
  assert.deepEqual(r, { dir: 'rtl', empty: 'لا توجد نتائج', placeholder: 'اختر…', disabledOpen: false, restored: { visible: true, wrapper: false, instance: false } });
  await p.close();
});
