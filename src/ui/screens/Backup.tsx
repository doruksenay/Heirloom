import { useRef, useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { T, Tn } from '../../i18n/ui';
import { purchases } from '../../platform/purchases';
import { formatCode, parseCode } from '../../platform/recovery';
import { familyFileName, readFamilyFile, toFamilyFile, type ReadFamilyFile } from '../../platform/family-file';
import { shareFile } from '../../platform/share';
import { ConfirmEnd } from '../ConfirmEnd';
import { track } from '../../platform/analytics';
import { withExport } from '../../platform/web-alpha';
import { WEB_PUBLIC } from '../../platform/channel';
import { keptFamilies, type KeptFamily } from '../../platform/storage';
import type { GameState, Lang } from '../../engine/types';

/** What a loaded family replaces: a browser is not a phone (T5-12). */
const takesPlace = () => (WEB_PUBLIC ? T('It takes the place of the family in this browser.') : T('It takes the place of the family on this phone.'));

const col = { display: 'flex', flexDirection: 'column', gap: '10px' } as const;

/** Copies text; true when it worked (the clipboard API can be missing or refused). */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The code with Copy and Share. Also used by the one-time card after the first purchase (Store). */
export function PurchaseCodeBox({ app }: { app: AppApi }) {
  const code = app.profile.purchaseCode;
  if (!code) return null;
  const shown = formatCode(code);
  const text = T('My Heirloom purchase code: {code}', { code: shown });
  return (
    <div style={col}>
      <div class="purchase-code" style={{ fontFamily: 'var(--font-figures, monospace)', fontSize: 'calc(20px * var(--fs, 1))', letterSpacing: '0.06em', userSelect: 'all' }}>
        {shown}
      </div>
      <div class="row" style={{ gap: '8px' }}>
        <button type="button" class="btn small" onClick={async () => app.toast((await copy(shown)) ? T('Code copied.') : T('Could not copy. Write the code down.'))}>
          {T('Copy')}
        </button>
        {typeof navigator !== 'undefined' && !!navigator.share && (
          <button type="button" class="btn small ghost" onClick={() => void navigator.share({ text }).catch(() => undefined)}>
            {T('Share')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Settings > Purchases: the recovery code, and the way to use one from another phone. */
export function PurchaseRecovery({ app }: { app: AppApi }) {
  const [entering, setEntering] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  if (purchases.kind === 'off') return null;
  const parsed = parseCode(input);
  const recover = async () => {
    if (!parsed) return;
    setBusy(true);
    const r = await app.recoverPurchases(parsed);
    setBusy(false);
    if (!r.ok) return app.toast(r.reason === 'offline' ? T('Could not reach the store. Check your connection and try again.') : T('Purchases are only available in the app.'));
    setEntering(false);
    setInput('');
    app.toast(r.count ? Tn(r.count, 'Restored {n} purchase.', 'Restored {n} purchases.') : T('That code has no purchases yet.'));
  };
  return (
    <section class="card" style={col}>
      <div class="item-title">{T('Your purchase code')}</div>
      <div class="item-sub">{T('Keep this code somewhere safe. On a new phone, try Restore purchases in the Store first. If that does not bring them back (another Apple ID, or a switch between iPhone and Android), enter this code.')}</div>
      <PurchaseCodeBox app={app} />
      {entering ? (
        <>
          <div class="field">
            <label for="recovery-code">{T('Code from your other phone')}</label>
            <input
              id="recovery-code"
              value={input}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              maxLength={24}
              autocapitalize="characters"
              autocomplete="off"
              onInput={(e) => setInput(e.currentTarget.value)}
            />
          </div>
          {input.trim().length > 0 && !parsed && <div class="item-sub">{T('A code has 16 letters and digits.')}</div>}
          <div class="row" style={{ gap: '8px' }}>
            <button type="button" class="btn small primary" disabled={!parsed || busy} onClick={recover}>
              {T('Bring my purchases')}
            </button>
            <button type="button" class="btn small ghost" onClick={() => setEntering(false)}>
              {T('Cancel')}
            </button>
          </div>
        </>
      ) : (
        <button type="button" class="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setEntering(true)}>
          {T('Enter a purchase code')}
        </button>
      )}
      <div class="item-sub">{T('Still missing something? Write to support with the receipt from the App Store or Google Play, and we will restore it by hand.')}</div>
    </section>
  );
}

/** Picks a .json file and reads it as a family. */
function useFamilyPicker(onRead: (r: ReadFamilyFile) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept=".json,application/json"
      style={{ display: 'none' }}
      onChange={async (e) => {
        const f = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (!f) return;
        onRead(readFamilyFile(await f.text()));
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}

const whyNot = (r: Extract<ReadFamilyFile, { ok: false }>) =>
  r.reason === 'not-json' || r.reason === 'not-a-family-file'
    ? T('That file is not a Heirloom family.')
    : r.reason === 'newer'
      ? T('That family file comes from a newer version of Heirloom. Update the game, then try again.')
      : T('That family file is damaged and cannot be opened.');

const familyLine = (g: GameState) =>
  T('{name} family, generation {gen}: {player}, {year}.', { name: g.dynasty.familyName, gen: g.dynasty.generation, player: `${g.player.firstName} ${g.player.lastName}`, year: String(g.year) });

/** Loads a family from a file, with the same confirm as starting over. Used by Settings and by the Rescue screen. */
export function FamilyImport({ app, replaces }: { app: AppApi; replaces: boolean }) {
  const [found, setFound] = useState<Extract<ReadFamilyFile, { ok: true }> | null>(null);
  const picker = useFamilyPicker((r) => (r.ok ? setFound(r) : app.toast(whyNot(r))));
  const load = () => {
    if (!found) return;
    app.importFamily(found.game);
    setFound(null);
    app.toast(T('The {name} family is back.', { name: found.summary.familyName }));
  };
  const what = found ? familyLine(found.game) : '';
  return (
    <>
      {picker.input}
      {found ? (
        replaces ? (
          <ConfirmEnd title={T('Load this family?')} body={`${what} ${takesPlace()}`} yes={T('Yes, load it')} onYes={load} onNo={() => setFound(null)} />
        ) : (
          <div class="card confirm-end" role="alertdialog">
            <strong>{T('Load this family?')}</strong>
            <span class="muted">{what}</span>
            <button type="button" class="btn primary" onClick={load}>
              {T('Yes, load it')}
            </button>
            <button type="button" class="btn small ghost" onClick={() => setFound(null)}>
              {T('Cancel')}
            </button>
          </div>
        )
      ) : (
        <button type="button" class="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={picker.open}>
          {T('Load a family from a file')}
        </button>
      )}
    </>
  );
}

/**
 * Saves the family to a file (share sheet or download) and remembers when, for the web alpha's reminder
 * (platform/web-alpha.ts). True when the file went somewhere.
 */
export async function saveFamilyFile(app: AppApi, surface: string): Promise<boolean> {
  const g = app.family;
  if (!g) return false;
  const blob = new Blob([toFamilyFile(g)], { type: 'application/json' });
  const r = await shareFile(blob, familyFileName(g), T('My Heirloom family'), 'application/json');
  track('family_export', { gen: g.dynasty.generation, how: r, surface });
  if (r === 'downloaded') app.toast(T('Family saved to a file.'));
  else if (r === 'failed') app.toast(T('Could not save the file.'));
  const ok = r === 'shared' || r === 'downloaded';
  if (ok) app.updateProfile((p) => withExport(p, g));
  return ok;
}

/** What starting a new family from the rescue screen or an error card does to the old one. */
export const abandonText = (backup: boolean) =>
  [
    T('The damaged save stays kept aside on this device, but you will not be able to play it.'),
    ...(backup ? [T('Its last backup is kept too: you can go back to it in Settings → Family file.')] : []),
  ].join(' ');

/** Families whose save could not be opened when the player started another one: each one's backup, to go back to. */
function KeptFamilies({ app }: { app: AppApi }) {
  const [kept] = useState(keptFamilies);
  const [asked, setAsked] = useState<KeptFamily | null>(null);
  const g = app.family;
  if (!kept.length) return null;
  const restore = (k: KeptFamily) => {
    app.restoreKept(k);
    app.toast(T('The {name} family is back.', { name: k.game.dynasty.familyName }));
  };
  return (
    <>
      <div class="item-sub">{T('The backup of a family whose save could not be opened is kept here:')}</div>
      {kept.map((k) =>
        asked === k ? (
          <ConfirmEnd
            key={k.raw}
            title={T('Go back to this family?')}
            body={`${familyLine(k.game)} ${takesPlace()} ${T('To keep that one, save it to a file first.')}`}
            yes={T('Yes, go back')}
            onYes={() => restore(k)}
            onNo={() => setAsked(null)}
          />
        ) : (
          <div key={k.raw} style={col}>
            <div class="item-sub">{familyLine(k.game)}</div>
            <button type="button" class="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => (g ? setAsked(k) : restore(k))}>
              {T('Go back to the {name} family', { name: k.game.dynasty.familyName })}
            </button>
          </div>
        ),
      )}
    </>
  );
}

/** The day a file was saved. English names the month: 03/12 is March or December depending on the reader. */
export const fileDate = (at: string, lang: Lang): string =>
  lang === 'tr' ? new Date(at).toLocaleDateString('tr-TR') : new Date(at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** Settings > Family file: save the family to a file, or load one. */
export function FamilyBackup({ app }: { app: AppApi }) {
  const g = app.family;
  const save = () => void saveFamilyFile(app, 'settings');
  return (
    <section class="card" style={col}>
      <div class="item-title">{T('Family file')}</div>
      <div class="item-sub">
        {WEB_PUBLIC
          ? T('Your family lives in this browser only. Clearing browser data, private windows or weeks without a visit (Safari) can erase it. Save a file now and then, and load it back here or on another device.')
          : T('Save your family to a file (Files, Drive or mail) and load it back on any phone, even after deleting the app.')}
      </div>
      {app.profile.familyExport && (
        <div class="item-sub">{T('Last saved to a file: {date}', { date: fileDate(app.profile.familyExport.at, app.lang) })}</div>
      )}
      {g && (
        <button type="button" class="btn small" style={{ alignSelf: 'flex-start' }} onClick={save}>
          {T('Save the family to a file')}
        </button>
      )}
      <FamilyImport app={app} replaces={!!g} />
      <KeptFamilies app={app} />
    </section>
  );
}
