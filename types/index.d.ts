// Type definitions for @white_ghost/ghost-select

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** Group heading the option is listed under. */
  group?: string | null;
  /** Extra fields for templates and search (searchFields can look in here). */
  data?: Record<string, any>;
  /** Extra class on the option element. */
  className?: string;
  /** Pre-select this option in setOptions(). */
  selected?: boolean;
  [key: string]: any;
}

export type OptionInput = SelectOption | { id: string | number; [key: string]: any } | string | number;

export interface RenderHelpers {
  /** Escapes text for safe use in HTML. */
  escape(text: unknown): string;
  select: GhostSelect;
}

export interface RenderOptions {
  /** Each option in the list. Return HTML (escape your values!) or a Node. */
  option?(option: SelectOption, state: { query: string; selected: boolean; highlight(text: string): string }, helpers: RenderHelpers): string | Node;
  /** The chosen value (single) or each chip (multiple). */
  item?(option: SelectOption, helpers: RenderHelpers): string | Node;
  group?(label: string, helpers: RenderHelpers): string | Node;
  empty?(query: string, helpers: RenderHelpers): string | Node;
  loading?(helpers: RenderHelpers): string | Node;
  create?(text: string, helpers: RenderHelpers): string | Node;
}

export type LoadResult = OptionInput[] | { options?: OptionInput[]; data?: OptionInput[]; items?: OptionInput[]; results?: OptionInput[]; more?: boolean; [key: string]: any };

export interface GhostSelectOptions {
  /** Options as objects or strings. Default: the native <select>'s options. */
  options?: OptionInput[] | null;
  multiple?: boolean | null;
  placeholder?: string | null;
  searchable?: boolean;
  clearable?: boolean | null;
  disabled?: boolean | null;
  /** Most selections allowed (multiple). */
  max?: number | null;
  /** Show this many chips, then "+N more". */
  maxChips?: number | null;
  /** Multiple: let chips wrap onto more lines so the field grows. Default false: one line, the same height as a single select, with "+N more". */
  multiline?: boolean;
  /** Remove chosen options from the list (multiple). */
  hideSelected?: boolean;
  closeOnSelect?: boolean | null;
  /** Let users add options. A function can return the option to add (or a Promise of it). */
  create?: boolean | ((text: string, context: { select: GhostSelect }) => OptionInput | Promise<OptionInput>);
  /** Typing this character creates a tag. Default ','. */
  /** Typing this creates a tag: a string, a list like [',', ';'], or a RegExp. Default ','. */
  createDelimiter?: string | string[] | RegExp | null;
  /** Your own splitting of typed text into tags. */
  tokenizer?: ((text: string, select: GhostSelect) => { tokens: string[]; rest?: string } | null) | null;
  /** Option fields (or data fields) that search looks in. Default ['label']. */
  searchFields?: string[];
  /** Most options rendered at once. Default 300. */
  maxOptions?: number;
  /** Single: hide the search box when there are fewer options than this. */
  minOptionsForSearch?: number;
  /** Longest search text. */
  maxQueryLength?: number | null;
  /** Your own search test. Default: every word must appear in searchFields, ignoring case and accents. */
  match?: ((option: SelectOption, query: string, helpers: { fold(text: string): string }) => boolean) | null;
  /** Orders the matching options. */
  sort?: ((options: SelectOption[], query: string) => SelectOption[]) | null;
  /** Single: closing the list with Tab or a click outside picks the highlighted option. */
  selectOnClose?: boolean;
  /** Remote search URL with {query} and {page}. Accepts arrays, { data }, { results } and Laravel paginators. */
  url?: string | null;
  /** Your own loader for any API. */
  load?: ((query: string, context: { page: number; signal: AbortSignal; select: GhostSelect }) => Promise<LoadResult>) | null;
  /** Turns each API item into an option. */
  map?: ((item: any) => OptionInput) | null;
  /** Passed to fetch() for url: headers, credentials… */
  fetchOptions?: RequestInit;
  /** Extra request parameters for url. Without {query} in the URL, q and page are added too. With fetchOptions.method 'POST', they're sent as JSON. */
  params?: Record<string, unknown> | ((query: string, page: number, select: GhostSelect) => Record<string, unknown>) | null;
  minQueryLength?: number;
  /** Load results on open, before typing (useful with minQueryLength). */
  preload?: boolean;
  debounce?: number;
  cache?: boolean;
  theme?: 'light' | 'dark' | 'auto' | 'paper' | 'ocean' | 'contrast' | 'minimal' | 'midnight' | (string & {});
  size?: 'sm' | 'md' | 'lg';
  dir?: 'ltr' | 'rtl' | 'auto' | null;
  lang?: 'en' | 'ar' | (string & {});
  labels?: Record<string, string | ((...args: any[]) => string)>;
  /** List height in px. Default 280. */
  maxHeight?: number;
  /** Dropdown width in px; default matches the control. */
  /** Dropdown width in px, 'auto' to fit the longest option, or null to match the field. */
  dropdownWidth?: number | 'auto' | null;
  /** The field's CSS width, like '320px' or '100%'. */
  width?: string | number | null;
  /** Extra classes on the field. */
  className?: string;
  /** Extra classes on the dropdown. */
  dropdownClass?: string;
  /** Extra classes on the box that shows the value. */
  controlClass?: string;
  /** Log every event to the console. */
  debug?: boolean;
  render?: RenderOptions;
  /** Add the CSS to the page when no stylesheet is loaded. Default true. */
  injectStyles?: boolean;
  nonce?: string | null;
  on?: { [K in keyof SelectEvents]?: (payload: SelectEvents[K], select: GhostSelect) => unknown };
}

/** The event object of the cancelable events. Call preventDefault() or return false to stop what is about to happen. */
export interface BeforeEvent {
  type: string;
  select: GhostSelect;
  defaultPrevented: boolean;
  preventDefault(): void;
}

export type CloseReason = 'select' | 'escape' | 'tab' | 'outside' | 'toggle' | 'api';

export interface SelectEvents {
  ready: GhostSelect;
  /** Before the list opens. Cancelable. */
  opening: BeforeEvent;
  open: GhostSelect;
  /** Before the list closes. Cancelable. */
  closing: BeforeEvent & { reason: CloseReason };
  close: GhostSelect;
  /** Before an option is chosen. Cancelable. */
  selecting: BeforeEvent & { value: string; option: SelectOption };
  select: SelectOption;
  /** Before an option is removed. Cancelable. */
  deselecting: BeforeEvent & { value: string; option: SelectOption };
  deselect: SelectOption;
  /** Before everything is removed. Cancelable. */
  clearing: BeforeEvent & { options: SelectOption[] };
  /** The options that were removed. */
  clear: SelectOption[];
  /** Before a typed option is created. Cancelable; change text to change what is created. */
  creating: BeforeEvent & { text: string };
  create: SelectOption;
  change: string | string[];
  /** Tried to choose more than max allows. */
  limit: { max: number; value: string; option: SelectOption };
  /** The option highlighted with the keyboard or mouse. */
  highlight: SelectOption | { create: string };
  search: string;
  /** A remote request is starting. */
  loading: { query: string; page: number };
  load: { query: string; page: number; options: SelectOption[]; more: boolean };
  error: { message: string; error: unknown };
  /** The options changed. */
  update: SelectOption[];
  focus: GhostSelect;
  blur: GhostSelect;
  destroy: GhostSelect;
}

export type SelectEventName = keyof SelectEvents;

export declare class GhostSelect {
  constructor(target: string | HTMLElement, options?: GhostSelectOptions);
  readonly options: GhostSelectOptions;
  readonly native: HTMLSelectElement | null;
  readonly wrap: HTMLDivElement;
  readonly control: HTMLDivElement;
  readonly dropdown: HTMLDivElement;
  /** The × button that clears the value. */
  readonly clearBtn: HTMLButtonElement;
  readonly list: HTMLDivElement;
  readonly search: HTMLInputElement | null;
  readonly input: HTMLInputElement | null;
  readonly isOpen: boolean;
  readonly isDisabled: boolean;

  /** The value (single) or the values (multiple). */
  getValue(): string | string[];
  getSelected(): SelectOption[];
  setValue(value: string | string[] | null, options?: { silent?: boolean }): this;
  /** True when the option was chosen; false when it is disabled, already chosen, over max, or cancelled. */
  select(value: string): boolean;
  deselect(value: string): boolean;
  clear(): this;
  deselectAll(): this;
  /** Multiple: chooses every enabled option, up to max. With visible, only the options the search shows. */
  selectAll(options?: { visible?: boolean }): this;
  isSelected(value: string): boolean;
  /** The chosen label, or labels for a multiple select. */
  getText(): string | string[];

  setOptions(options: OptionInput[], settings?: { keepSelected?: boolean; silent?: boolean }): this;
  addOption(option: OptionInput | OptionInput[], settings?: { silent?: boolean }): this;
  removeOption(value: string): this;
  clearOptions(): this;
  getOption(value: string): SelectOption | null;
  /** Every option, in display order. */
  getOptions(): SelectOption[];
  /** Changes an option in place: label, disabled, group, className or data. */
  updateOption(value: string, changes: Partial<Omit<SelectOption, 'value'>>): this;
  disableOption(value: string): this;
  enableOption(value: string): this;
  createOption(text: string): Promise<SelectOption | null>;
  /** Re-reads the native <select> after you change its options in HTML. */
  refresh(): this;

  open(): this;
  close(reason?: CloseReason): this;
  toggle(): this;
  focus(): this;
  enable(): this;
  disable(): this;
  setTheme(theme: GhostSelectOptions['theme']): this;
  setPlaceholder(text: string): this;
  setQuery(query: string): void;
  /** Opens the list and searches for the text. */
  searchFor(text: string): this;
  /** Remote: forgets cached results and loads the current search again. */
  reload(): this;

  /** Return false (or call event.preventDefault() on a cancelable event) to stop it. */
  on<K extends SelectEventName>(event: K, handler: (payload: SelectEvents[K], select: GhostSelect) => unknown): this;
  /** Several events at once, separated by spaces, like 'select deselect'. */
  on(events: string, handler: (payload: any, select: GhostSelect) => unknown): this;
  /** Every event, with its name first. */
  on(event: '*', handler: (name: SelectEventName, payload: any, select: GhostSelect) => void): this;
  once<K extends SelectEventName>(event: K, handler: (payload: SelectEvents[K], select: GhostSelect) => unknown): this;
  /** Without a handler, removes every listener for the event. */
  off(event: string, handler?: (...args: any[]) => unknown): this;
  destroy(): void;

  static VERSION: string;
  static DEFAULTS: GhostSelectOptions;
  static LANGS: Record<string, Record<string, unknown>>;
  /** The component's CSS as a string. */
  static css: string;
  static create(target: string | HTMLElement, options?: GhostSelectOptions): GhostSelect;
  static autoInit(selector?: string, options?: GhostSelectOptions): GhostSelect[];
  static get(element: string | HTMLElement): GhostSelect | null;
}

export declare const VERSION: string;
export declare const CSS: string;
export declare const DEFAULTS: GhostSelectOptions;
export declare const LANGS: Record<string, Record<string, unknown>>;
export declare function createSelect(target: string | HTMLElement, options?: GhostSelectOptions): GhostSelect;
export declare function autoInit(selector?: string, options?: GhostSelectOptions): GhostSelect[];
export default GhostSelect;

declare global {
  interface Window { GhostSelect: typeof GhostSelect }
  interface HTMLElement { ghostSelect?: GhostSelect }
}
