import { SalonTrial } from '../SalonTrial';
import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import type { Gender } from '../../engine/types';
import { COUNTRIES, getCountry, firstNames } from '../../engine/world';
import { newGame } from '../../engine/game';
import { cityName } from '../../engine/places';
import { Logo, Scene, Wordmark } from '../brand/Brand';
import { T, fmtInt } from '../../i18n/ui';
import { DailyCard } from './Daily';
import { deviceLang } from '../app-state';
import { LangSwitch } from './Intro';
import { countRandomLife, randomLifeCountry, randomLivesStarted } from '../../engine/new-life';
import { setDailyRegion } from '../../engine/daily';
import { Icon } from '../icons';
import { fmtShort } from '../money';
import { CLIMB_USD } from '../../engine/challenge';
import { FeedbackCard } from '../FeedbackSheet';
import { trackFamilyLoan } from '../playlog';
import { WEB_PUBLIC } from '../../platform/channel';

// a Turkish phone plays the Türkiye daily plan, even when the family screen (not this one) opens first
setDailyRegion(deviceLang() === 'tr' ? 'tr' : 'global');

export function NewLife({ app }: { app: AppApi }) {
  // round 7: a Turkish phone gets the Türkiye daily on some days (engine/daily.ts dailyPlan)
  const trDevice = deviceLang() === 'tr' || app.lang === 'tr';
  setDailyRegion(trDevice ? 'tr' : 'global');
  const [gender, setGender] = useState<Gender>('female');
  // a new life starts where the player is likely to be: Türkiye on a Turkish phone, the US otherwise
  const [countryId, setCountry] = useState(() => (deviceLang() === 'tr' || app.lang === 'tr' ? 'tr' : 'us'));
  const country = getCountry(countryId);
  const [city, setCity] = useState(country.cities[0]);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');

  const randomize = () => {
    const g: Gender = Math.random() < 0.5 ? 'female' : 'male';
    const c = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
    setGender(g);
    setCountry(c.id);
    setCity(c.cities[Math.floor(Math.random() * c.cities.length)]);
    const fn = firstNames(c.id, g);
    setFirst(fn[Math.floor(Math.random() * fn.length)]);
    setLast(c.names.last[Math.floor(Math.random() * c.names.last.length)]);
  };

  const begin = () => {
    const firstName = first.trim() || firstNames(countryId, gender)[0];
    const lastName = last.trim() || country.names.last[0];
    app.start(newGame({ firstName, lastName, gender, countryId, city }, app.profile));
  };

  /** One tap to a fresh random family: the quickest way into the game. A Dynasty Challenge run starts the same way. */
  const quickStart = (challenge = false) => {
    const g: Gender = Math.random() < 0.5 ? 'female' : 'male';
    // round 7: the first random life on a Turkish phone is in Türkiye, later ones about 80% of the time
    const c = getCountry(randomLifeCountry(trDevice, randomLivesStarted() === 0 && !app.family, Math.random(), Math.random()));
    countRandomLife();
    const fn = firstNames(c.id, g);
    app.start(
      newGame(
        {
          firstName: fn[Math.floor(Math.random() * fn.length)],
          lastName: c.names.last[Math.floor(Math.random() * c.names.last.length)],
          gender: g,
          countryId: c.id,
          city: c.cities[Math.floor(Math.random() * c.cities.length)],
          challenge,
        },
        app.profile,
      ),
    );
  };

  /** Starts the existing family-loan scenario at its first decision. */
  const familyStory = () => {
    const g: Gender = Math.random() < 0.5 ? 'female' : 'male';
    const c = getCountry(app.lang === 'tr' ? 'tr' : 'us');
    const fn = firstNames(c.id, g);
    trackFamilyLoan('start', { country: c.id });
    app.start(
      newGame(
        {
          firstName: fn[Math.floor(Math.random() * fn.length)],
          lastName: c.names.last[Math.floor(Math.random() * c.names.last.length)],
          gender: g,
          countryId: c.id,
          city: c.cities[Math.floor(Math.random() * c.cities.length)],
          scenario: 'family_loan',
        },
        app.profile,
      ),
    );
  };

  return (
    <div class="screen">
      <div class="row between first-bar">
        {WEB_PUBLIC && <Wordmark size={24} />}
        <LangSwitch app={app} />
        <button type="button" class="btn small ghost icon-btn" aria-label={T('Settings')} onClick={() => app.go('settings')}>
          <Icon name="gear" size={22} />
        </button>
      </div>
      {WEB_PUBLIC ? (
        <>
          <section class="card family-start" aria-labelledby="family-start-title">
            <div class="eyebrow">{T('A family loan')} · {T('A short story · about 10 minutes')}</div>
            <h1 class="title-xl" id="family-start-title">{T('Make a choice. Live with it as your child.')}</h1>
            <p>{T('Your sibling needs a loan to open a shop. You still have a mortgage. What will you leave your child?')}</p>
            <button type="button" class="btn primary" onClick={familyStory}>
              {T('Start the family story')}
            </button>
          </section>
          {!app.profile.alphaNoticeSeen && (
            <p class="muted small family-start-note">
              {T('Your family is saved in this browser. To keep a backup, use Family file in Settings.')}
              {' '}<a href="./privacy.html" target="_blank" rel="noopener">{T('Privacy policy')}</a>
            </p>
          )}
          <button type="button" class="btn" onClick={() => quickStart()}>
            {T('Start a random life')}
          </button>
        </>
      ) : (
        <>
          <Scene height={250} id="nl">
            <Logo size={92} />
            <Wordmark size={44} />
            <div class="tagline">{T('Live a life. Leave a legacy.')}</div>
          </Scene>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h1 class="title-xl">{T('Begin a new family')}</h1>
            <p class="muted" style={{ margin: 0, lineHeight: 1.5 }}>
              {T('Live one life, then continue as your child. Your home, your heirlooms and your choices carry on.')}
            </p>
          </div>

          <button type="button" class="btn primary" onClick={() => quickStart()} style={{ minHeight: '56px' }}>
            {T('Start a random life')}
          </button>

          <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h2 class="title-l">{T('A family loan')}</h2>
            <p class="muted" style={{ margin: 0, lineHeight: 1.5 }}>
              {T('Start at 63 with a mortgage still to pay. Your brother or sister asks for money to open a shop. Decide, pass the family on at 65, and live with the result as your child.')}
            </p>
            <p class="muted small" style={{ margin: 0 }}>{T('A short story · about 10 minutes')}</p>
            <button type="button" class="btn" onClick={familyStory}>
              {T('Start the family story')}
            </button>
          </div>

          <SalonTrial app={app} />
        </>
      )}

      <FeedbackCard app={app} />

      <DailyCard app={app} />

      <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h2 class="title-l">{T('Dynasty Challenge')}</h2>
        <p class="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          {T('Ten generations, starting with nothing. Every life scores points.')}
        </p>
        <p class="muted" style={{ margin: 0, lineHeight: 1.5, fontSize: 'calc(13px * var(--fs, 1))' }}>
          {/* round 9 (127): the run starts in a random country, so the amounts are US dollars, not the money of Custom life's country */}
          {T('Points: 10 a year lived, 1 for each {per} left (up to 2,000), 80 a child, 40 a grandchild, 150 a life goal, 50 an heirloom, and 300 for a life that starts under {climb} and ends over it. Amounts are in US dollars or their local equivalent. The founder gets no help from home after 18. Only a full run of ten lives sets a best.', { per: fmtShort(1000, 'us', app.lang), climb: fmtShort(CLIMB_USD, 'us', app.lang) })}
        </p>
        {!!app.profile.challenge?.best && <div class="muted num">{T('Best: {n} points', { n: fmtInt(app.profile.challenge.best) })}</div>}
        <button type="button" class="btn" onClick={() => quickStart(true)}>
          {T('Start the challenge')}
        </button>
      </div>

      <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div class="section-head">
          <h2 class="title-l">{T('Custom life')}</h2>
          <button type="button" class="btn small ghost" onClick={randomize}>
            {T('Randomize')}
          </button>
        </div>
        <div class="seg" role="group" aria-label={T('Gender')}>
          <button type="button" aria-pressed={gender === 'female'} onClick={() => setGender('female')}>
            {T('Female')}
          </button>
          <button type="button" aria-pressed={gender === 'male'} onClick={() => setGender('male')}>
            {T('Male')}
          </button>
        </div>
        <div class="row" style={{ alignItems: 'stretch' }}>
          <div class="field grow">
            <label for="first">{T('First name')}</label>
            <input id="first" value={first} placeholder={firstNames(countryId, gender)[0]} onInput={(e) => setFirst(e.currentTarget.value)} />
          </div>
          <div class="field grow">
            <label for="last">{T('Family name')}</label>
            <input id="last" value={last} placeholder={country.names.last[0]} onInput={(e) => setLast(e.currentTarget.value)} />
          </div>
        </div>
        <div class="row" style={{ alignItems: 'stretch' }}>
          <div class="field grow">
            <label for="country">{T('Country')}</label>
            <select
              id="country"
              value={countryId}
              onChange={(e) => {
                const id = e.currentTarget.value;
                setCountry(id);
                setCity(getCountry(id).cities[0]);
              }}
            >
              {[...COUNTRIES]
                .sort((a, b) => (app.lang === 'tr' ? a.nameTr : a.name).localeCompare(app.lang === 'tr' ? b.nameTr : b.name, app.lang))
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {app.lang === 'tr' ? c.nameTr : c.name}
                  </option>
                ))}
            </select>
          </div>
          <div class="field grow">
            <label for="city">{T('City')}</label>
            <select id="city" value={city} onChange={(e) => setCity(e.currentTarget.value)}>
              {country.cities.map((c) => (
                <option value={c} key={c}>
                  {cityName(c, app.lang)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="button" class="btn primary" onClick={begin}>
          {T('Be born')}
        </button>
      </div>
    </div>
  );
}
