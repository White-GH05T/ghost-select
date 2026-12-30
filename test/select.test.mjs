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

test('multiple keeps the height of a single select: extra chips fold into "+N more"', async () => {
  const p = await open();
  const r = await p.evaluate(async () => {
    const box = document.getElementById('spare');
    const names = Array.from({ length: 12 }, (_, i) => `Option number ${i + 1}`);
    const make = (opts, width = '320px') => {
      const s = new GS(Object.assign(document.createElement('select'), { multiple: !!opts.multiple }), { options: names, ...opts });
      s.wrap.style.width = width;
      box.append(s.wrap);
      return s;
    };
    const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const h = s => s.control.getBoundingClientRect().height;
    const visible = s => [...s.values.querySelectorAll('.gs-chip')].filter(c => !c.hidden).length;
    const more = s => { const m = s.values.querySelector('.gs-more'); return m && !m.hidden ? m.textContent : ''; };
    const out = {};
    for (const size of ['sm', 'md', 'lg']) {
      const single = make({ size });
      single.setValue('Option number 3');
      const multi = make({ size, multiple: true });
      const empty = h(multi);
      multi.setValue(names);
      await frame();
      out[size] = { single: h(single), empty, full: h(multi), shown: visible(multi), more: more(multi) };
    }
    // typing keeps one line and makes room for the text
    const typed = make({ multiple: true, options: ['PHP', 'Laravel', 'Vue', 'React', 'Alpine'] }, '360px');
    typed.setValue(['PHP', 'Laravel', 'Vue', 'React', 'Alpine']);
    await frame();
    const before = visible(typed);
    typed.input.focus();
    typed.input.value = 'a long search query';
    typed.input.dispatchEvent(new Event('input', { bubbles: true }));
    await frame();
    const ir = typed.input.getBoundingClientRect(), cr = typed.control.getBoundingClientRect();
    out.typing = { before, after: visible(typed), height: h(typed), inputInside: ir.right <= cr.right + 0.5 && ir.left >= cr.left - 0.5 };
    // a wider field shows more chips (resize observer)
    const grow = make({ multiple: true }, '300px');
    grow.setValue(names);
    await frame();
    const narrow = visible(grow);
    grow.wrap.style.width = '700px';
    await frame(); await frame();
    out.resize = { narrow, wide: visible(grow) };
    // one very long chip shrinks instead of overflowing
    const long = make({ multiple: true, options: ['A really long option label that cannot possibly fit in this field'] }, '200px');
    long.setValue(['A really long option label that cannot possibly fit in this field']);
    await frame();
    out.long = { fit: long.values.querySelector('.gs-chip').classList.contains('gs-chip-fit'), height: h(long),
      inside: long.values.querySelector('.gs-chip').getBoundingClientRect().right <= long.values.getBoundingClientRect().right + 0.5 };
    // in a grid or flex parent the chips must not widen the field (min-content), or the page overflows
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;width:300px';
    const flex = document.createElement('div');
    flex.style.cssText = 'display:flex;flex-direction:column;width:300px';
    box.append(grid, flex);
    out.parents = [];
    for (const parent of [grid, flex]) {
      const s = make({ multiple: true }, '');
      s.wrap.style.width = '';
      parent.append(s.wrap);
      s.setValue(names);
      await frame();
      const a = s.wrap.getBoundingClientRect().width;
      await frame(); await frame();
      out.parents.push({ width: a, again: s.wrap.getBoundingClientRect().width, height: h(s), folded: !!more(s) });
    }
    // multiline: the old behaviour, the field grows
    const tall = make({ multiple: true, multiline: true });
    tall.setValue(names);
    await frame();
    out.multiline = { height: h(tall), shown: visible(tall), more: more(tall) };
    return out;
  });
  for (const [size, px] of [['sm', 32], ['md', 40], ['lg', 48]]) {
    const s = r[size];
    assert.equal(s.single, px, `${size}: single height`);
    assert.equal(s.empty, px, `${size}: empty multiple height`);
    assert.equal(s.full, px, `${size}: multiple with 12 chips keeps the single height`);
    assert.ok(s.shown >= 1 && s.shown < 12, `${size}: some chips folded (${s.shown})`);
    assert.equal(s.more, `+${12 - s.shown} more`);
  }
  assert.equal(r.typing.height, 40);
  assert.ok(r.typing.after < r.typing.before, `typing hides chips to make room (${r.typing.before} → ${r.typing.after})`);
  assert.ok(r.typing.inputInside, 'search input stays inside the field');
  assert.ok(r.resize.wide > r.resize.narrow, `wider field shows more chips (${r.resize.narrow} → ${r.resize.wide})`);
  assert.deepEqual(r.long, { fit: true, height: 40, inside: true });
  assert.deepEqual(r.parents, [{ width: 300, again: 300, height: 40, folded: true }, { width: 300, again: 300, height: 40, folded: true }], 'grid and flex parents');
  assert.ok(r.multiline.height > 80 && r.multiline.shown === 12 && r.multiline.more === '', 'multiline grows');
  await p.close();
});

test('hovering "+N more" shows a tooltip with the folded selections', async () => {
  const p = await open();
  await p.evaluate(() => {
    const names = ['Laravel', 'Vue', 'Alpine.js', 'Livewire', 'Tailwind CSS', '<b>bold</b>'];
    const s = window.tipped = new GS(Object.assign(document.createElement('select'), { multiple: true }), { options: names });
    s.wrap.style.cssText = 'width:240px;margin-top:120px';
    document.getElementById('spare').append(s.wrap);
    s.setValue(names);
  });
  await p.waitForTimeout(50);
  const more = await p.evaluateHandle(() => tipped.values.querySelector('.gs-more'));
  await more.hover();
  await p.waitForTimeout(250);
  const r = await p.evaluate(() => {
    const tip = tipped.tip, m = tipped.values.querySelector('.gs-more');
    const shown = [...tipped.values.querySelectorAll('.gs-chip')].filter(c => !c.hidden).map(c => c.textContent);
    const t = tip.getBoundingClientRect(), mr = m.getBoundingClientRect();
    return {
      open: tip.matches(':popover-open'), role: tip.getAttribute('role'), described: m.getAttribute('aria-describedby') === tip.id,
      more: m.textContent, shown: shown.length, items: [...tip.querySelectorAll('.gs-tip-item')].map(li => li.textContent), noHtml: !tip.querySelector('b'),
      above: t.bottom <= mr.top, centred: Math.abs((t.left + t.right) / 2 - (mr.left + mr.right) / 2) < 2,
    };
  });
  assert.equal(r.open, true, 'tooltip opens in the top layer');
  assert.equal(r.role, 'tooltip');
  assert.equal(r.described, true);
  const names = ['Laravel', 'Vue', 'Alpine.js', 'Livewire', 'Tailwind CSS', '<b>bold</b>'];
  assert.equal(r.more, `+${6 - r.shown} more`);
  assert.deepEqual(r.items, names.slice(r.shown), 'lists exactly the folded selections, in order');
  assert.equal(r.noHtml, true, 'labels are escaped');
  assert.equal(r.above, true);
  assert.equal(r.centred, true);
  await p.mouse.move(5, 5);
  await p.waitForTimeout(50);
  assert.equal(await p.evaluate(() => tipped.tip.matches(':popover-open')), false, 'hides when the mouse leaves');
  // custom item templates are used in the tooltip too, and the list is capped
  const capped = await p.evaluate(async () => {
    const names = Array.from({ length: 30 }, (_, i) => `Person ${i + 1}`);
    const s = new GS(Object.assign(document.createElement('select'), { multiple: true }),
      { options: names, render: { item: (o, { escape }) => `<i class="ico"></i>${escape(o.label)}` } });
    s.wrap.style.width = '240px';
    document.getElementById('spare').append(s.wrap);
    s.setValue(names);
    for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
    s.showTip(s.values.querySelector('.gs-more'));
    await new Promise(r => setTimeout(r, 200));
    return { items: s.tip.querySelectorAll('.gs-tip-item').length, icons: s.tip.querySelectorAll('.gs-tip-item .ico').length, rest: s.tip.querySelector('.gs-tip-more')?.textContent,
      hidden: s.hiddenSelected().length };
  });
  assert.deepEqual(capped, { items: 12, icons: 12, rest: `+${capped.hidden - 12} more`, hidden: capped.hidden });
  await p.close();
});

test('clearing: the × button, clear() and the Delete key', async () => {
  const p = await open();
  const r = await p.evaluate(async () => {
    const box = document.getElementById('spare');
    const make = o => { const s = new GS(Object.assign(document.createElement('select'), { multiple: !!o.multiple }), { options: ['a', 'b', 'c'], ...o }); box.append(s.wrap); return s; };
    const out = {};
    const m = make({ multiple: true });
    m.setValue(['a', 'b']);
    const changes = [];
    m.on('change', v => changes.push(v));
    const x = m.wrap.querySelector('.gs-clear');
    out.buttonShown = !x.hidden;
    x.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    out.afterButton = m.getValue();
    out.buttonHidden = x.hidden;
    m.setValue(['c']);
    out.method = m.clear().getValue();
    out.changes = changes;
    const single = make({ searchable: false });
    single.setValue('b');
    single.focusEl.focus();
    single.focusEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    out.deleteKey = single.getValue();
    return out;
  });
  assert.deepEqual(r, { buttonShown: true, afterButton: [], buttonHidden: true, method: [], changes: [[], ['c'], []], deleteKey: '' });
  assert.deepEqual(p.errors, []);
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

test('events: cancel before they happen, from code or from DOM listeners', async () => {
  const p = await open();
  const r = await p.evaluate(async () => {
    const box = document.getElementById('spare');
    const make = (o = {}) => { const s = new GS(Object.assign(document.createElement('select'), { multiple: !!o.multiple }), { options: ['a', 'b', 'c'], ...o }); box.append(s.wrap); return s; };
    const out = {};
    // selecting: return false or preventDefault()
    const s = make({ multiple: true });
    s.on('selecting', e => (e.value === 'b' ? false : undefined));
    s.native.addEventListener('gs:selecting', e => { if (e.detail.value === 'c') e.preventDefault(); });
    out.select = [s.select('a'), s.select('b'), s.select('c'), s.getValue()];
    // deselecting and clearing
    s.on('deselecting', e => e.preventDefault());
    out.deselect = [s.deselect('a'), s.getValue()];
    s.off('deselecting');
    s.once('clearing', e => e.preventDefault());
    s.clear();
    out.clearBlocked = s.getValue();
    const cleared = [];
    s.on('clear', removed => cleared.push(...removed.map(o => o.value)));
    s.clear();
    out.cleared = [s.getValue(), cleared];
    // opening and closing
    const o2 = make();
    o2.on('opening', () => false);
    o2.open();
    out.openBlocked = o2.isOpen;
    o2.off('opening');
    const reasons = [];
    o2.on('closing', e => { reasons.push(e.reason); if (e.reason === 'api') e.preventDefault(); });
    o2.open().close();
    out.closeBlocked = o2.isOpen;
    o2.close('escape');
    out.closed = [o2.isOpen, reasons];
    // creating: change the text, or cancel
    const t = make({ multiple: true, create: true });
    t.on('creating', e => { if (e.text === 'no') e.preventDefault(); else e.text = e.text.toUpperCase(); });
    await t.createOption('vue');
    await t.createOption('no');
    out.created = t.getValue();
    return out;
  });
  assert.deepEqual(r.select, [true, false, false, ['a']]);
  assert.deepEqual(r.deselect, [false, ['a']]);
  assert.deepEqual(r.clearBlocked, ['a']);
  assert.deepEqual(r.cleared, [[], ['a']]);
  assert.equal(r.openBlocked, false);
  assert.equal(r.closeBlocked, true);
  assert.deepEqual(r.closed, [false, ['api', 'escape']]);
  assert.deepEqual(r.created, ['VUE']);
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('events: DOM events bubble with details; once, several names, all events, off', async () => {
  const p = await open();
  const r = await p.evaluate(() => {
    const box = document.getElementById('spare');
    const seen = [];
    document.addEventListener('gs:select', e => seen.push(['dom', e.detail.value, e.target.tagName]));
    const s = new GS(Object.assign(document.createElement('select'), { multiple: true }), { options: ['a', 'b', 'c', 'd'], max: 3 });
    box.append(s.wrap);
    const all = [];
    s.on('*', name => all.push(name));
    let onceCount = 0;
    s.once('select', () => { onceCount++; });
    const both = [];
    const fn = (opt, inst) => both.push(`${opt.value}:${inst === s}`);
    s.on('select deselect', fn);
    s.select('a');
    s.select('b');
    s.deselect('a');
    s.off('select deselect', fn);
    s.select('c');
    const limits = [];
    s.on('limit', e => limits.push(e.max));
    s.select('a'); s.select('d');
    return { seen, onceCount, both, all: [...new Set(all)].sort(), limits };
  });
  assert.deepEqual(r.seen, [['dom', 'a', 'SELECT'], ['dom', 'b', 'SELECT'], ['dom', 'c', 'SELECT'], ['dom', 'a', 'SELECT']]);
  assert.equal(r.onceCount, 1);
  assert.deepEqual(r.both, ['a:true', 'b:true', 'a:true']);
  assert.deepEqual(r.all, ['change', 'deselect', 'deselecting', 'limit', 'select', 'selecting']);
  assert.deepEqual(r.limits, [3]);
  await p.close();
});

test('events: focus, blur, open, close, highlight, search and loading', async () => {
  const p = await open();
  await p.evaluate(() => {
    window.log = [];
    const s = window.ev = GS.get('#city');
    for (const name of ['focus', 'blur', 'open', 'close', 'highlight', 'search']) s.on(name, x => window.log.push([name, name === 'highlight' ? x.value : name === 'search' ? x : '']));
  });
  await p.click('#city + .gs .gs-control, .gs:has(#city) .gs-control');
  await p.keyboard.type('sh');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  await p.click('#spare', { position: { x: 2, y: 2 } }).catch(() => p.mouse.click(2, 2));
  await p.mouse.click(2, 2);
  const log = await p.evaluate(() => window.log);
  const names = log.map(x => x[0]);
  assert.equal(names[0], 'focus');
  assert.ok(names.includes('open') && names.includes('close') && names.at(-1) === 'blur', names.join(','));
  assert.deepEqual(log.filter(x => x[0] === 'search').map(x => x[1]), ['s', 'sh']);
  assert.ok(log.some(x => x[0] === 'highlight' && x[1] === 'shj'), 'highlight reports the active option');
  await p.close();
});

test('methods: selectAll, deselectAll, getText, isSelected, updateOption, searchFor, reload', async () => {
  const p = await open();
  const r = await p.evaluate(async () => {
    const box = document.getElementById('spare');
    const s = new GS(Object.assign(document.createElement('select'), { multiple: true }),
      { options: [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana', disabled: true }, { value: 'c', label: 'Cherry' }, { value: 'd', label: 'Date' }] });
    box.append(s.wrap);
    const out = {};
    const changes = [];
    s.on('change', v => changes.push(v));
    s.selectAll();
    out.all = [s.getValue(), changes.length];
    out.text = s.getText();
    out.has = [s.isSelected('c'), s.isSelected('b')];
    s.deselectAll();
    // only what the search shows
    s.searchFor('e');
    out.searched = [s.isOpen, s.query];
    s.selectAll({ visible: true });
    out.visible = s.getValue();
    s.close();
    // change options in place, and the native select follows
    s.updateOption('a', { label: 'Green apple' });
    s.disableOption('c');
    s.enableOption('b');
    out.options = s.getOptions().map(o => `${o.value}:${o.label}:${o.disabled}`);
    out.native = [...s.native.options].map(o => `${o.value}:${o.textContent}:${o.disabled}`);
    out.chip = [...s.values.querySelectorAll('.gs-chip')].map(c => c.textContent);
    const single = new GS(document.createElement('select'), { options: ['x', 'y'] });
    box.append(single.wrap);
    single.setValue('y');
    out.singleText = single.getText();
    single.setValue('');
    single.setPlaceholder('Pick one');
    out.placeholder = single.wrap.querySelector('.gs-placeholder').textContent;
    // reload forgets the cache
    let calls = 0;
    const remote = new GS(document.createElement('select'), { load: async q => { calls++; return [{ value: `${q}${calls}`, label: `Result ${calls}` }]; }, debounce: 0 });
    box.append(remote.wrap);
    const loads = [];
    remote.on('loading', e => loads.push(e.page));
    remote.open();
    await new Promise(r => setTimeout(r, 30));
    remote.close(); remote.open();
    await new Promise(r => setTimeout(r, 30));
    const before = calls;
    remote.reload();
    await new Promise(r => setTimeout(r, 30));
    out.reload = [before, calls, loads];
    return out;
  });
  assert.deepEqual(r.all, [['a', 'c', 'd'], 1]);
  assert.deepEqual(r.text, ['Apple', 'Cherry', 'Date']);
  assert.deepEqual(r.has, [true, false]);
  assert.deepEqual(r.searched, [true, 'e']);
  assert.deepEqual(r.visible, ['a', 'c', 'd'], 'Apple, Cherry and Date contain an e; Banana is disabled');
  assert.deepEqual(r.options, ['a:Green apple:false', 'b:Banana:false', 'c:Cherry:true', 'd:Date:false']);
  assert.deepEqual(r.native.filter(x => /^[ac]:/.test(x)), ['a:Green apple:false', 'c:Cherry:true'], 'the native select follows');
  assert.ok(r.chip.some(t => t.includes('Green apple')), 'chips show the new label');
  assert.equal(r.singleText, 'y');
  assert.equal(r.placeholder, 'Pick one');
  assert.deepEqual(r.reload, [1, 2, [1, 1]], 'cached once, loaded again after reload(), with a loading event each time');
  await p.close();
});

test('options: hide search for short lists, longest search, your own match and sort, pick on close, width and classes', async () => {
  const p = await open();
  const r = await p.evaluate(() => {
    const box = document.getElementById('spare');
    const out = {};
    const short = new GS(document.createElement('select'), { options: ['Red', 'Green', 'Blue'], minOptionsForSearch: 5, width: '220px', className: 'my-field', dropdownClass: 'my-list' });
    box.append(short.wrap);
    short.open();
    out.short = [short.searchWrap.hidden, document.activeElement === short.search, short.wrap.style.width, short.wrap.classList.contains('my-field'), short.dropdown.classList.contains('my-list')];
    short.close();
    const long = new GS(document.createElement('select'), { options: ['1', '2', '3', '4', '5', '6'], minOptionsForSearch: 5, maxQueryLength: 4 });
    box.append(long.wrap);
    long.open();
    out.long = [long.searchWrap.hidden, long.search.maxLength];
    long.close();
    // starts-with matching, sorted by label length
    const m = new GS(document.createElement('select'), {
      options: ['Abu Dhabi', 'Dubai', 'Al Ain', 'Ajman'],
      match: (o, q, { fold }) => fold(o.label).startsWith(fold(q)),
      sort: (list) => [...list].sort((a, b) => a.label.length - b.label.length),
    });
    box.append(m.wrap);
    m.searchFor('a');
    out.match = m.visible.map(v => m.getOption(v).label);
    m.close();
    return out;
  });
  assert.deepEqual(r.short, [true, false, '220px', true, true]);
  assert.deepEqual(r.long, [false, 4]);
  assert.deepEqual(r.match, ['Ajman', 'Al Ain', 'Abu Dhabi']);
  // selectOnClose: Tab picks the highlighted option
  await p.evaluate(() => {
    const s = new GS(document.createElement('select'), { options: ['One', 'Two', 'Three'], selectOnClose: true });
    document.getElementById('spare').append(s.wrap);
    window.soc = s;
  });
  await p.evaluate(() => window.soc.focus());
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => window.soc.getValue()), 'Two');
  await p.evaluate(() => window.soc.focus());
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => window.soc.getValue()), 'Two', 'Escape picks nothing');
  // typing jumps to a match when the search box is hidden
  await p.evaluate(() => { const s = window.ta = new GS(document.createElement('select'), { options: ['Red', 'Green', 'Blue'], minOptionsForSearch: 10 }); document.getElementById('spare').append(s.wrap); s.focus(); });
  await p.keyboard.type('bl');
  assert.equal(await p.evaluate(() => window.ta.getValue()), 'Blue');
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('more options: request params and POST, tag separators and tokenizer, auto width, classes, debug, local min length', async () => {
  const p = await open();
  // capture remote requests
  const requests = [];
  await p.route('**/api/echo**', async route => {
    const req = route.request();
    requests.push({ method: req.method(), url: req.url().replace(/^https?:\/\/[^/]+/, ''), body: req.postData() });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 1, name: 'One' }]) });
  });
  await p.evaluate(async () => {
    const box = document.getElementById('spare');
    const add = o => { const s = new GS(document.createElement('select'), { debounce: 0, ...o }); box.append(s.wrap); return s; };
    const wait = () => new Promise(r => setTimeout(r, 120));
    const a = add({ url: '/api/echo', params: (q, page) => ({ country: 'ae', tags: ['x', 'y'] }) });
    a.searchFor('dub'); await wait(); a.close();
    const b = add({ url: '/api/echo?q={query}&p={page}', params: { lang: 'ar' } });
    b.searchFor('abu'); await wait(); b.close();
    const c = add({ url: '/api/echo', fetchOptions: { method: 'POST', headers: { 'X-CSRF-TOKEN': 't' } }, params: { scope: 'all' } });
    c.searchFor('shj'); await wait(); c.close();
  });
  assert.deepEqual(requests.map(r => [r.method, r.url, r.body]), [
    ['GET', '/api/echo?q=dub&page=1&country=ae&tags%5B%5D=x&tags%5B%5D=y', null],
    ['GET', '/api/echo?q=abu&p=1&lang=ar', null],
    ['POST', '/api/echo', '{"q":"shj","page":1,"scope":"all"}'],
  ]);
  const r = await p.evaluate(async () => {
    const box = document.getElementById('spare');
    const out = {};
    const add = (o, multiple = false) => { const s = new GS(Object.assign(document.createElement('select'), { multiple }), o); box.append(s.wrap); return s; };
    // several separators
    const t = add({ create: true, createDelimiter: [',', ';', ' '] }, true);
    t.input.value = 'php;js go,rust';
    t.input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r));
    out.tokens = [t.getValue(), t.input.value];
    // your own tokenizer: split on " and "
    const k = add({ create: true, tokenizer: text => { const parts = text.split(/\s+and\s+/i); return { tokens: parts.slice(0, -1), rest: parts.at(-1) }; } }, true);
    k.input.value = 'red and green and bl';
    k.input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r));
    out.tokenizer = [k.getValue(), k.input.value];
    // the dropdown fits its longest option, never narrower than the field
    const w = add({ options: ['A', 'An option with a very long label that needs room to be read'], dropdownWidth: 'auto', width: '140px', controlClass: 'my-box' });
    w.open();
    out.width = [w.control.getBoundingClientRect().width, w.dropdown.getBoundingClientRect().width > 300, w.control.classList.contains('my-box')];
    w.close();
    // local lists can need a few letters first
    const m = add({ options: ['Dubai', 'Doha', 'Delhi'], minQueryLength: 2 });
    m.open();
    out.minBefore = [m.visible.length, m.list.textContent];
    m.searchFor('do');
    out.minAfter = m.visible.map(v => m.getOption(v).label);
    m.close();
    // debug logs every event
    const logs = [];
    const orig = console.debug;
    console.debug = (...a) => logs.push(a[0]);
    const d = add({ options: ['x'], debug: true });
    d.select('x');
    console.debug = orig;
    out.debug = logs.map(l => l.replace(/gs-\d+/, 'gs-N'));
    return out;
  });
  assert.deepEqual(r.tokens, [['php', 'js', 'go'], 'rust']);
  assert.deepEqual(r.tokenizer, [['red', 'green'], 'bl']);
  assert.deepEqual(r.width, [140, true, true]);
  assert.equal(r.minBefore[0], 0);
  assert.match(r.minBefore[1], /2/);
  assert.deepEqual(r.minAfter, ['Doha']);
  assert.deepEqual(r.debug, ['[ghostSelect gs-N] selecting', '[ghostSelect gs-N] change', '[ghostSelect gs-N] select']);
  assert.deepEqual(p.errors, []);
  await p.close();
});
