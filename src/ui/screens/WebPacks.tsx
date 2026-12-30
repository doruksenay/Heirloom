import type { AppApi } from '../app-state';
import { PRODUCTS, type Product } from '../../platform/purchases';
import { THEMES } from '../../themes/registry';
import { Icon } from '../icons';
import { Cover, ThemeSwatch } from '../brand/covers';
import { inDialect, T } from '../../i18n/ui';
import { track } from '../../platform/analytics';

/**
 * The Store in the public web alpha (platform/channel.ts): nothing is sold and the paid packs are not in this build.
 * Each pack shows what it adds and that it comes with the mobile version; "I'm interested" is counted once per pack
 * (premium_pack_interest) so we learn which packs people want. One card asks about the mobile launch itself.
 */
export function WebPacks({ app }: { app: AppApi }) {
  const tr = app.lang === 'tr';
  const title = (p: Product) => (tr && p.titleTr ? p.titleTr : inDialect(p.title));
  const desc = (p: Product) => (tr && p.descriptionTr ? p.descriptionTr : inDialect(p.description));
  const noted = app.profile.webInterest ?? [];
  const note = (key: string, event: 'premium_pack_interest' | 'mobile_launch_interest') => {
    if (noted.includes(key)) return;
    track(event, event === 'premium_pack_interest' ? { pack: key, surface: 'store' } : { surface: 'store' });
    app.updateProfile((p) => ({ ...p, webInterest: [...(p.webInterest ?? []), key] }));
    app.toast(T('Thanks, noted.'));
  };
  const packs = PRODUCTS.filter((p) => p.kind === 'expansion');
  const themes = PRODUCTS.filter((p) => p.kind === 'theme');

  const interest = (key: string, event: 'premium_pack_interest' | 'mobile_launch_interest', label: string) =>
    noted.includes(key) ? (
      <span class="chip accent row" style={{ gap: '4px' }}>
        <Icon name="check" size={14} /> {T('Noted')}
      </span>
    ) : (
      <button type="button" class="btn small" onClick={() => note(key, event)}>
        {label}
      </button>
    );

  return (
    <div class="screen store">
      <h1 class="title-xl">{T('Packs')}</h1>
      <div class="banner">{T('Web alpha: the whole free game is here, at no cost. Nothing is sold in the browser.')}</div>

      <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div class="eyebrow">{T('Coming to phones')}</div>
        <div class="item-title">{T('Heirloom is coming to your pocket')}</div>
        <div class="item-sub">{T('The official App Store and Google Play version brings the packs below and more. Want to hear when it is out?')}</div>
        <div class="row" style={{ gap: '8px' }}>{interest('mobile', 'mobile_launch_interest', T('I want the mobile version'))}</div>
      </section>

      <p class="muted store-lede">{T('These packs come with the mobile version. Tap the ones you would like to play, so we know what to polish first.')}</p>
      <div class="list" style={{ gap: '14px' }}>
        {packs.map((prod) => {
          const bullets = (tr ? prod.includesTr : prod.includes) ?? [];
          return (
            <article class="pack" key={prod.id}>
              <div class="pack-art">
                <Cover id={prod.id} height={132} />
                <div class="pack-badges">
                  {prod.free ? <span class="badge free">{T('Free')}</span> : <span class="badge">{T('With the mobile version')}</span>}
                  {prod.mature && <span class="badge mature">18+</span>}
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
                <div class="row between pack-foot">
                  <span class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
                    {prod.free ? T('Included for everyone') : T('Not in the web alpha')}
                  </span>
                  {prod.free ? (
                    <span class="chip accent row" style={{ gap: '4px' }}>
                      <Icon name="check" size={14} /> {T('Free')}
                    </span>
                  ) : (
                    interest(prod.id, 'premium_pack_interest', T("I'm interested"))
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <h2 class="title-l" style={{ marginTop: '8px' }}>{T('Themes')}</h2>
      <div class="list" style={{ gap: '14px' }}>
        {themes.map((prod) => {
          const theme = THEMES.find((t) => t.entitlement === prod.id);
          return (
            <article class="pack" key={prod.id}>
              <div class="pack-art">{theme && <ThemeSwatch tokens={theme.tokens} />}</div>
              <div class="pack-body">
                <h2 class="pack-title">{title(prod)}</h2>
                <p class="pack-desc">{desc(prod)}</p>
                <div class="row between pack-foot">
                  <span class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>{T('With the mobile version')}</span>
                  {interest(prod.id, 'premium_pack_interest', T("I'm interested"))}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
