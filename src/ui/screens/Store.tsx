import { useEffect, useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { PRODUCTS, PACK_IDS, expandEntitlements, fallbackPrice, formatPrice, purchases, syncStoreEntitlements, type Product, type ShownPrice } from '../../platform/purchases';
import { THEMES } from '../../themes/registry';
import { Icon } from '../icons';
import { Cover, ThemeSwatch } from '../brand/covers';
import { inDialect, T, Tn } from '../../i18n/ui';
import { track } from '../../platform/analytics';
import { PurchaseCodeBox } from './Backup';
import { WebPacks } from './WebPacks';
import { WEB_PUBLIC } from '../../platform/channel';

type Section = 'packs' | 'theme' | 'premium';

/** Round 5 (P2): where the next visit to the Store opens. Settings sets 'theme' when a locked theme is tapped. */
let openOn: Section = 'packs';
export const openStoreOn = (sec: Section) => {
  openOn = sec;
};

/** The Store; in the public web alpha the "coming with the mobile version" packs page instead (nothing is sold there). */
export function Store({ app }: { app: AppApi }) {
  return WEB_PUBLIC ? <WebPacks app={app} /> : <StoreScreen app={app} />;
}

function StoreScreen({ app }: { app: AppApi }) {
  const [section, setSection] = useState<Section>(() => {
    const first = openOn;
    openOn = 'packs';
    return first;
  });
  const [confirming, setConfirming] = useState<string | null>(null);
  // P1: after the first real purchase, one card with the recovery code (shown once per install)
  const [codeCard, setCodeCard] = useState(false);
  // the store's own localized prices (RevenueCat); until they load, or in the test build, a local approximation
  const [storePrices, setStorePrices] = useState<Record<string, ShownPrice>>({});
  useEffect(() => {
    let live = true;
    purchases.prices().then((ps) => live && setStorePrices(ps));
    return () => {
      live = false;
    };
  }, []);
  const priceOf = (p: Product): ShownPrice | null => storePrices[p.id] ?? fallbackPrice(p, app.lang);
  const owned = (id: string) => app.profile.entitlements.includes(id);
  const tr = app.lang === 'tr';
  const title = (p: Product) => (tr && p.titleTr ? p.titleTr : inDialect(p.title));
  const desc = (p: Product) => (tr && p.descriptionTr ? p.descriptionTr : inDialect(p.description));
  // the bundle counts as owned once every pack is, however they were bought
  const ownsAllPacks = PACK_IDS.every((id) => owned(id));
  const isOwned = (p: Product) => (p.kind === 'bundle' ? ownsAllPacks : owned(p.id));

  const buy = async (prod: Product) => {
    // the bundle needs no age check: its 18+ pack stays off until adult content is switched on in Settings
    if (prod.mature && !app.profile.settings.adultContent && confirming !== prod.id) {
      setConfirming(prod.id);
      return;
    }
    track('purchase_start', { id: prod.id });
    const { result, active } = await purchases.purchase(prod.id);
    track(result === 'ok' ? 'purchase_done' : result === 'cancelled' ? 'purchase_cancel' : `purchase_${result}`, { id: prod.id });
    // a deferred payment the store finishes later arrives through the store listener (app-state)
    if (result === 'pending') return app.toast(T('Payment is pending. The pack unlocks as soon as the store confirms it.'));
    if (result === 'unavailable') return app.toast(T('The store is not available right now. Nothing was charged.'));
    if (result === 'failed') return app.toast(T('The purchase did not go through. Nothing was charged.'));
    if (result !== 'ok') return app.toast(T('Purchase was cancelled.'));
    app.updateProfile((p) => ({
      ...p,
      // with a real store the account's whole list is the truth; the test store just adds the product
      entitlements: active ? syncStoreEntitlements([...p.entitlements, prod.id], active, p.cloud?.added ?? []) : expandEntitlements([...p.entitlements, prod.id]),
      settings: prod.mature ? { ...p.settings, adultContent: true } : p.settings,
    }));
    setConfirming(null);
    if (purchases.kind === 'store' && !app.profile.purchaseCodeShown) {
      setCodeCard(true);
      app.updateProfile((p) => ({ ...p, purchaseCodeShown: true }));
    }
    app.toast(prod.kind === 'theme' ? T('{name} unlocked. Pick it in Settings.', { name: title(prod) }) : T('{name} unlocked.', { name: title(prod) }));
  };

  const list = PRODUCTS.filter((p) => (section === 'packs' ? p.kind === 'bundle' || p.kind === 'expansion' : p.kind === section));
  const separate = PRODUCTS.filter((p) => PACK_IDS.includes(p.id as (typeof PACK_IDS)[number]));
  const bundleDeal = compareBundle(separate.map(priceOf), priceOf(PRODUCTS.find((p) => p.kind === 'bundle')!), app.lang);

  return (
    <div class="screen store">
      <div class="row between">
        <h1 class="title-xl">{T('Store')}</h1>
        <button
          type="button"
          class="btn small ghost"
          onClick={async () => {
            const restored = await purchases.restore();
            track('restore', { count: restored?.length ?? -1 });
            if (restored === null) {
              app.toast(purchases.kind === 'store' ? T('Could not reach the store. Check your connection and try again.') : T('No purchases to restore.'));
              return;
            }
            // the store's list is complete: what it no longer has (a refund) goes, what it has comes back
            app.updateProfile((p) => ({ ...p, entitlements: syncStoreEntitlements(p.entitlements, restored, p.cloud?.added ?? []) }));
            app.toast(restored.length ? Tn(restored.length, 'Restored {n} purchase.', 'Restored {n} purchases.') : T('No purchases to restore.'));
          }}
        >
          {T('Restore purchases')}
        </button>
      </div>
      {purchases.isDev && <div class="banner">{T('Test build: every purchase is free.')}</div>}
      {purchases.kind === 'off' && <div class="banner">{T('Purchases are only available in the app.')}</div>}
      {codeCard && (
        <section class="card" role="status" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div class="item-title">{T('Keep your purchase code')}</div>
          <div class="item-sub">{T('If you change phones or Apple ID, this code brings your purchases back. You can find it later in Settings.')}</div>
          <PurchaseCodeBox app={app} />
          <button type="button" class="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setCodeCard(false)}>
            {T('Got it')}
          </button>
        </section>
      )}
      <p class="muted store-lede">{T('The whole life is free: jobs, love, family, street crime, a first taste of fame and Türkiye. Packs add depth on top.')}</p>
      <div class="seg" role="tablist" aria-label={T('Store sections')}>
        {(['packs', 'theme', 'premium'] as const).map((k) => (
          <button type="button" role="tab" aria-selected={section === k} aria-pressed={section === k} key={k} onClick={() => setSection(k)}>
            {k === 'packs' ? T('Expansions') : k === 'theme' ? T('Themes') : 'Heirloom+'}
          </button>
        ))}
      </div>
      <div class="list" style={{ gap: '14px' }}>
        {list.map((prod) => {
          const theme = prod.kind === 'theme' ? THEMES.find((t) => t.entitlement === prod.id) : undefined;
          const got = isOwned(prod);
          const bullets = (tr ? prod.includesTr : prod.includes) ?? [];
          return (
            <article class={`pack${prod.kind === 'bundle' ? ' pack-hero' : ''}`} key={prod.id}>
              <div class="pack-art">
                {theme ? <ThemeSwatch tokens={theme.tokens} /> : <Cover id={prod.id} height={prod.kind === 'bundle' ? 160 : 132} />}
                <div class="pack-badges">
                  {prod.free && <span class="badge free">{T('Free')}</span>}
                  {prod.kind === 'bundle' && !got && bundleDeal && bundleDeal.save > 0 && <span class="badge save">{T('Save {n}%', { n: bundleDeal.save })}</span>}
                  {prod.mature && <span class="badge mature">18+</span>}
                  {prod.comingSoon && <span class="badge">{T('Coming soon')}</span>}
                </div>
              </div>
              <div class="pack-body">
                <h2 class="pack-title">{title(prod)}</h2>
                <p class="pack-desc">{desc(prod)}</p>
                {bullets.length > 0 && (
                  <ul class="pack-gets" aria-label={T('What you get')}>
                    {bullets.map((b) => (
                      <li key={b}>
                        <Icon name="check" size={15} />
                        <span>{tr ? b : inDialect(b)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {confirming === prod.id && (
                  <div class="banner" style={{ color: 'var(--text)' }}>
                    {T('This expansion contains crime, violence and adult themes. Tap again to confirm you are 18 or older.')}
                  </div>
                )}
                <div class="row between pack-foot">
                  <span class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
                    {prod.free
                      ? T('Included for everyone')
                      : prod.mature
                        ? T('Age check required')
                        : prod.kind === 'theme'
                          ? owned('premium.no_ads') && !owned(prod.id)
                            ? T('Included with Heirloom+')
                            : T('Also included in Heirloom+')
                          : prod.kind === 'bundle' && bundleDeal
                            ? T('Instead of {p} one by one', { p: bundleDeal.sum })
                            : ''}
                  </span>
                  {prod.free ? (
                    <span class="chip accent row" style={{ gap: '4px' }}>
                      <Icon name="check" size={14} /> {T('Free')}
                    </span>
                  ) : got || (theme && owned('premium.no_ads')) ? (
                    <span class="chip accent row" style={{ gap: '4px' }}>
                      <Icon name="check" size={14} /> {T('Owned')}
                    </span>
                  ) : (
                    <button type="button" class="btn primary small" disabled={prod.comingSoon} onClick={() => buy(prod)}>
                      {confirming === prod.id ? T('I am 18+, buy') : (priceOf(prod)?.text ?? T('Buy'))}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/**
 * "Instead of ₺719,96 one by one" and the saving, from the prices actually shown. Only when every price is known and
 * in one currency, so the sum is never a guess in a different money from the button next to it.
 */
export function compareBundle(parts: (ShownPrice | null)[], bundle: ShownPrice | null, lang: 'en' | 'tr'): { sum: string; save: number } | null {
  if (!bundle || parts.some((p) => !p || p.currency !== bundle.currency)) return null;
  const total = parts.reduce((a, p) => a + p!.amount, 0);
  if (!total) return null;
  return { sum: formatPrice(Math.round(total * 100) / 100, bundle.currency, lang), save: Math.round((1 - bundle.amount / total) * 100) };
}
