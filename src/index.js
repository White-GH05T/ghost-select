// ghostSelect: a searchable select for local, API and dynamic data. https://github.com/White-GH05T/ghost-select
import { GhostSelect, DEFAULTS, CSS } from './select.js';
import { LANGS } from './i18n.js';

export const VERSION = '1.2.0';

export function createSelect(target, options) { return new GhostSelect(target, options); }

const parseJson = v => { if (!v) return {}; try { return JSON.parse(v); } catch { return {}; } };
const bool = v => v != null && v !== 'false';

/**
 * Turns every element with data-ghost-select into a select. Options come from the attribute's JSON value
 * and data-* attributes: data-placeholder, data-theme, data-size, data-lang, data-dir, data-search="false",
 * data-clearable, data-max, data-max-chips, data-multiline, data-create, data-url, data-min-query-length, data-preload,
 * data-hide-selected, data-max-height, data-min-options-for-search, data-max-query-length, data-select-on-close,
 * data-close-on-select, data-width, data-dropdown-class, data-control-class, data-dropdown-width ("auto" or px),
 * data-create-delimiter (each character separates tags) and data-debug.
 */
export function autoInit(selector = '[data-ghost-select]', base = {}) {
  return [...document.querySelectorAll(selector)].filter(el => !el.ghostSelect).map(el => {
    const d = el.dataset;
    const o = { ...base, ...parseJson(d.ghostSelect) };
    if (d.placeholder) o.placeholder = d.placeholder;
    if (d.theme) o.theme = d.theme;
    if (d.size) o.size = d.size;
    if (d.lang) o.lang = d.lang;
    if (d.dir) o.dir = d.dir;
    if (d.search != null) o.searchable = bool(d.search);
    if (d.clearable != null) o.clearable = bool(d.clearable);
    if (d.max) o.max = +d.max;
    if (d.maxChips) o.maxChips = +d.maxChips;
    if (d.multiline != null) o.multiline = bool(d.multiline);
    if (d.create != null) o.create = bool(d.create);
    if (d.url) o.url = d.url;
    if (d.minQueryLength) o.minQueryLength = +d.minQueryLength;
    if (d.preload != null) o.preload = bool(d.preload);
    if (d.hideSelected != null) o.hideSelected = bool(d.hideSelected);
    if (d.maxHeight) o.maxHeight = +d.maxHeight;
    if (d.minOptionsForSearch) o.minOptionsForSearch = +d.minOptionsForSearch;
    if (d.maxQueryLength) o.maxQueryLength = +d.maxQueryLength;
    if (d.selectOnClose != null) o.selectOnClose = bool(d.selectOnClose);
    if (d.closeOnSelect != null) o.closeOnSelect = bool(d.closeOnSelect);
    if (d.width) o.width = d.width;
    if (d.dropdownClass) o.dropdownClass = d.dropdownClass;
    if (d.controlClass) o.controlClass = d.controlClass;
    if (d.dropdownWidth) o.dropdownWidth = d.dropdownWidth === 'auto' ? 'auto' : +d.dropdownWidth;
    if (d.createDelimiter) o.createDelimiter = [...d.createDelimiter];   // each character separates tags
    if (d.debug != null) o.debug = bool(d.debug);
    return new GhostSelect(el, o);
  });
}

Object.assign(GhostSelect, {
  VERSION, DEFAULTS, LANGS, css: CSS,
  create: createSelect, autoInit,
  get: el => (typeof el === 'string' ? document.querySelector(el) : el)?.ghostSelect || null,
});

export { CSS, GhostSelect, DEFAULTS, LANGS };
export default GhostSelect;
