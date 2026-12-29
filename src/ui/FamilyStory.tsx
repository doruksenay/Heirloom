import { useEffect, useState } from 'preact/hooks';
import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { familyStoryPerson } from '../content/base/family-loan';
import { familyStoryImage, shareFamilyStory } from './familyStoryShare';
import { trackFamilyLoan } from './playlog';
import type { GameState } from '../engine/types';

/** Marks the story card as offered, so the Life screen opens it by itself only once. */
export function markFamilyStorySeen(s: GameState): void {
  const st = familyStoryPerson(s)?.familyLoan;
  if (st) st.cardSeen = true;
}

/** The share button, for the Life sheet and the aunt's or uncle's page. */
export function FamilyStoryShareButton({ app, surface, primary = true }: { app: AppApi; surface: 'life' | 'family'; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy || !app.game) return;
    setBusy(true);
    const res = await shareFamilyStory(app.game, app.lang, surface);
    setBusy(false);
    if (res === 'downloaded') app.toast(T('Card saved. Share it anywhere.'));
    else if (res === 'failed') app.toast(T('The card could not be made on this device.'));
  };
  return (
    <button type="button" class={`btn${primary ? ' primary' : ' small'}`} disabled={busy} onClick={share}>
      {busy ? T('Making the card…') : T('Share the card')}
    </button>
  );
}

/**
 * Life screen: once the heir's first year after their decision is written (family-loan.ts heirOutcome), a sheet opens
 * by itself, once, with the card itself as a preview and a way to share or save it.
 */
export function FamilyStoryPrompt({ app, blocked }: { app: AppApi; blocked: boolean }) {
  const s = app.game!;
  const st = familyStoryPerson(s)?.familyLoan;
  const due = !!st && !st.cardSeen && !s.daily && !s.dead;
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!due || blocked || open) return;
    setOpen(true);
    app.act(markFamilyStorySeen);
    trackFamilyLoan('card_shown', { gen: s.dynasty.generation });
  }, [due, blocked]);
  useEffect(() => {
    if (!open) return;
    let url: string | null = null;
    let live = true;
    void familyStoryImage(s, app.lang).then((made) => {
      if (!live || !made) return;
      url = URL.createObjectURL(made.blob);
      setPreview(url);
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, app.lang]);
  if (!open) return null;
  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div class="sheet family-story-sheet" role="dialog" aria-modal="true" aria-labelledby="family-story-title">
        <h2 id="family-story-title" class="event-title">
          {T('Your family story is ready')}
        </h2>
        <p class="item-sub" style={{ margin: 0 }}>
          {T('A year after your decision, here is how it turned out. Share it as a card.')}
        </p>
        <div class="family-story-preview">{preview ? <img src={preview} alt={T('Family story card')} /> : <div class="family-story-wait" />}</div>
        <div class="list" style={{ gap: '10px' }}>
          <FamilyStoryShareButton app={app} surface="life" />
          <button type="button" class="btn ghost" onClick={() => setOpen(false)}>
            {T('Not now')}
          </button>
        </div>
      </div>
    </div>
  );
}
