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
  createDelimiter?: string | null;
  /** Option fields (or data fields) that search looks in. Default ['label']. */
  searchFields?: string[];
  /** Most options rendered at once. Default 300. */
  maxOptions?: number;
  /** Remote search URL with {query} and {page}. Accepts arrays, { data }, { results } and Laravel paginators. */
  url?: string | null;
  /** Your own loader for any API. */
  load?: ((query: string, context: { page: number; signal: AbortSignal; select: GhostSelect }) => Promise<LoadResult>) | null;
  /** Turns each API item into an option. */
  map?: ((item: any) => OptionInput) | null;
  /** Passed to fetch() for url: headers, credentials… */
  fetchOptions?: RequestInit;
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
  dropdownWidth?: number | null;
  render?: RenderOptions;
  /** Add the CSS to the page when no stylesheet is loaded. Default true. */
  injectStyles?: boolean;
  nonce?: string | null;
  on?: { [K in keyof SelectEvents]?: (payload: SelectEvents[K], select: GhostSelect) => void };
}

export interface SelectEvents {
  ready: GhostSelect;
  change: string | string[];
  select: SelectOption;
  deselect: SelectOption;
  clear: GhostSelect;
  create: SelectOption;
  open: GhostSelect;
  close: GhostSelect;
  search: string;
  load: { query: string; page: number; options: SelectOption[]; more: boolean };
  error: { message: string; error: unknown };
  destroy: GhostSelect;
}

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
  select(value: string): boolean;
  deselect(value: string): boolean;
  clear(): this;

  setOptions(options: OptionInput[], settings?: { keepSelected?: boolean; silent?: boolean }): this;
  addOption(option: OptionInput | OptionInput[], settings?: { silent?: boolean }): this;
  removeOption(value: string): this;
  clearOptions(): this;
  getOption(value: string): SelectOption | null;
  createOption(text: string): Promise<SelectOption | null>;
  /** Re-reads the native <select> after you change its options in HTML. */
  refresh(): this;

  open(): void;
  close(): void;
  toggle(): void;
  focus(): this;
  enable(): this;
  disable(): this;
  setTheme(theme: GhostSelectOptions['theme']): this;
  setQuery(query: string): void;

  on<K extends keyof SelectEvents>(event: K, handler: (payload: SelectEvents[K], select: GhostSelect) => void): this;
  off<K extends keyof SelectEvents>(event: K, handler: (payload: SelectEvents[K], select: GhostSelect) => void): this;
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
