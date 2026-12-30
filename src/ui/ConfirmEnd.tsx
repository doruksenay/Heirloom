import { useLayoutEffect, useRef } from 'preact/hooks';
import type { GameState } from '../engine/types';
import { T, Tn, fmtInt } from '../i18n/ui';
import { useArmed } from './arming';
import { openLayer } from './modal-layers';

/**
 * The one question asked before a family is deleted (round 5: the summary, Settings, the rescue screen and the error
 * screens asked it in four different strengths). "Cancel" is the big, focused button; the delete is a small red one.
 * It opens where the button that asked it was, so both buttons ignore taps for a moment (arming.ts): a double tap must
 * not answer it. They stay enabled, so the focus and the look do not change.
 * It can sit inside a window: Escape then cancels the question first and leaves the window open (modal-layers.ts).
 */
export function ConfirmEnd({ title, body, yes, onYes, onNo }: { title: string; body: string; yes: string; onYes: () => void; onNo: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const no = useRef(onNo);
  no.current = onNo;
  const armed = useArmed('open');
  useLayoutEffect(() => openLayer({ el: box.current!, modal: false, onEscape: () => no.current }, () => cancel.current?.focus()), []);
  return (
    <div ref={box} class="card confirm-end" role="alertdialog" aria-labelledby="confirm-end-q" aria-describedby="confirm-end-body">
      <strong id="confirm-end-q">{title}</strong>
      <span class="muted" id="confirm-end-body">{body}</span>
      <button type="button" class="btn primary" ref={cancel} onClick={() => armed && onNo()}>
        {T('Cancel')}
      </button>
      <button type="button" class="btn small danger" onClick={() => armed && onYes()}>
        {yes}
      </button>
    </div>
  );
}

/** What deleting this family loses, counted from the save that would be deleted. */
export function familyLoss(s: GameState | null, heirsShown = false): string {
  if (!s) return T('This cannot be undone.');
  const d = s.dynasty;
  const h = d.heirlooms.length;
  const g = Math.max(d.generation, d.lives.length);
  const vars = { name: d.familyName, h: Tn(h, '{n} heirloom', '{n} heirlooms', { n: fmtInt(h) }), g: Tn(g, '{n} generation', '{n} generations', { n: fmtInt(g) }) };
  if (heirsShown)
    return T('This deletes the {name} family: the album, {h} and {g}. Your heirs above are lost too. This cannot be undone.', vars);
  if (d.lives.length || d.generation > 1)
    return T('This deletes the {name} family: the album, {h} and {g}. This cannot be undone.', vars);
  return Tn(h, 'This deletes the {name} family album and its {n} heirloom. This cannot be undone.', 'This deletes the {name} family album and its {n} heirlooms. This cannot be undone.', { name: d.familyName, n: fmtInt(h) });
}
