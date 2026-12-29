// Playtest round 6, package 10: keyboard use of windows (#37), high contrast (#38), the album (#48), big text on a
// small phone (#49) and the Turkish letters Fredoka lacks (#50).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(f, 'utf8');
const uiFiles = (dir = 'src/ui'): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? uiFiles(join(dir, e.name)) : /\.tsx$/.test(e.name) ? [join(dir, e.name)] : []));

/** Just enough of a page for ui/modal-layers.ts (the tests run without a browser). */
class El {
  children: El[] = [];
  parentElement: El | null = null;
  attrs = new Map<string, string>();
  disabled = false;
  z = 0;
  tabIndex: number;
  constructor(public tagName: string, public cls = '') {
    this.tabIndex = tagName === 'BUTTON' ? 0 : -1;
  }
  add(...kids: El[]) {
    for (const k of kids) (k.parentElement = this), this.children.push(k);
    return this;
  }
  remove() {
    const c = this.parentElement!.children;
    c.splice(c.indexOf(this), 1);
    this.parentElement = null;
  }
  get classList() {
    return { contains: (c: string) => this.cls.split(' ').includes(c) };
  }
  get isConnected(): boolean {
    return this === doc.body || !!this.parentElement?.isConnected;
  }
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v);
  }
  removeAttribute(k: string) {
    this.attrs.delete(k);
  }
  hasAttribute(k: string) {
    return this.attrs.has(k);
  }
  contains(o: El | null): boolean {
    for (let n = o; n; n = n.parentElement) if (n === this) return true;
    return false;
  }
  closest(_: '[inert]'): El | null {
    for (let n: El | null = this; n; n = n.parentElement) if (n.hasAttribute('inert')) return n;
    return null;
  }
  all(): El[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  querySelectorAll() {
    return this.all().filter((e) => e.tagName === 'BUTTON');
  }
  compareDocumentPosition(o: El) {
    const l = doc.body.all();
    return l.indexOf(o) > l.indexOf(this) ? 4 : 2;
  }
  getClientRects() {
    return [1];
  }
  focus() {
    if (!this.disabled && !this.closest('[inert]')) doc.activeElement = this;
  }
}
const doc = {
  body: new El('BODY'),
  activeElement: null as El | null,
  onkey: null as ((e: unknown) => void) | null,
  addEventListener: (_: string, f: (e: unknown) => void) => void (doc.onkey = f),
  removeEventListener: () => void (doc.onkey = null),
  querySelector: () => doc.body.all().find((e) => e.cls.includes('age-pill')) ?? null,
};
const key = (k: string, more: object = {}) => {
  const e = { key: k, defaultPrevented: false, preventDefault: () => void (e.defaultPrevented = true), ...more };
  doc.onkey?.(e);
  return e;
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('#37 windows and the keyboard', async () => {
  const { openLayer } = await import('../src/ui/modal-layers');
  let bank: El, age: El, screen: El, nav: El, shell: El, toast: El;
  const win = (n = 2, z = 20) => {
    const btns = Array.from({ length: n }, () => new El('BUTTON'));
    const el = new El('DIV', 'sheet').add(...btns);
    const back = new El('DIV', 'sheet-backdrop').add(el);
    back.z = z;
    return { back, el, btns };
  };
  const open = (el: El, onClose?: () => void, modal = true, focus?: () => void) =>
    openLayer({ el: el as unknown as HTMLElement, modal, onEscape: () => onClose }, focus);
  beforeEach(() => {
    bank = new El('BUTTON', 'ledger-bank');
    age = new El('BUTTON', 'btn primary age-pill');
    screen = new El('DIV', 'screen').add(bank, age);
    nav = new El('NAV').add(new El('BUTTON'));
    toast = new El('DIV', 'toast');
    shell = new El('DIV', 'shell').add(screen, nav, toast);
    doc.body = new El('BODY').add(shell);
    doc.activeElement = doc.body;
    vi.stubGlobal('document', doc);
    vi.stubGlobal('getComputedStyle', (e: El) => ({ zIndex: String(e.z) }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('takes the focus, keeps Tab inside, makes the page behind inert and gives the focus back on Escape', async () => {
    bank.focus();
    const w = win();
    screen.add(w.back);
    const close = open(w.el, () => (w.back.remove(), close()));
    expect(doc.activeElement).toBe(w.el); // the window, not a button: a held Enter answers nothing
    expect([bank, age, nav].every((e) => e.hasAttribute('inert'))).toBe(true);
    expect([w.back, screen, shell, toast].some((e) => e.hasAttribute('inert'))).toBe(false);
    age.focus();
    expect(doc.activeElement).toBe(w.el);
    key('Tab');
    expect(doc.activeElement).toBe(w.btns[0]);
    key('Tab', { shiftKey: true });
    expect(doc.activeElement).toBe(w.btns[1]);
    key('Tab');
    expect(doc.activeElement).toBe(w.btns[0]);
    key('Escape');
    await flush();
    expect(doc.activeElement).toBe(bank);
    expect(doc.body.all().some((e) => e.hasAttribute('inert'))).toBe(false);
    expect(doc.onkey).toBeNull();
  });

  it('Escape answers no decision card, and Age up has the focus again after the answer', async () => {
    age.focus();
    age.disabled = true;
    const w = win(3);
    screen.add(w.back);
    const close = open(w.el);
    expect(key('Escape').defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(w.el);
    w.back.remove();
    close();
    age.disabled = false;
    await flush();
    expect(doc.activeElement).toBe(age);
  });

  it('Escape cancels the question inside a window first, then closes the window', async () => {
    bank.focus();
    const w = win();
    screen.add(w.back);
    const shut: string[] = [];
    const closeW = open(w.el, () => (shut.push('window'), w.back.remove(), closeW()));
    w.btns[1].focus();
    const cancel = new El('BUTTON');
    const q = new El('DIV', 'confirm-end').add(cancel);
    w.el.add(q);
    const closeQ = open(q, () => (shut.push('question'), closeQ(), q.remove()), false, () => cancel.focus());
    expect(doc.activeElement).toBe(cancel);
    key('Escape');
    await flush();
    expect(shut).toEqual(['question']);
    expect(doc.activeElement).toBe(w.btns[1]);
    key('Escape', { repeat: true }); // still held down
    expect(shut).toEqual(['question']);
    key('Escape');
    await flush();
    expect(shut).toEqual(['question', 'window']);
    expect(doc.activeElement).toBe(bank);
  });

  it('the window on top has the keyboard, whichever opened last; one window following another keeps the way back', async () => {
    bank.focus();
    const alpha = win(1, 900);
    shell.add(alpha.back);
    const closeA = open(alpha.el, () => undefined);
    const card = win(1, 20);
    screen.add(card.back);
    const closeC = open(card.el);
    expect(doc.activeElement).toBe(alpha.el);
    expect(screen.hasAttribute('inert')).toBe(true);
    alpha.back.remove();
    closeA();
    await flush();
    expect(doc.activeElement).toBe(card.el);
    // the card is answered and the next window opens in the same render
    card.back.remove();
    closeC();
    const next = win(1);
    screen.add(next.back);
    const closeN = open(next.el);
    await flush();
    expect(doc.activeElement).toBe(next.el);
    next.back.remove();
    closeN();
    await flush();
    expect(doc.activeElement).toBe(age);
  });

  it('every window is a Modal; cards that need a choice give Escape nothing to do', () => {
    for (const f of uiFiles()) if (!f.endsWith('Modal.tsx')) expect(read(f), f).not.toMatch(/\saria-modal="true"|class="sheet-backdrop"|role="dialog"/);
    const tags = uiFiles().flatMap((f) => read(f).match(/<Modal\b[^\n]*/g) ?? []);
    expect(tags.length).toBeGreaterThanOrEqual(13);
    const noEscape = tags.filter((t) => !t.includes('onClose=')).map((t) => t.match(/labelledby="([^"]+)"/)?.[1]);
    expect(noEscape.sort()).toEqual(['consent-title', 'ev-title', 'jobs-title', 'stale-tab-title']);
  });
});

const css = read('src/ui/styles.css');

describe('#38 white words on the accent', async () => {
  const { THEMES } = await import('../src/themes/registry');
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  it('high contrast writes in dark ink that reads at 4.5:1 or better on every accent and along the whole primary gradient', () => {
    const ink = css.match(/html\[data-contrast='high'\] \{ --accent-ink: (#[0-9A-F]{6}) !important; \}/)?.[1];
    expect(ink).toBeTruthy();
    for (const th of THEMES)
      for (const back of [th.tokens['--accent'], ...(th.tokens['--btn-primary']?.match(/#[0-9A-F]{6}/gi) ?? [])]) expect(ratio(ink!, back), `${th.id} ${back}`).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/html\[data-contrast='high'\] \.chip-tab\.on \{ color: var\(--accent-ink\); \}/);
  });
  it('the default look keeps its white ink (an art decision)', () => {
    for (const id of ['evening', 'daylight', 'bloom']) expect(THEMES.find((t) => t.id === id)!.tokens['--accent-ink']).toBe('#FFFFFF');
  });
});

describe('#48 families in the album', () => {
  it('a long family starts folded, one person to a line, and the fold always hides three or more', async () => {
    const { shownPeople } = await import('../src/ui/Households');
    expect([1, 8, 9, 60].map(shownPeople)).toEqual([1, 8, 6, 6]);
    const src = read('src/ui/Households.tsx');
    expect(src).toContain('<ul class="hh-people item-sub">');
    expect(src).not.toMatch(/\.join\(', '\)/);
  });
  it('the buttons say whose story and whose people they open, starting with the words on them', async () => {
    const src = read('src/ui/Households.tsx');
    expect(src).toContain('aria-label={`${storyText}: ${whose}`}');
    expect(src).toContain('aria-label={`${moreText}: ${whose}`}');
    const { TR } = await import('../src/i18n/ui');
    expect(TR['Show {n} more people']).toBe('{n} kişi daha göster');
    expect(TR['Show fewer people']).toBeTruthy();
  });
});

describe('#49 big text on a small phone', () => {
  it('names and jobs wrap instead of being cut, at the largest text size and on a 320 px phone', () => {
    expect(css).toMatch(/html\[data-text='xlarge'\] \.life-name, html\[data-text='xlarge'\] \.life-meta \{ white-space: normal;/);
    expect(css).toMatch(/@media \(max-width: 339px\) \{ \.life-name, \.life-meta \{ white-space: normal;/);
  });
  it('a tile is as wide as its longest word, and the "5/5 this year" badge drops to a second line when it does not fit', () => {
    expect(css).toMatch(/\.tiles \{ display: flex; flex-wrap: wrap;/);
    expect(css).toMatch(/\.tile \{ flex: 1 1 28%; min-width: min-content;/);
    expect(css).not.toMatch(/\.tile \.k \{[^}]*overflow-wrap: anywhere/);
    expect(css).toMatch(/\.section-head \{ display: flex; flex-wrap: wrap;/);
  });
  it('every dropdown takes the theme’s colours', () => {
    for (const f of uiFiles()) for (const m of read(f).matchAll(/<select\b[\s\S]{0,40}/g)) expect(m[0], f).toMatch(/class="pick"|id="(country|city)"/); // those two sit in a .field
    expect(css).toMatch(/\.pick \{[^}]*background: var\(--surface-2\); color: var\(--text\)/);
  });
});

describe('#50 ş, ğ and İ in the display face', () => {
  it('the Fredoka themes take the letters Fredoka lacks from the heaviest Nunito, and only those letters', async () => {
    const { THEMES } = await import('../src/themes/registry');
    const fredoka = THEMES.filter((t) => t.tokens['--font-display'].includes('Fredoka'));
    expect(fredoka.map((t) => t.id)).toEqual(['evening', 'daylight', 'bloom']);
    for (const t of fredoka) expect(t.tokens['--font-display']).toMatch(/^'Fredoka', 'Fredoka TR', 'Nunito'/);
    const face = read('src/ui/fonts/bloom.css').match(/@font-face \{[\s\S]*?\}/)![0];
    expect(face).toContain('nunito-latin-ext-900-normal.woff2');
    expect(face).toContain('unicode-range: U+011E-011F, U+0130, U+015E-015F;');
  });
});
