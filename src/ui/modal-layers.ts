/**
 * Keyboard behaviour of every window in the game (playtest round 6, #37): the Bank sheet took no focus, Escape did
 * nothing, and Tab walked the buttons behind it, so Enter aged the player up while a window was open. One module now
 * keeps the open windows and does the four things each of them needs:
 *  - opening moves the focus into the window (onto the window itself, so a held Enter never answers it);
 *  - Tab and Shift+Tab stay inside; everything behind it is `inert`;
 *  - Escape closes it, unless it has no way out but a choice (no `onEscape`): then Escape does nothing at all;
 *  - closing gives the focus back to the button that opened it.
 * Windows use it through ui/Modal.tsx; a question inside a window (ConfirmEnd) is a layer that is not modal: Escape
 * answers it before the window around it.
 */
export interface Layer {
  el: HTMLElement;
  modal: boolean;
  /** What Escape does. Read when the key is pressed; undefined means Escape is ignored. */
  onEscape: () => (() => void) | undefined;
  /** Where the focus goes when the button that opened it is gone. */
  returnTo?: () => HTMLElement | null | undefined;
}

type Open = Layer & { back: HTMLElement | null; slot?: { parent: Element; index: number } };

const layers: Open[] = [];
/** The elements this module made inert, so it never touches anybody else's attribute. */
let inerted = new Set<Element>();
/** While a window is closing: a window that opens in the same render takes over its way back. */
let closing: { back: HTMLElement | null; returnTo?: Layer['returnTo'] } | null = null;

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]';
const AGE_BUTTON = '.age-pill, .age-disc';

const usable = (el: HTMLElement | null | undefined): el is HTMLElement =>
  !!el && el.isConnected && !(el as HTMLButtonElement).disabled && !el.closest('[inert]') && el.getClientRects().length > 0;

export const focusables = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && usable(el));

const zOf = (l: Layer): number => Number(getComputedStyle(l.el.parentElement ?? l.el).zIndex) || 0;

/** The window the player sees on top: the highest z-index, then the later one in the page (not the last opened). */
export function topModal(): Layer | undefined {
  let top: Open | undefined;
  for (const l of layers) {
    if (!l.modal) continue;
    if (!top) top = l;
    else {
      const d = zOf(l) - zOf(top);
      if (d > 0 || (d === 0 && top.el.compareDocumentPosition(l.el) & 4 /* FOLLOWING */)) top = l;
    }
  }
  return top;
}

/** Makes everything around the top window inert. The toast stays readable: it is a live message above the window. */
export function syncInert(): void {
  const next = new Set<Element>();
  const top = topModal();
  for (let node: Element | null | undefined = top?.el; node && node !== document.body; node = node.parentElement)
    for (const sib of Array.from(node.parentElement?.children ?? []))
      if (sib !== node && !sib.classList.contains('toast')) next.add(sib);
  for (const el of inerted) if (!next.has(el)) el.removeAttribute('inert');
  for (const el of next) if (!el.hasAttribute('inert')) el.setAttribute('inert', '');
  inerted = next;
}

export const focusLayer = (el: HTMLElement): void => el.focus({ preventScroll: true });

/** Registers an open window; the returned function closes it. */
export function openLayer(layer: Layer, focus?: () => void): () => void {
  if (!layers.length) document.addEventListener('keydown', onKeyDown);
  const active = document.activeElement as HTMLElement | null;
  const back = closing?.back ?? (active && active !== document.body && !layer.el.contains(active) ? active : null);
  const open: Open = { ...layer, returnTo: layer.returnTo ?? closing?.returnTo, back };
  layers.push(open);
  syncInert();
  const top = topModal();
  // a window that opens under another one (a card below the alpha welcome) waits for its turn
  if (!top || top.el === layer.el || top.el.contains(layer.el)) (focus ?? (() => focusLayer(layer.el)))();
  return () => {
    const i = layers.indexOf(open);
    if (i < 0) return;
    layers.splice(i, 1);
    const parent = open.el.parentElement;
    if (!open.modal && parent) open.slot = { parent, index: Array.from(parent.children).indexOf(open.el) };
    closing = { back: open.back, returnTo: open.returnTo };
    // after the render that removed it, so the button behind is enabled again
    queueMicrotask(() => {
      closing = null;
      syncInert();
      giveBack(open);
    });
    if (!layers.length) document.removeEventListener('keydown', onKeyDown);
  };
}

function giveBack(closed: Open): void {
  const top = topModal();
  const active = document.activeElement as HTMLElement | null;
  // something else took the focus meanwhile (the next window, or the player)
  if (active && active !== document.body && active.isConnected && !active.closest('[inert]') && (!top || top.el.contains(active))) return;
  // a question that replaced its own button: the button is back in the same place, as a new element
  const slot = closed.slot?.parent.children[closed.slot.index] as HTMLElement | undefined;
  for (const el of [closed.back, slot?.tagName === 'BUTTON' ? slot : null, closed.returnTo?.()])
    if (usable(el) && (!top || top.el.contains(el))) return focusLayer(el);
  if (top) return focusLayer(top.el);
  const age = document.querySelector<HTMLElement>(AGE_BUTTON);
  if (closed.modal && usable(age)) focusLayer(age);
}

export function onKeyDown(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.isComposing) return;
  const top = topModal();
  if (e.key === 'Escape') {
    const inner = layers.filter((l) => !l.modal && (!top || top.el.contains(l.el))).pop();
    const target = inner ?? top;
    if (!target) return;
    e.preventDefault();
    if (!e.repeat) target.onEscape()?.(); // a held key closes one window, not all of them
    return;
  }
  if (e.key !== 'Tab' || !top) return;
  const list = focusables(top.el);
  const active = document.activeElement as HTMLElement | null;
  if (!list.length) {
    e.preventDefault();
    return focusLayer(top.el);
  }
  const first = list[0];
  const last = list[list.length - 1];
  const inside = !!active && active !== top.el && top.el.contains(active);
  if (e.shiftKey ? !inside || active === first : !inside || active === last) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}
