// ghostSelect: a searchable select for local, API and dynamic data. No dependencies.
import { labelsFor } from './i18n.js';

/* global __GS_CSS__ */
export const CSS = typeof __GS_CSS__ !== 'undefined' ? __GS_CSS__ : '';

let uid = 0;
let stylesChecked = false;
const supportsPopover = typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;

export const DEFAULTS = {
  options: null,              // [{ value, label, group, disabled, data }] or ['a', 'b']; default: the <select>'s options
  multiple: null,             // default: the <select>'s multiple attribute
  placeholder: null,
  searchable: true,
  clearable: null,            // default: true for multiple, and for single when not required
  disabled: null,
  max: null,                  // most selections allowed (multiple)
  maxChips: null,             // show this many chips, then "+N more"
  multiline: false,           // multiple: let chips wrap and the field grow (default: one line, same height as single)
  hideSelected: false,        // remove chosen options from the list (multiple)
  closeOnSelect: null,        // default: true for single, false for multiple
  create: false,              // let users add options: true, or (text) => option | Promise<option>
  createDelimiter: ',',       // typing this creates a tag: a string, a list like [',', ';'] or a RegExp
  tokenizer: null,            // your own splitting: (text, select) => { tokens: ['a', 'b'], rest: 'c' }
  searchFields: ['label'],    // option fields (or data fields) that search looks in
  maxOptions: 300,            // most options rendered at once; search narrows the rest
  minOptionsForSearch: 0,     // single: hide the search box when there are fewer options than this
  maxQueryLength: null,       // longest search text
  match: null,                // your own search: (option, query, { fold }) => boolean
  sort: null,                 // order the matches: (options, query) => options
  selectOnClose: false,       // single: closing the list with Tab or a click outside picks the highlighted option
  // remote data
  url: null,                  // 'https://api.test/users?q={query}&page={page}'
  load: null,                 // async (query, { page, signal, select }) => options | { options, more }
  map: null,                  // turn an API item into an option
  fetchOptions: {},           // passed to fetch(): method, headers, credentials, …
  params: null,               // extra request parameters: an object, or (query, page, select) => object
  minQueryLength: 0,
  preload: false,             // load results when the dropdown opens, before typing
  debounce: 250,
  cache: true,
  // look
  theme: 'light',
  size: 'md',                 // sm, md, lg
  dir: null,
  lang: 'en',
  labels: {},
  maxHeight: 280,             // list height in px
  dropdownWidth: null,        // px, or null to match the control
  width: null,                // the field's CSS width, like '320px' or '100%'
  className: '',              // extra classes on the field
  dropdownClass: '',          // extra classes on the dropdown
  controlClass: '',           // extra classes on the box that shows the value
  debug: false,               // log every event to the console
  render: {},                 // { option, item, group, empty, loading, create }
  injectStyles: true,
  nonce: null,
  on: {},
};

const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function ensureStyles(doc, nonce) {
  if (stylesChecked || !CSS || !doc.head) return;
  stylesChecked = true;
  if (doc.getElementById('ghost-select-styles')) return;
  const probe = doc.createElement('div');
  probe.className = 'gs';
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  (doc.body || doc.documentElement).appendChild(probe);
  const loaded = getComputedStyle(probe).getPropertyValue('--gs-radius').trim() !== '';
  probe.remove();
  if (loaded) return;
  const style = doc.createElement('style');
  style.id = 'ghost-select-styles';
  if (nonce) style.nonce = nonce;
  style.textContent = CSS;
  doc.head.prepend(style);
}

/** Turns anything into an option object. */
function toOption(raw, map) {
  if (raw == null) return null;
  if (map) raw = map(raw);
  if (typeof raw !== 'object') return { value: String(raw), label: String(raw), disabled: false, group: null, data: {} };
  const value = raw.value ?? raw.id ?? raw.key ?? raw.code;
  if (value == null) return null;
  const label = raw.label ?? raw.text ?? raw.name ?? raw.title ?? String(value);
  return { ...raw, value: String(value), label: String(label), disabled: !!raw.disabled, group: raw.group ?? null, data: raw.data ?? raw };
}

export class GhostSelect {
  constructor(target, options = {}) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) throw new Error(`GhostSelect: no element found for ${target}`);
    if (el.ghostSelect) return el.ghostSelect;
    this.native = el.tagName === 'SELECT' ? el : null;
    const o = { ...DEFAULTS, ...options, render: { ...(options.render || {}) } };
    if (o.multiple == null) o.multiple = this.native ? this.native.multiple : false;
    if (o.disabled == null) o.disabled = this.native ? this.native.disabled : false;
    if (o.closeOnSelect == null) o.closeOnSelect = !o.multiple;
    if (o.clearable == null) o.clearable = o.multiple || !(this.native && this.native.required);
    this.options = o;
    this.labels = labelsFor(o.lang, o.labels);
    this.listeners = {};
    for (const [ev, fn] of Object.entries(o.on || {})) this.on(ev, fn);
    this.items = new Map();      // value -> option
    this.order = [];             // values in display order
    this.selected = [];          // values, in the order they were chosen
    this.query = '';
    this.active = -1;            // index into this.visible
    this.visible = [];           // rendered option values (and the create entry)
    this.remote = { page: 1, more: false, loading: false, error: false, cache: new Map(), controller: null, timer: 0, query: null, results: null };
    this.isOpen = false;
    this.id = `gs-${++uid}`;

    if (o.injectStyles !== false) ensureStyles(el.ownerDocument || document, o.nonce);
    this.build(el);
    if (o.options) this.setOptions(o.options, { silent: true });
    else if (this.native) this.readNative();
    if (this.native && !o.options) this.selected = this.selected.filter(v => this.items.has(v));
    this.renderValue();
    if (o.disabled) this.disable();
    el.ghostSelect = this;
    queueMicrotask(() => this.emit('ready', this));
  }

  /* ================= DOM ================= */

  build(el) {
    const o = this.options, d = document, L = this.labels;
    const wrap = d.createElement('div');
    wrap.className = `gs${o.multiple ? ' gs-multiple' : ' gs-single'}${o.multiple && o.multiline ? ' gs-multiline' : ''}${o.className ? ` ${o.className}` : ''}`;
    if (o.width) wrap.style.width = typeof o.width === 'number' ? `${o.width}px` : o.width;
    wrap.dataset.gsTheme = o.theme;
    wrap.dataset.gsSize = o.size;
    if (o.dir) wrap.dir = o.dir; else if (o.lang === 'ar') wrap.dir = 'rtl';

    const control = d.createElement('div');
    control.className = `gs-control${o.controlClass ? ` ${o.controlClass}` : ''}`;
    control.id = `${this.id}-control`;

    const values = d.createElement('div');
    values.className = 'gs-values';

    let input = null;
    if (o.multiple && (o.searchable || o.create || o.url || o.load)) {
      input = d.createElement('input');
      input.className = 'gs-input';
      input.type = 'text';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('autocapitalize', 'off');
      if (o.maxQueryLength) input.maxLength = o.maxQueryLength;
    }
    const clear = d.createElement('button');
    clear.type = 'button';
    clear.className = 'gs-clear';
    clear.tabIndex = -1;
    clear.setAttribute('aria-label', L.clear);
    clear.title = L.clear;
    clear.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    clear.hidden = true;
    const arrow = d.createElement('span');
    arrow.className = 'gs-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    control.append(values, clear, arrow);

    const dropdown = d.createElement('div');
    dropdown.className = `gs-dropdown${o.dropdownClass ? ` ${o.dropdownClass}` : ''}`;
    dropdown.id = `${this.id}-dropdown`;
    if (supportsPopover) dropdown.setAttribute('popover', 'manual'); else dropdown.hidden = true;
    let search = null;
    if (!o.multiple && o.searchable) {
      const sw = d.createElement('div');
      sw.className = 'gs-search-wrap';
      search = d.createElement('input');
      search.className = 'gs-search';
      search.type = 'search';
      search.autocomplete = 'off';
      search.spellcheck = false;
      search.placeholder = L.search;
      search.setAttribute('aria-label', L.search);
      if (o.maxQueryLength) search.maxLength = o.maxQueryLength;
      sw.appendChild(search);
      this.searchWrap = sw;
      dropdown.appendChild(sw);
    }
    const list = d.createElement('div');
    list.className = 'gs-list';
    list.id = `${this.id}-list`;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', L.listbox);
    if (o.multiple) list.setAttribute('aria-multiselectable', 'true');
    list.style.maxHeight = `${o.maxHeight}px`;
    const live = d.createElement('div');
    live.className = 'gs-sr';
    live.setAttribute('aria-live', 'polite');
    dropdown.append(list);

    // the element that owns keyboard focus and the combobox role
    const focusEl = input || control;
    focusEl.setAttribute('role', 'combobox');
    focusEl.setAttribute('aria-expanded', 'false');
    focusEl.setAttribute('aria-controls', list.id);
    focusEl.setAttribute('aria-haspopup', 'listbox');
    if (!input) control.tabIndex = 0;
    if (search) { search.setAttribute('aria-controls', list.id); search.setAttribute('aria-autocomplete', 'list'); }
    if (input) input.setAttribute('aria-autocomplete', 'list');

    // label: reuse the native select's <label for>, or aria-label
    const labelEls = this.native ? [...(this.native.labels || [])] : [];
    labelEls.forEach((l, i) => { if (!l.id) l.id = `${this.id}-label-${i}`; });
    if (labelEls.length) focusEl.setAttribute('aria-labelledby', labelEls.map(l => l.id).join(' '));
    else if (el.getAttribute('aria-label')) focusEl.setAttribute('aria-label', el.getAttribute('aria-label'));
    if (this.native?.required) focusEl.setAttribute('aria-required', 'true');

    el.before(wrap);
    wrap.append(control, dropdown, live);
    if (this.native) {
      // keep the real <select> for forms and validation, out of sight but focusable by the browser
      this.native.classList.add('gs-native');
      this.native.tabIndex = -1;
      this.native.setAttribute('aria-hidden', 'true');
      wrap.appendChild(this.native);
    } else {
      wrap.appendChild(el);
      el.hidden = true;
    }
    // the clear button is clearBtn: this.clear is the clear() method
    Object.assign(this, { wrap, control, values, input, clearBtn: clear, arrow, dropdown, list, search, live, focusEl });
    this.bind();
  }

  bind() {
    const { control, input, search, clearBtn: clear, list } = this;
    control.addEventListener('mousedown', e => {
      if (this.isDisabled || e.target.closest('.gs-chip-remove,.gs-clear')) return;
      if (e.target === input) { if (!this.isOpen) this.open(); return; }
      e.preventDefault();
      if (this.isOpen) this.close('toggle');
      else {
        if (!this.wrap.contains(document.activeElement)) this.focusEl.focus({ preventScroll: true });   // focus first, then open
        this.open();
      }
      this.focusTarget().focus();
    });
    clear.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); this.clear(); this.focusEl.focus(); });
    this.control.addEventListener('pointerdown', () => this.hideTip());
    this.values.addEventListener('mousedown', e => {
      const btn = e.target.closest('.gs-chip-remove');
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      this.deselect(btn.closest('.gs-chip').dataset.value);
      this.focusEl.focus();
    });
    this.focusEl.addEventListener('keydown', e => this.onKey(e));
    if (search) {
      search.addEventListener('keydown', e => this.onKey(e));
      search.addEventListener('input', () => this.setQuery(search.value));
    }
    if (input) {
      input.addEventListener('input', () => {
        const o = this.options;
        const split = o.create ? this.tokenize(input.value) : null;
        if (split) {
          input.value = split.rest;
          split.tokens.forEach(t => this.createOption(t));
        }
        this.sizeInput();
        if (!this.isOpen) this.open();
        this.setQuery(input.value);
      });
      input.addEventListener('focus', () => this.wrap.classList.add('gs-focused'));
      input.addEventListener('blur', () => this.wrap.classList.remove('gs-focused'));
    } else {
      control.addEventListener('focus', () => this.wrap.classList.add('gs-focused'));
      control.addEventListener('blur', () => this.wrap.classList.remove('gs-focused'));
    }
    this.wrap.addEventListener('focusin', () => { if (!this._hasFocus) { this._hasFocus = true; this.emit('focus', this); } });
    this.wrap.addEventListener('focusout', e => {
      if (this.wrap.contains(e.relatedTarget)) return;
      this._hasFocus = false;
      this.emit('blur', this);
    });
    list.addEventListener('mousedown', e => e.preventDefault());   // keep focus in the input
    list.addEventListener('click', e => {
      const opt = e.target.closest('.gs-option');
      if (!opt || opt.getAttribute('aria-disabled') === 'true') return;
      this.choose(opt.dataset.create != null ? { create: opt.dataset.create } : opt.dataset.value);
    });
    list.addEventListener('mousemove', e => {
      const opt = e.target.closest('.gs-option');
      if (opt) { const i = this.visible.indexOf(opt.dataset.create != null ? `\u0000create` : opt.dataset.value); if (i >= 0 && i !== this.active) this.setActive(i, false); }
    });
    list.addEventListener('scroll', () => {
      const r = this.remote;
      if (r.more && !r.loading && list.scrollTop + list.clientHeight >= list.scrollHeight - 40) this.loadRemote(this.query, r.page + 1);
    });

    this._onDoc = e => {
      if (!this.isOpen) return;
      const t = e.composedPath ? e.composedPath()[0] : e.target;
      if (!this.wrap.contains(t)) this.close('outside');
    };
    document.addEventListener('pointerdown', this._onDoc, true);
    this._onMove = () => { this.hideTip(); if (this.isOpen) this.position(); };
    this._onResize = () => { this.fitChips(); this._onMove(); };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('scroll', this._onMove, true);
    if (typeof ResizeObserver !== 'undefined') { this._ro = new ResizeObserver(this._onResize); this._ro.observe(this.control); }
    // chip widths change once web fonts load
    document.fonts?.ready?.then(() => { if (this.values) this.fitChips(); });

    if (this.native) {
      // label clicks and form validation focus the hidden select: send them to the control
      this._onNativeFocus = () => this.focusEl.focus();
      this.native.addEventListener('focus', this._onNativeFocus);
      this._onInvalid = () => { this.wrap.classList.add('gs-invalid'); this.focusEl.setAttribute('aria-invalid', 'true'); };
      this.native.addEventListener('invalid', this._onInvalid);
      // code that changes the native select (select.value = 'x'; dispatch change) is picked up
      this._onNativeChange = () => { if (!this._syncing) { this.readNative(); this.renderValue(); if (this.isOpen) this.renderList(); } };
      this.native.addEventListener('change', this._onNativeChange);
      if (this.native.form) {
        this._onReset = () => setTimeout(() => { this.readNative(); this.renderValue(); });
        this.native.form.addEventListener('reset', this._onReset);
      }
    }
  }

  /** Splits typed text into new tags, by createDelimiter or your tokenizer. Returns null when there's nothing to split. */
  tokenize(text) {
    const o = this.options;
    if (typeof o.tokenizer === 'function') {
      const r = o.tokenizer(text, this);
      return r && r.tokens?.length ? { tokens: r.tokens.map(String).map(t => t.trim()).filter(Boolean), rest: r.rest ?? '' } : null;
    }
    const d = o.createDelimiter;
    if (!d || (Array.isArray(d) && !d.length)) return null;
    const re = d instanceof RegExp ? d : new RegExp((Array.isArray(d) ? d : [d]).map(x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
    const parts = String(text).split(re);
    if (parts.length < 2) return null;
    const rest = parts.pop();
    return { tokens: parts.map(t => (t ?? '').trim()).filter(Boolean), rest };
  }

  focusTarget() { return this.isOpen && this.searchOn() ? this.search : this.focusEl; }

  /** True when the single select's search box is in use (minOptionsForSearch can hide it). */
  searchOn() { return !!this.search && (this.isRemote() || this.order.length >= (this.options.minOptionsForSearch || 0)); }

  /* ================= data ================= */

  readNative() {
    const sel = this.native;
    this.items.clear(); this.order = [];
    const selected = [];
    for (const opt of sel.querySelectorAll('option')) {
      if (opt.value === '' && !opt.textContent.trim()) continue;
      if (opt.value === '' && opt === sel.options[0]) { if (this.options.placeholder == null) this.placeholderText = opt.textContent.trim(); continue; }
      const group = opt.parentElement.tagName === 'OPTGROUP' ? opt.parentElement.label : null;
      const item = { value: opt.value, label: opt.textContent.trim(), disabled: opt.disabled || opt.parentElement.disabled, group, data: { ...opt.dataset } };
      this.items.set(item.value, item);
      this.order.push(item.value);
      if (opt.selected && opt.hasAttribute('selected') || opt.selected) selected.push(item.value);
    }
    if (!this.options.multiple && !sel.multiple) this.selected = sel.value && this.items.has(sel.value) ? [sel.value] : [];
    else this.selected = [...new Set([...this.selected.filter(v => selected.includes(v)), ...selected])];
  }

  /** Replaces all options. */
  setOptions(list, { keepSelected = true, silent = false } = {}) {
    const keep = keepSelected ? this.selected.map(v => this.items.get(v)).filter(Boolean) : [];
    this.items.clear(); this.order = [];
    this.addOption(list, { silent: true });
    for (const item of keep) if (!this.items.has(item.value)) this.items.set(item.value, item);
    const pre = (list || []).filter(x => x && typeof x === 'object' && x.selected).map(x => String(x.value ?? x.id));
    this.selected = keepSelected ? this.selected.filter(v => this.items.has(v)) : [];
    for (const v of pre) if (!this.selected.includes(v)) this.selected.push(v);
    if (!this.options.multiple) this.selected = this.selected.slice(-1);
    this.afterChange({ silent: silent || !pre.length && keepSelected });
    if (!silent) this.emit('update', this.getOptions());
    return this;
  }

  /** Adds one option or a list. Options with an existing value are updated. */
  addOption(opt, { silent = false } = {}) {
    for (const raw of Array.isArray(opt) ? opt : [opt]) {
      const item = toOption(raw, null);
      if (!item) continue;
      if (!this.items.has(item.value)) this.order.push(item.value);
      this.items.set(item.value, item);
    }
    if (!silent) { this.syncNativeOptions(); if (this.isOpen) this.renderList(); this.emit('update', this.getOptions()); }
    return this;
  }

  removeOption(value) {
    value = String(value);
    this.items.delete(value);
    this.order = this.order.filter(v => v !== value);
    const was = this.selected.length;
    this.selected = this.selected.filter(v => v !== value);
    this.native?.querySelector(`option[value="${CSS_ESCAPE(value)}"]`)?.remove();
    this.afterChange({ silent: was === this.selected.length });
    this.emit('update', this.getOptions());
    return this;
  }

  clearOptions() { this.items.clear(); this.order = []; this.selected = []; this.afterChange(); this.emit('update', []); return this; }

  getOption(value) { return this.items.get(String(value)) || null; }

  /** Every option, in display order. */
  getOptions() { return this.order.map(v => this.items.get(v)).filter(Boolean); }

  /** Changes an option in place: its label, disabled, group, className or data. */
  updateOption(value, changes = {}) {
    value = String(value);
    const item = this.items.get(value);
    if (!item) return this;
    const { value: _ignored, ...rest } = changes;
    Object.assign(item, rest);
    if ('label' in rest) item.label = String(rest.label);
    if ('disabled' in rest) item.disabled = !!rest.disabled;
    const op = this.native ? [...this.native.options].find(x => x.value === value) : null;
    if (op) { op.textContent = item.label; op.disabled = item.disabled; }
    this.renderValue();
    if (this.isOpen) this.renderList();
    this.emit('update', this.getOptions());
    return this;
  }

  disableOption(value) { return this.updateOption(value, { disabled: true }); }
  enableOption(value) { return this.updateOption(value, { disabled: false }); }

  /* ================= value ================= */

  getValue() { return this.options.multiple ? [...this.selected] : (this.selected[0] ?? ''); }
  getSelected() { return this.selected.map(v => this.items.get(v)).filter(Boolean); }
  isSelected(value) { return this.selected.includes(String(value)); }
  /** The chosen label, or labels for a multiple select. */
  getText() { const t = this.getSelected().map(i => i.label); return this.options.multiple ? t : (t[0] ?? ''); }

  setValue(value, { silent = false } = {}) {
    const list = (Array.isArray(value) ? value : value == null || value === '' ? [] : [value]).map(String).filter(v => this.items.has(v));
    this.selected = this.options.multiple ? [...new Set(list)] : list.slice(0, 1);
    if (this.options.max && this.selected.length > this.options.max) this.selected = this.selected.slice(0, this.options.max);
    this.afterChange({ silent });
    return this;
  }

  clear() {
    if (!this.selected.length) return this;
    const removed = this.getSelected();
    if (!this.before('clearing', { options: removed })) return this;
    this.selected = [];
    this.afterChange();
    this.emit('clear', removed);
    return this;
  }

  deselectAll() { return this.clear(); }

  /** Multiple: selects every enabled option, up to max. With visible, only the options the search shows. */
  selectAll({ visible = false } = {}) {
    const o = this.options;
    if (!o.multiple || this.isDisabled) return this;
    const added = [];
    for (const v of visible ? this.matches() : [...this.order]) {
      const item = this.items.get(v);
      if (!item || item.disabled || this.selected.includes(v)) continue;
      if (o.max && this.selected.length >= o.max) { this.emit('limit', { max: o.max, value: v, option: item }); break; }
      if (!this.before('selecting', { value: v, option: item })) continue;
      this.selected.push(v);
      added.push(item);
    }
    if (added.length) { this.afterChange(); added.forEach(i => this.emit('select', i)); }
    return this;
  }

  select(value) {
    value = String(value);
    const item = this.items.get(value);
    if (!item || item.disabled || this.isDisabled) return false;
    if (this.options.multiple) {
      if (this.selected.includes(value)) return false;
      if (this.options.max && this.selected.length >= this.options.max) {
        this.announce(this.t('maxReached', this.options.max));
        this.emit('limit', { max: this.options.max, value, option: item });
        return false;
      }
      if (!this.before('selecting', { value, option: item })) return false;
      this.selected.push(value);
    } else {
      if (this.selected[0] === value) return true;
      if (!this.before('selecting', { value, option: item })) return false;
      this.selected = [value];
    }
    this.afterChange();
    this.emit('select', item);
    return true;
  }

  deselect(value) {
    value = String(value);
    if (!this.selected.includes(value)) return false;
    if (!this.before('deselecting', { value, option: this.items.get(value) })) return false;
    this.selected = this.selected.filter(v => v !== value);
    this.afterChange();
    this.emit('deselect', this.items.get(value));
    return true;
  }

  async createOption(text) {
    const o = this.options;
    text = String(text).trim();
    if (!text) return null;
    const existing = [...this.items.values()].find(i => fold(i.label) === fold(text));
    if (existing) { this.select(existing.value); return existing; }
    const ev = this.before('creating', { text });   // listeners can cancel, or change ev.text
    if (!ev) return null;
    text = String(ev.text ?? '').trim();
    if (!text) return null;
    let raw = typeof o.create === 'function' ? await o.create(text, { select: this }) : { value: text, label: text };
    const item = toOption(raw, null);
    if (!item) return null;
    item.created = true;
    this.addOption(item, { silent: true });
    this.emit('create', item);
    this.select(item.value);
    return item;
  }

  /** Picks the option the user chose in the list. */
  async choose(value) {
    if (value && typeof value === 'object' && 'create' in value) {
      await this.createOption(value.create);
    } else if (this.options.multiple && this.selected.includes(String(value))) {
      this.deselect(value);
    } else {
      this.select(value);
    }
    if (this.input) { this.input.value = ''; this.sizeInput(); }
    if (this.options.closeOnSelect) { this.close('select'); this.focusEl.focus(); return; }
    if (this.query) this.setQuery('');
    else this.renderList();
  }

  afterChange({ silent = false } = {}) {
    this.wrap.classList.remove('gs-invalid');
    this.focusEl.removeAttribute('aria-invalid');
    this.syncNative({ silent });
    this.renderValue();
    if (this.isOpen) { this.renderList(); this.position(); }
    if (!silent) this.emit('change', this.getValue());
  }

  /* ================= native select sync ================= */

  syncNativeOptions() {
    const sel = this.native;
    if (!sel) return;
    for (const value of this.order) {
      if (![...sel.options].some(op => op.value === value)) {
        const item = this.items.get(value);
        sel.add(new Option(item.label, value));
      }
    }
  }

  syncNative({ silent = false } = {}) {
    const sel = this.native;
    if (!sel) return;
    this._syncing = true;
    for (const value of this.selected) {
      if (![...sel.options].some(op => op.value === value)) {
        const item = this.items.get(value);
        sel.add(new Option(item?.label ?? value, value));   // values from an API or created by the user
      }
    }
    if (!this.options.multiple && !this.selected.length && ![...sel.options].some(op => op.value === '')) {
      sel.add(new Option('', ''), 0);   // so "nothing selected" is possible for a single select
    }
    for (const op of sel.options) op.selected = this.selected.includes(op.value) || (!this.selected.length && !this.options.multiple && op.value === '');
    if (!silent) {
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));   // Livewire, Alpine, jQuery and Vue listen for these
    }
    this._syncing = false;
  }

  /* ================= rendering ================= */

  t(key, ...args) { const v = this.labels[key]; return typeof v === 'function' ? v(...args) : v; }

  /** Runs a render hook; it may return an HTML string or a Node. */
  renderHook(name, fallback, ...args) {
    const fn = this.options.render[name];
    const out = typeof fn === 'function' ? fn(...args, { escape: escapeHtml, select: this }) : fallback(...args);
    if (out instanceof Node) return out;
    const t = document.createElement('template');
    t.innerHTML = out ?? '';
    return t.content;
  }

  highlight(label) {
    const q = this.query.trim();
    if (!q) return escapeHtml(label);
    const words = fold(q).split(/\s+/).filter(Boolean);
    const folded = fold(label);
    // map folded positions back to the original string (folding can drop combining marks)
    const map = [];
    let f = '';
    for (let i = 0; i < label.length; i++) { const part = fold(label[i]); for (let k = 0; k < part.length; k++) map.push(i); f += part; }
    const marks = new Array(label.length).fill(false);
    for (const w of words) {
      let at = folded.indexOf(w);
      while (at >= 0) { for (let k = at; k < at + w.length; k++) if (map[k] != null) marks[map[k]] = true; at = folded.indexOf(w, at + w.length); }
    }
    let out = '', open = false;
    for (let i = 0; i < label.length; i++) {
      if (marks[i] && !open) { out += '<mark>'; open = true; }
      if (!marks[i] && open) { out += '</mark>'; open = false; }
      out += escapeHtml(label[i]);
    }
    return open ? `${out}</mark>` : out;
  }

  renderValue() {
    const o = this.options, v = this.values;
    this.hideTip();
    const chosen = this.getSelected();
    // keep the input in place: taking a focused input out of the page would drop keyboard focus
    for (const n of [...v.childNodes]) if (n !== this.input) n.remove();
    const add = node => (this.input && this.input.parentNode === v ? v.insertBefore(node, this.input) : v.appendChild(node));
    if (o.multiple) {
      const show = o.maxChips ? chosen.slice(0, o.maxChips) : chosen;
      for (const item of show) {
        const chip = document.createElement('span');
        chip.className = 'gs-chip';
        chip.dataset.value = item.value;
        const label = document.createElement('span');
        label.className = 'gs-chip-label';
        label.appendChild(this.renderHook('item', i => escapeHtml(i.label), item));
        chip.appendChild(label);
        if (!this.isDisabled) {
          const x = document.createElement('button');
          x.type = 'button';
          x.className = 'gs-chip-remove';
          x.tabIndex = -1;
          x.setAttribute('aria-label', this.t('remove', item.label));
          x.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
          chip.appendChild(x);
        }
        add(chip);
      }
      if (o.maxChips && chosen.length > o.maxChips) {
        const more = this.makeMore();
        more.textContent = this.t('more', chosen.length - o.maxChips);
        add(more);
      }
      if (this.input) {
        if (this.input.parentNode !== v) v.appendChild(this.input);
        this.input.placeholder = chosen.length ? '' : this.placeholder();
        this.sizeInput();
      } else if (!chosen.length) {
        const ph = document.createElement('span');
        ph.className = 'gs-placeholder';
        ph.textContent = this.placeholder();
        v.appendChild(ph);
      }
      if (!this.input) this.fitChips();
      this.focusEl.setAttribute('aria-description', chosen.length ? this.t('selected', chosen.length) : '');
    } else {
      const item = chosen[0];
      const span = document.createElement('span');
      if (item) { span.className = 'gs-value'; span.appendChild(this.renderHook('item', i => escapeHtml(i.label), item)); }
      else { span.className = 'gs-placeholder'; span.textContent = this.placeholder(); }
      v.appendChild(span);
    }
    this.clearBtn.hidden = !(o.clearable && chosen.length && !this.isDisabled);
    this.wrap.classList.toggle('gs-has-value', chosen.length > 0);
  }

  placeholder() { return this.options.placeholder ?? this.native?.dataset.placeholder ?? this.placeholderText ?? this.labels.placeholder; }

  sizeInput() {
    if (!this.input) return;
    const len = Math.max(this.input.value.length, this.selected.length ? 1 : this.input.placeholder.length);
    this.input.style.width = `${len + 1.5}ch`;
    this.fitChips();
  }

  /** The "+N more" label. Hovering it with a mouse or pen shows the folded selections. */
  makeMore() {
    const more = document.createElement('span');
    more.className = 'gs-more';
    more.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') this.showTip(more); });
    more.addEventListener('pointerleave', () => this.hideTip());
    return more;
  }

  /** Selected options that are not shown as chips (folded into "+N more"). */
  hiddenSelected() {
    const shown = [...this.values.children].filter(n => n.classList.contains('gs-chip') && !n.hidden).length;
    return this.getSelected().slice(shown);
  }

  showTip(more) {
    clearTimeout(this._tipTimer);
    this._tipTimer = setTimeout(() => {
      const items = this.hiddenSelected();
      if (!items.length || !more.isConnected || more.hidden) return;
      let tip = this.tip;
      if (!tip) {
        tip = this.tip = document.createElement('div');
        tip.className = 'gs-tip';
        tip.id = `${this.id}-tip`;
        tip.setAttribute('role', 'tooltip');
        if (supportsPopover) tip.setAttribute('popover', 'manual'); else tip.hidden = true;
        this.dropdown.after(tip);
      }
      const LIMIT = 12;
      const list = document.createElement('ul');
      list.className = 'gs-tip-list';
      for (const item of items.slice(0, LIMIT)) {
        const li = document.createElement('li');
        li.className = 'gs-tip-item';
        li.appendChild(this.renderHook('item', i => escapeHtml(i.label), item));
        list.appendChild(li);
      }
      tip.replaceChildren(list);
      if (items.length > LIMIT) {
        const rest = document.createElement('div');
        rest.className = 'gs-tip-more';
        rest.textContent = this.t('more', items.length - LIMIT);
        tip.appendChild(rest);
      }
      if (supportsPopover) { try { tip.showPopover(); } catch { /* already open */ } } else tip.hidden = false;
      this.placeTip(more);
      more.setAttribute('aria-describedby', tip.id);
    }, 120);
  }

  /** Centre the tooltip above "+N more", or below it when there's no room above. */
  placeTip(more) {
    const tip = this.tip, r = more.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const below = r.top - h - 8 < 8 && r.bottom + h + 8 <= vh;
    let left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, vw - w - 8));
    let top = below ? r.bottom + 8 : r.top - h - 8;
    tip.classList.toggle('gs-tip-below', below);
    tip.style.setProperty('--gs-tip-arrow', `${Math.round(r.left + r.width / 2 - left)}px`);
    if (!supportsPopover) { const wr = this.wrap.getBoundingClientRect(); left -= wr.left; top -= wr.top; }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  hideTip() {
    clearTimeout(this._tipTimer);
    if (!this.tip) return;
    if (supportsPopover) { try { this.tip.hidePopover(); } catch { /* not open */ } } else this.tip.hidden = true;
  }

  /**
   * One-line multiple select: show the chips that fit beside the search input and fold the rest
   * into "+N more", so the field keeps the same height as a single select.
   */
  fitChips() {
    const o = this.options, v = this.values;
    if (!o.multiple || o.multiline || !v) return;
    const chips = [...v.children].filter(n => n.classList.contains('gs-chip'));
    const beyond = this.selected.length - chips.length;   // already left out by maxChips
    let more = [...v.children].find(n => n.classList.contains('gs-more'));
    if (!more) {
      more = this.makeMore();
      v.insertBefore(more, this.input && this.input.parentNode === v ? this.input : null);
    }
    const setMore = n => { more.hidden = !n; more.textContent = n ? this.t('more', n) : ''; return n ? more.offsetWidth + gap : 0; };
    for (const c of chips) { c.hidden = false; c.classList.remove('gs-chip-fit'); }
    const room = v.clientWidth;
    const gap = parseFloat(getComputedStyle(v).columnGap) || 0;
    if (!room) { setMore(beyond); return; }               // not visible yet: the resize observer fits it later
    let fixed = 0;
    if (this.input && this.input.parentNode === v) {
      this.input.style.flexGrow = '0';
      fixed = this.input.offsetWidth + gap;
      this.input.style.flexGrow = '';
    }
    const widths = chips.map(c => c.offsetWidth + gap);
    const need = n => widths.slice(0, n).reduce((a, w) => a + w, fixed);
    let shown = chips.length;
    let moreWidth = setMore(beyond);
    while (shown > 1 && need(shown) + moreWidth > room) { shown--; moreWidth = setMore(beyond + chips.length - shown); }
    chips.forEach((c, i) => { c.hidden = i >= shown; });
    // one chip that is still too wide shrinks and cuts its label short
    if (chips.length && need(shown) + moreWidth > room) chips[0].classList.add('gs-chip-fit');
  }

  /** Options that match the current query, in display order. */
  matches() {
    const o = this.options;
    const pool = this.isRemote() ? (this.remote.results || []) : this.order;
    const words = fold(this.query.trim()).split(/\s+/).filter(Boolean);
    const out = [];
    for (const value of pool) {
      const item = this.items.get(value);
      if (!item) continue;
      if (o.hideSelected && o.multiple && this.selected.includes(value)) continue;
      if (words.length && !this.isRemote()) {
        if (o.match) { if (!o.match(item, this.query.trim(), { fold })) continue; }
        else {
          const hay = o.searchFields.map(f => item[f] ?? item.data?.[f] ?? '').map(fold).join(' ');
          if (!words.every(w => hay.includes(w))) continue;
        }
      }
      out.push(value);
    }
    if (o.sort) return (o.sort(out.map(v => this.items.get(v)), this.query.trim()) || []).map(i => i.value).filter(v => this.items.has(v));
    return out;
  }

  renderList() {
    const o = this.options, list = this.list, q = this.query.trim();
    list.replaceChildren();
    this.visible = [];
    const msg = (cls, text, node) => {
      const m = document.createElement('div');
      m.className = `gs-message ${cls}`;
      if (node) m.appendChild(node); else m.textContent = text;
      list.appendChild(m);
    };
    if (q.length < o.minQueryLength && !(o.preload && !q)) {   // local lists too
      msg('gs-hint', this.t('minChars', o.minQueryLength));
      return;
    }
    const matches = this.matches();
    const atMax = o.multiple && o.max && this.selected.length >= o.max;

    if (o.create && q && !this.remote.loading && ![...this.items.values()].some(i => fold(i.label) === fold(q))) {
      const c = document.createElement('div');
      c.className = 'gs-option gs-create';
      c.setAttribute('role', 'option');
      c.id = `${this.id}-create`;
      c.dataset.create = q;
      c.appendChild(this.renderHook('create', text => escapeHtml(this.t('create', text)), q));
      if (atMax) c.setAttribute('aria-disabled', 'true');
      list.appendChild(c);
      this.visible.push('\u0000create');
    }

    let group = undefined, count = 0;
    for (const value of matches) {
      if (count >= o.maxOptions) { msg('gs-hint', this.t('moreResults')); break; }
      const item = this.items.get(value);
      if (item.group !== group) {
        group = item.group;
        if (group) {
          const g = document.createElement('div');
          g.className = 'gs-group';
          g.setAttribute('role', 'presentation');
          g.appendChild(this.renderHook('group', label => escapeHtml(label), group));
          list.appendChild(g);
        }
      }
      const isSel = this.selected.includes(value);
      const el = document.createElement('div');
      el.className = `gs-option${isSel ? ' gs-selected' : ''}${item.className ? ` ${item.className}` : ''}`;
      el.setAttribute('role', 'option');
      el.id = `${this.id}-opt-${count}`;
      el.dataset.value = value;
      el.setAttribute('aria-selected', String(isSel));
      if (item.disabled || (atMax && !isSel)) el.setAttribute('aria-disabled', 'true');
      el.appendChild(this.renderHook('option', it => `<span class="gs-option-label">${this.highlight(it.label)}</span>`, item, { query: q, selected: isSel, highlight: s => this.highlight(s) }));
      list.appendChild(el);
      this.visible.push(value);
      count++;
    }

    if (this.remote.loading) msg('gs-loading', '', this.renderHook('loading', () => `<span class="gs-spinner" aria-hidden="true"></span>${escapeHtml(this.t('loading'))}`));
    else if (this.remote.error) msg('gs-error', this.t('loadError'));
    else if (!this.visible.length) msg('gs-empty', '', this.renderHook('empty', query => escapeHtml(this.t('noResults')), q));
    if (atMax) msg('gs-hint', this.t('maxReached', o.max));

    // keep an active option: the selected one, or the first one
    const firstSel = this.visible.findIndex(v => this.selected.includes(v));
    const keep = this.active >= 0 && this.active < this.visible.length ? this.active : -1;
    this.setActive(keep >= 0 ? keep : q ? this.nextEnabled(-1, 1) : firstSel >= 0 ? firstSel : this.nextEnabled(-1, 1), true);
  }

  optionEl(i) {
    const v = this.visible[i];
    if (v == null) return null;
    return v === '\u0000create' ? this.list.querySelector('.gs-create') : this.list.querySelector(`.gs-option[data-value="${CSS_ESCAPE(v)}"]`);
  }

  nextEnabled(from, step) {
    for (let i = from + step; i >= 0 && i < this.visible.length; i += step) {
      if (this.optionEl(i)?.getAttribute('aria-disabled') !== 'true') return i;
    }
    return from >= 0 && from < this.visible.length ? from : -1;
  }

  setActive(i, scroll = true) {
    this.optionEl(this.active)?.classList.remove('gs-active');
    const changed = i !== this.active;
    this.active = i;
    const hv = this.visible[i];
    if (changed && this.isOpen && hv != null) this.emit('highlight', hv === '\u0000create' ? { create: this.query.trim() } : this.items.get(hv));
    const el = this.optionEl(i);
    const owner = this.search || this.focusEl;
    if (el) {
      el.classList.add('gs-active');
      owner.setAttribute('aria-activedescendant', el.id);
      if (scroll) {
        const l = this.list, top = el.offsetTop, bottom = top + el.offsetHeight;
        if (top < l.scrollTop) l.scrollTop = top;
        else if (bottom > l.scrollTop + l.clientHeight) l.scrollTop = bottom - l.clientHeight;
      }
    } else owner.removeAttribute('aria-activedescendant');
  }

  announce(text) { this.live.textContent = ''; setTimeout(() => { this.live.textContent = text; }, 30); }

  /* ================= search and remote ================= */

  isRemote() { return !!(this.options.url || this.options.load); }

  setQuery(q) {
    this.query = q;
    this.active = -1;
    if (this.isRemote()) {
      clearTimeout(this.remote.timer);
      const trimmed = q.trim();
      if (trimmed.length >= this.options.minQueryLength || (this.options.preload && !trimmed)) {
        const cached = this.options.cache && this.remote.cache.get(trimmed);
        if (cached) { this.applyRemote(trimmed, cached.items, 1, cached.more); }
        else {
          this.remote.loading = true; this.remote.error = false; this.remote.results = [];
          this.remote.timer = setTimeout(() => this.loadRemote(trimmed, 1), this.options.debounce);
        }
      } else { this.remote.results = []; this.remote.loading = false; }
    }
    this.emit('search', q);
    if (this.isOpen) { this.renderList(); this.position(); }
  }

  async loadRemote(query, page = 1) {
    const o = this.options, r = this.remote;
    r.controller?.abort();
    const controller = new AbortController();
    r.controller = controller;
    r.loading = true; r.error = false;
    this.emit('loading', { query, page });
    if (page > 1 && this.isOpen) this.renderList();
    try {
      let result;
      if (o.load) result = await o.load(query, { page, signal: controller.signal, select: this });
      else {
        const { url, init } = this.request(query, page);
        const res = await fetch(url, { ...init, signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        result = await res.json();
      }
      if (controller.signal.aborted) return;
      // accept an array, { options | data | items | results }, and Laravel's paginator
      const listRaw = Array.isArray(result) ? result : (result.options ?? result.data ?? result.items ?? result.results ?? []);
      const more = !Array.isArray(result) && !!(result.more ?? result.has_more ?? result.hasMore ?? result.pagination?.more
        ?? (result.next_page_url != null ? true : result.current_page != null && result.last_page != null ? result.current_page < result.last_page : false));
      const items = listRaw.map(x => toOption(x, o.map)).filter(Boolean);
      if (o.cache && page === 1) r.cache.set(query, { items, more });
      this.applyRemote(query, items, page, more);
      this.emit('load', { query, page, options: items, more });
    } catch (error) {
      if (controller.signal.aborted || error.name === 'AbortError') return;
      r.loading = false; r.error = true;
      this.emit('error', { message: this.t('loadError'), error });
      if (this.isOpen) this.renderList();
    }
  }

  /**
   * Builds the request for url. {query} and {page} in the URL are filled in; without them, q and page
   * are added. params adds more. With fetchOptions.method 'POST' (or PUT), they're sent as a JSON body.
   */
  request(query, page) {
    const o = this.options;
    const extra = typeof o.params === 'function' ? (o.params(query, page, this) || {}) : (o.params || {});
    const placeholders = /\{(query|page)\}/.test(o.url);
    const values = placeholders ? { ...extra } : { q: query, page, ...extra };
    let url = o.url.replace(/\{query\}/g, encodeURIComponent(query)).replace(/\{page\}/g, page);
    const method = String(o.fetchOptions.method || 'GET').toUpperCase();
    const headers = { Accept: 'application/json', ...(o.fetchOptions.headers || {}) };
    const init = { ...o.fetchOptions, method, headers };
    if (method === 'GET' || method === 'HEAD') {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(values)) {
        if (v == null) continue;
        if (Array.isArray(v)) v.forEach(x => qs.append(`${k}[]`, x)); else qs.append(k, v);
      }
      const str = qs.toString();
      if (str) url += (url.includes('?') ? '&' : '?') + str;
    } else if (!o.fetchOptions.body) {
      init.body = JSON.stringify({ ...(placeholders ? {} : { q: query, page }), ...extra });
      init.headers = { 'Content-Type': 'application/json', ...headers };
    }
    return { url, init };
  }

  /** Remote: forgets cached results and loads the current search again. */
  reload() {
    this.remote.cache.clear();
    this.remote.results = null;
    if (this.isOpen) this.setQuery(this.query);
    return this;
  }

  /** Opens the list and searches for the text. */
  searchFor(text = '') {
    this.open();
    const t = String(text);
    if (this.searchOn()) this.search.value = t;
    else if (this.input) { this.input.value = t; this.sizeInput(); }
    this.setQuery(t);
    return this;
  }

  applyRemote(query, items, page, more) {
    const r = this.remote;
    if (query !== this.query.trim()) return;   // an older response
    for (const item of items) { if (!this.items.has(item.value)) this.order.push(item.value); this.items.set(item.value, { ...this.items.get(item.value), ...item }); }
    const values = items.map(i => i.value);
    r.results = page > 1 ? [...new Set([...(r.results || []), ...values])] : values;
    r.page = page; r.more = more; r.loading = false; r.error = false;
    if (this.isOpen) { this.renderList(); this.position(); }
  }

  /* ================= open, close, keyboard ================= */

  open() {
    if (this.isOpen || this.isDisabled) return this;
    if (!this.before('opening')) return this;
    this.isOpen = true;
    if (this.searchWrap) this.searchWrap.hidden = !this.searchOn();
    this.wrap.classList.add('gs-open');
    this.focusEl.setAttribute('aria-expanded', 'true');
    if (supportsPopover) { try { this.dropdown.showPopover(); } catch { /* already open */ } } else this.dropdown.hidden = false;
    if (this.isRemote() && (this.remote.results == null || this.query !== (this.remote.query ?? ''))) this.setQuery(this.query);
    this.renderList();
    this.position();
    if (this.searchOn()) { this.search.value = this.query; this.search.focus({ preventScroll: true }); }
    this.emit('open', this);
    return this;
  }

  /** Closes the list. reason: 'select', 'escape', 'tab', 'outside', 'toggle' or 'api'. */
  close(reason = 'api') {
    if (!this.isOpen) return this;
    const forced = reason === 'destroy' || reason === 'disable';
    if (!forced && !this.before('closing', { reason })) return this;
    const o = this.options;
    if (o.selectOnClose && !o.multiple && (reason === 'tab' || reason === 'outside')) {
      const v = this.visible[this.active];
      if (v != null && v !== '\u0000create' && this.optionEl(this.active)?.getAttribute('aria-disabled') !== 'true') this.select(v);
    }
    this.isOpen = false;
    this.wrap.classList.remove('gs-open', 'gs-above');
    this.focusEl.setAttribute('aria-expanded', 'false');
    this.focusEl.removeAttribute('aria-activedescendant');
    if (supportsPopover) { try { this.dropdown.hidePopover(); } catch { /* not open */ } } else this.dropdown.hidden = true;
    if (this.search && document.activeElement === this.search) this.focusEl.focus({ preventScroll: true });
    if (this.query) { this.query = ''; if (this.search) this.search.value = ''; if (this.input) { this.input.value = ''; this.sizeInput(); } }
    this.active = -1;
    this.emit('close', this);
    return this;
  }

  toggle() { return this.isOpen ? this.close('toggle') : this.open(); }

  /** Places the dropdown under the control, or above it when there is more room there. */
  position() {
    if (!this.isOpen) return;
    const dd = this.dropdown, r = this.control.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    let width = this.options.dropdownWidth || r.width;
    if (this.options.dropdownWidth === 'auto') {   // as wide as the longest option, never narrower than the field
      dd.style.width = 'max-content';
      width = Math.min(vw - 16, Math.max(r.width, dd.offsetWidth));
    }
    dd.style.width = `${width}px`;
    this.list.style.maxHeight = `${this.options.maxHeight}px`;
    const chrome = dd.offsetHeight - this.list.offsetHeight;
    const natural = dd.offsetHeight;
    const below = vh - r.bottom - 8, above = r.top - 8;
    const up = natural > below && above > below;
    const room = Math.max(120, (up ? above : below) - 4);
    if (natural > room) this.list.style.maxHeight = `${Math.max(60, room - chrome)}px`;
    const h = dd.offsetHeight;
    const rtl = getComputedStyle(this.wrap).direction === 'rtl';
    let left = rtl ? r.right - width : r.left;
    left = Math.max(8, Math.min(left, vw - width - 8));
    let top = up ? r.top - h - 4 : r.bottom + 4;
    if (!supportsPopover) {   // fallback: positioned inside the wrapper
      const w = this.wrap.getBoundingClientRect();
      left -= w.left; top -= w.top;
    }
    dd.style.left = `${left}px`;
    dd.style.top = `${top}px`;
    this.wrap.classList.toggle('gs-above', up);
    dd.classList.toggle('gs-above', up);
  }

  onKey(e) {
    const o = this.options;
    const key = e.key;
    if (this.isDisabled) return;
    if (!this.isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key) && !(key === ' ' && e.target === this.input)) { e.preventDefault(); this.open(); return; }
      if (key === 'Backspace' && this.input && !this.input.value && this.selected.length) { this.deselect(this.selected[this.selected.length - 1]); return; }
      if (key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && this.searchOn()) { this.open(); this.search.value = key; this.setQuery(key); e.preventDefault(); return; }
      if (key.length === 1 && !this.input && !this.searchOn() && !e.ctrlKey && !e.metaKey) { this.typeAhead(key); return; }
      if ((key === 'Delete' || key === 'Backspace') && !this.input && o.clearable && this.selected.length) { this.clear(); return; }
      return;
    }
    switch (key) {
      case 'ArrowDown': e.preventDefault(); this.setActive(this.nextEnabled(this.active, 1)); break;
      case 'ArrowUp': e.preventDefault(); this.setActive(this.nextEnabled(this.active, -1)); break;
      case 'PageDown': e.preventDefault(); this.setActive(this.nextEnabled(Math.min(this.visible.length - 1, this.active + 9), 1)); break;
      case 'PageUp': e.preventDefault(); this.setActive(this.nextEnabled(Math.max(0, this.active - 9), -1)); break;
      case 'Home': if (e.target === this.input || e.target === this.search) return; e.preventDefault(); this.setActive(this.nextEnabled(-1, 1)); break;
      case 'End': if (e.target === this.input || e.target === this.search) return; e.preventDefault(); this.setActive(this.nextEnabled(this.visible.length, -1)); break;
      case 'Enter': {
        e.preventDefault();
        const v = this.visible[this.active];
        if (v === '\u0000create') this.choose({ create: this.query.trim() });
        else if (v != null && this.optionEl(this.active)?.getAttribute('aria-disabled') !== 'true') this.choose(v);
        else if (o.create && this.query.trim()) this.choose({ create: this.query.trim() });
        break;
      }
      case 'Escape': e.preventDefault(); e.stopPropagation(); this.close('escape'); this.focusEl.focus(); break;   // stopPropagation: don't close the modal too
      case 'Tab': this.close('tab'); break;
      case 'Backspace':
        if (this.input && !this.input.value && this.selected.length) this.deselect(this.selected[this.selected.length - 1]);
        break;
      default:
        if (key.length === 1 && !this.input && !this.searchOn() && !e.ctrlKey && !e.metaKey) this.typeAhead(key);
    }
  }

  typeAhead(ch) {
    clearTimeout(this._typeTimer);
    this._typed = (this._typed || '') + fold(ch);
    this._typeTimer = setTimeout(() => { this._typed = ''; }, 700);
    const values = this.isOpen ? this.visible : this.order;
    const i = values.findIndex(v => v !== '\u0000create' && fold(this.items.get(v)?.label).startsWith(this._typed));
    if (i < 0) return;
    if (this.isOpen) this.setActive(i); else if (!this.options.multiple) this.select(values[i]);
  }

  /* ================= state ================= */

  get isDisabled() { return this.wrap.classList.contains('gs-disabled'); }

  disable() {
    this.close('disable');
    this.wrap.classList.add('gs-disabled');
    this.focusEl.setAttribute('aria-disabled', 'true');
    if (this.input) this.input.disabled = true; else this.control.tabIndex = -1;
    if (this.native) this.native.disabled = true;
    this.renderValue();
    return this;
  }

  enable() {
    this.wrap.classList.remove('gs-disabled');
    this.focusEl.removeAttribute('aria-disabled');
    if (this.input) this.input.disabled = false; else this.control.tabIndex = 0;
    if (this.native) this.native.disabled = false;
    this.renderValue();
    return this;
  }

  focus() { this.focusEl.focus(); return this; }
  setTheme(theme) { this.options.theme = theme; this.wrap.dataset.gsTheme = theme; return this; }
  setPlaceholder(text) { this.options.placeholder = text; this.renderValue(); return this; }

  /** Re-reads the native <select> after you change its options in HTML. */
  refresh() { if (this.native) { this.readNative(); this.renderValue(); if (this.isOpen) this.renderList(); } return this; }

  /* ================= events ================= */

  /** Listens to one event, several ('select deselect'), or all of them ('*', called with the name first). */
  on(ev, fn) {
    for (const name of String(ev).split(/\s+/).filter(Boolean)) (this.listeners[name] ||= []).push(fn);
    return this;
  }

  once(ev, fn) {
    const one = (...args) => { this.off(ev, one); return fn(...args); };
    one.original = fn;
    return this.on(ev, one);
  }

  /** Stops listening. Without a function, removes every listener for the event. */
  off(ev, fn) {
    for (const name of String(ev).split(/\s+/).filter(Boolean)) {
      this.listeners[name] = fn ? (this.listeners[name] || []).filter(f => f !== fn && f.original !== fn) : [];
    }
    return this;
  }

  /**
   * Calls the listeners, then fires a DOM event named gs:<event> on the <select> (bubbling, with the
   * payload in event.detail), so addEventListener, jQuery and Alpine can listen too.
   * Returns false when a cancelable event was cancelled.
   */
  emit(ev, payload, cancelable = false) {
    let ok = true;
    if (this.options.debug) console.debug(`[ghostSelect ${this.id}] ${ev}`, payload);
    for (const fn of [...(this.listeners[ev] || [])]) {
      try { if (fn(payload, this) === false && cancelable) ok = false; } catch (e) { console.error(e); }
    }
    for (const fn of [...(this.listeners['*'] || [])]) {
      try { fn(ev, payload, this); } catch (e) { console.error(e); }
    }
    const target = this.native || this.wrap;
    if (target && typeof CustomEvent !== 'undefined') {
      if (!target.dispatchEvent(new CustomEvent(`gs:${ev}`, { bubbles: true, cancelable, detail: payload }))) ok = false;
    }
    if (cancelable && payload?.defaultPrevented) ok = false;
    return ok;
  }

  /**
   * A cancelable event fired before something happens (opening, closing, selecting, deselecting,
   * clearing, creating). Call event.preventDefault() or return false to stop it.
   * Returns the event when allowed, or null.
   */
  before(type, detail = {}) {
    const ev = { type, ...detail, select: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    return this.emit(type, ev, true) ? ev : null;
  }

  destroy() {
    this.close('destroy');
    this.hideTip();
    document.removeEventListener('pointerdown', this._onDoc, true);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('scroll', this._onMove, true);
    this._ro?.disconnect();
    clearTimeout(this.remote.timer);
    this.remote.controller?.abort();
    const el = this.native || this.wrap.querySelector(':scope > :last-child');
    if (this.native) {
      this.native.removeEventListener('focus', this._onNativeFocus);
      this.native.removeEventListener('invalid', this._onInvalid);
      this.native.removeEventListener('change', this._onNativeChange);
      if (this._onReset) this.native.form?.removeEventListener('reset', this._onReset);
      this.native.classList.remove('gs-native');
      this.native.removeAttribute('aria-hidden');
      this.native.removeAttribute('tabindex');
    } else if (el) el.hidden = false;
    if (el) this.wrap.before(el);
    this.wrap.remove();
    delete (this.native || el || {}).ghostSelect;
    this.emit('destroy', this);
    this.listeners = {};
  }
}

const CSS_ESCAPE = v => (typeof window !== 'undefined' && window.CSS && window.CSS.escape ? window.CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
