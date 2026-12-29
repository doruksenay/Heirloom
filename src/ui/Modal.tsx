import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { focusLayer, openLayer, syncInert } from './modal-layers';

/**
 * Every window of the game: the dimmed backdrop, the dialog on it and its keyboard behaviour (ui/modal-layers.ts).
 * Write no `role="dialog"` elsewhere. Leave `onClose` out when the only way on is a choice (event cards, the job
 * board, a consent question): Escape then does nothing.
 */
export function Modal({
  labelledby,
  label,
  onClose,
  tapOutside = false,
  card = false,
  class: cls = '',
  alert = false,
  style,
  backdropStyle,
  focusKey,
  returnTo,
  children,
}: {
  labelledby?: string;
  label?: string;
  /** Closes without choosing anything. */
  onClose?: () => void;
  /** A tap on the backdrop closes too. */
  tapOutside?: boolean;
  /** A card in the middle of the screen instead of a sheet from the bottom. */
  card?: boolean;
  class?: string;
  alert?: boolean;
  style?: JSX.CSSProperties;
  backdropStyle?: JSX.CSSProperties;
  /** When this changes the same window shows something new (the next event): the focus starts over. */
  focusKey?: string;
  returnTo?: () => HTMLElement | null | undefined;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const shown = useRef(focusKey);
  useLayoutEffect(() => openLayer({ el: ref.current!, modal: true, onEscape: () => close.current, returnTo }), []);
  useLayoutEffect(() => {
    if (shown.current === focusKey) return;
    shown.current = focusKey;
    focusLayer(ref.current!);
  }, [focusKey]);
  // the screen behind may have drawn new parts
  useLayoutEffect(syncInert);
  return (
    <div class="sheet-backdrop" style={card ? { alignItems: 'center', justifyContent: 'center', ...backdropStyle } : backdropStyle} onClick={tapOutside ? (e) => e.target === e.currentTarget && close.current?.() : undefined}>
      <div
        ref={ref}
        class={`${card ? 'card' : 'sheet'}${cls ? ` ${cls}` : ''}`}
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={labelledby}
        aria-label={label}
        tabIndex={-1}
        style={style}
      >
        {children}
      </div>
    </div>
  );
}
