import { useEffect, useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { getRibbon, ribbonDesc, ribbonName } from '../../engine/ribbons';
import { T, Tn, fmtInt, inDialect } from '../../i18n/ui';
import { ConfirmEnd, familyLoss } from '../ConfirmEnd';
import { causeTr } from '../../engine/game';
import { goalDef, goalLabel } from '../../engine/goals';
import { continueAsChild, estateSettlement, estateTaker, heirCards, heirOptions, heirs } from '../../engine/game';
import type { HomeChoice } from '../../engine/estate';
import { EstateBreakdown } from '../EstateBreakdown';
import { HeirCardView, fromCard } from '../HeirCard';
import { ageOf, fmtMoney } from '../../engine/context';
import { Avatar } from '../Avatar';
import { SceneArt } from '../scenes/SceneArt';
import { cityName } from '../../engine/places';
import { Icon } from '../icons';
import { track } from '../../platform/analytics';
import { familyLoanDecision, trackFamilyLoan, wealthBucket } from '../playlog';
import { Tip } from '../Tip';
import { lifeCardData, shareCardImage } from '../chronicle';
import { CHALLENGE_GENERATIONS, challengeTotal, recordChallenge } from '../../engine/challenge';
import { portraitProps } from '../../engine/looks';
import { dat } from '../../i18n/tr-grammar';
import type { GameState } from '../../engine/types';

/** What became of the money when the family line ends; empty when there was none. */
export function estateLeftLine(s: GameState): string {
  const left = Math.round(s.dead?.netWorth ?? 0);
  if (left <= 0) return '';
  const amount = fmtMoney(left, s.player.countryId, s.lang);
  const to = estateTaker(s);
  return to
    ? T('What was left, {amount}, went to {name}.', { amount, name: s.lang === 'tr' ? dat(to.firstName) : to.firstName })
    : T('With no heir, what was left, {amount}, went to the state.', { amount });
}

export function Summary({ app }: { app: AppApi }) {
  const s = app.game!;
  const r = s.dead!;
  const kids = heirs(s);
  const handed = !!r.handedOver;
  const options = heirOptions(s);
  const grandkid = new Set(options.filter((o) => o.kind === 'grandchild').map((o) => o.person.id));
  // a childless life can pass the family to a brother's or sister's child (playtest 3 §2.11)
  const nibling = new Set(options.filter((o) => o.kind === 'nibling').map((o) => o.person.id));
  const onlyNiblings = !handed && kids.length > 0 && kids.every((k) => nibling.has(k.id));
  const ribbon = getRibbon(r.ribbon);
  // econ v2: pick an heir, read the settlement, then continue (a single heir is picked already)
  const cards = heirCards(s);
  const [picked, setPicked] = useState<string | null>(cards.length === 1 ? cards[0].person.id : null);
  const [choice, setChoice] = useState<HomeChoice | undefined>(undefined);
  const chosen = cards.find((x) => x.person.id === picked);
  const settlement = chosen ? (choice ? estateSettlement(s, chosen.person.id, choice) : chosen.settlement) : undefined;
  const tr = app.lang === 'tr';
  const rName = ribbon ? inDialect(ribbonName(ribbon, app.lang)) : '';
  // a first-time ribbon is marked on the ribbon chip itself, not with a toast over the heir cards (review item 5)
  const [confirmNew, setConfirmNew] = useState(false);
  const [newRibbon] = useState(() => !!ribbon && !(app.profile.ribbons ?? []).includes(ribbon.id));
  useEffect(() => {
    track('life_end', {
      age: r.age,
      gen: r.generation,
      ribbon: r.ribbon ?? '',
      children: r.children,
      grandchildren: r.grandchildren,
      goals: (s.player.goals ?? []).filter((g) => g.done).length,
      // anonymous play data: how the life ended (the cause is a game id like "heart", the career the job title)
      cause: r.handedOver ? 'handed_over' : r.cause,
      handed_over: !!r.handedOver,
      net_worth: Math.round(r.netWorth),
      wealth: wealthBucket(r.netWorth),
      country: s.player.countryId,
      career: r.career,
      legacy: r.legacy,
      had_partner: !!r.hadPartner,
      daily: !!s.daily,
      pack_ids: s.enabledPacks.join(','),
    });
    if (ribbon && !(app.profile.ribbons ?? []).includes(ribbon.id)) {
      app.updateProfile((p) => ({ ...p, ribbons: [...(p.ribbons ?? []), ribbon.id] }));
    }
  }, [r.personId]);
  // the end of a dynasty: a closing word for the whole family line when nobody is left to carry it on
  const dyn = s.dynasty;
  const fromYear = Math.min(dyn.startYear, ...dyn.lives.map((l) => l.birthYear));
  const toYear = r.deathYear;
  const lastItem = dyn.heirlooms[0]?.name;
  const dynastyEnd =
    kids.length === 0
      ? [
          Tn(dyn.generation, 'One generation, {from}–{to}.', '{n} generations, {from}–{to}.', { from: fromYear, to: toYear }),
          lastItem
            ? T('{item} went to the town museum, with a small card that tells the family story.', { item: lastItem })
            : T('There is no one left to carry the name, but every one of these lives was lived in full.'),
          estateLeftLine(s),
          T('Family legacy: {n}.', { n: fmtInt(dyn.legacyScore) }),
          T('A new family can begin whenever you are ready.'),
        ]
      : [];
  const familyLine = Tn(r.children, '{n} child', '{n} children') + (r.grandchildren ? `, ${Tn(r.grandchildren, '{n} grandchild', '{n} grandchildren')}` : '');
  // [label, value, highlight]
  const rows: [string, string, boolean?][] = [
    [T('Career'), r.career],
    [T('Love'), r.partnerName ? (r.partnerYears ? Tn(r.partnerYears, '{name}, {n} year', '{name}, {n} years', { name: r.partnerName }) : r.partnerName) : r.hadPartner ? T('Alone at the end') : T('Never settled down')],
    [T('Family'), familyLine],
  ];
  if (!handed) rows.push([T('Cause'), tr ? causeTr(r.cause) : r.cause]);
  // Dynasty Challenge: this life's points, and the total when the run is over (ten lives, or no heir left)
  const run = s.challenge;
  const runLife = run?.lives.find((l) => l.name === r.name && l.gen === run.lives.length);
  const runOver = !!run && (run.done || kids.length === 0);
  const runTotal = challengeTotal(run);
  // only a run of all ten lives can set a best (playtest round 2, #12: a childless first life was a "New best!")
  const [newBest] = useState(() => !!run?.done && runTotal > (app.profile.challenge?.best ?? 0));
  if (run && runLife)
    rows.push([
      T('Challenge'),
      runOver
        ? `${run.done ? T('Challenge complete: {total} points', { total: fmtInt(runTotal) }) : T('The line ended early: {total} points (only a full run sets a best)', { total: fmtInt(runTotal) })}${newBest ? ` · ${T('New best!')}` : ''}`
        : T('+{score} points · total {total} · generation {g}/{max}', { score: fmtInt(runLife.score), total: fmtInt(runTotal), g: run.lives.length, max: CHALLENGE_GENERATIONS }),
      runOver,
    ]);
  // the last life of a run says what it scored too, not only the run's total (T5-13)
  if (run && runLife && runOver) rows.push([T('This life'), T('+{score} points · generation {g}/{max}', { score: fmtInt(runLife.score), g: run.lives.length, max: CHALLENGE_GENERATIONS })]);
  if (run && runLife?.parts) {
    const x = runLife.parts;
    const bits = [
      T('years {n}', { n: fmtInt(x.years) }),
      x.money ? T('money {n}', { n: fmtInt(x.money) }) : '',
      x.children ? T('children {n}', { n: fmtInt(x.children) }) : '',
      x.grandchildren ? T('grandchildren {n}', { n: fmtInt(x.grandchildren) }) : '',
      x.goals ? T('goals {n}', { n: fmtInt(x.goals) }) : '',
      x.heirlooms ? T('heirlooms {n}', { n: fmtInt(x.heirlooms) }) : '',
      x.climb ? T('over the wealth threshold {n}', { n: fmtInt(x.climb) }) : '',
    ].filter(Boolean);
    rows.push([T('Points'), bits.join(' · ')]);
  }
  useEffect(() => {
    if (runOver && runLife && run && !run.recorded) {
      run.recorded = true;
      app.updateProfile((p) => recordChallenge(p, runTotal, !!run.done));
    }
  }, [r.personId]);
  if (r.heirloomNote) rows.push([T(handed ? 'Handed on' : 'Left behind'), r.heirloomNote, true]);
  rows.push([T(handed ? 'Parting words' : 'Final words'), `"${r.finalWords}"`]);

  const share = async () => {
    const text = [
      handed
        ? T('{name} (born {from}) passed the torch at {age} in {city}.', { name: r.name, from: r.birthYear, age: r.age, city: cityName(r.city, app.lang) })
        : T('{name} ({from}–{to}) lived {age} years in {city}.', { name: r.name, from: r.birthYear, to: r.deathYear, age: r.age, city: cityName(r.city, app.lang) }),
      `${r.career}.`,
      `${familyLine}.`,
      T('Final words: "{w}"', { w: r.finalWords }),
      ribbon ? `${T('Ribbon: {name}', { name: rName })}.` : '',
      '#HeirloomLifeSim',
    ]
      .filter(Boolean)
      .join(' ');
    try {
      await navigator.clipboard.writeText(text);
      app.toast(T('Story copied. Paste it anywhere.'));
    } catch {
      app.toast(text);
    }
  };

  const shareCard = async () => {
    track('share_card', { kind: 'life', gen: r.generation });
    const ok = await shareCardImage(app, lifeCardData(s, r, app.lang), `heirloom-${r.name.split(' ')[0].toLowerCase()}.png`, `${r.name} · #HeirloomLifeSim`);
    if (!ok) await share();
  };

  return (
    <div class="screen" style={{ background: 'var(--bg-deep)' }}>
      <div class="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', textAlign: 'center', border: '1px solid var(--accent-soft)', padding: '26px 20px' }}>
        <SceneArt id={handed ? 'pass_the_torch' : 'final_words'} />
        <div class="eyebrow" style={{ color: 'var(--text-accent)', letterSpacing: '0.14em' }}>
          {/* playtest round 3: "Gone too soon" at 66 */}
          {handed ? T('Passing the torch') : r.age >= 60 ? T('A life well lived') : T('Gone too soon')}
        </div>
        <Avatar id={r.personId + r.name.split(' ')[0]} gender={r.gender} age={r.age} size={92} label={r.name} tone={s.people[r.personId]?.skin} {...(s.people[r.personId]?.portrait || r.personId === s.player.id ? portraitProps(s, s.people[r.personId] ?? s.player) : {})} frame={handed ? 'player' : r.generation === 1 ? 'founder' : 'deceased'} />
        <div>
          <h1 class="title-xl">{r.name}</h1>
          <div class="muted num" style={{ marginTop: '4px' }}>
            {handed ? T('Born {year} · lives in {city}', { year: r.birthYear, city: cityName(r.city, app.lang) }) : `${r.birthYear} – ${r.deathYear} · ${cityName(r.city, app.lang)}`}
          </div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 'calc(56px * var(--fs, 1))', fontWeight: 800, lineHeight: 1, color: 'var(--text-accent)' }}>{r.age}</div>
        <div class="eyebrow" style={{ marginTop: '-6px' }}>
          {handed ? T('Handed over at {n}', { n: r.age }) : T('years lived')} · {T('legacy +{n}', { n: fmtInt(r.legacy) })}
        </div>
        {ribbon && (
          <div class="chip accent" style={{ fontSize: 'calc(14px * var(--fs, 1))', padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: '2px', whiteSpace: 'normal' }}>
            <span>{newRibbon ? T('New ribbon: {name}', { name: rName }) : T('Ribbon: {name}', { name: rName })}</span>
            <span style={{ fontWeight: 500, opacity: 0.85 }}>{inDialect(ribbonDesc(ribbon, app.lang))}</span>
          </div>
        )}
        {(s.player.goals ?? []).length > 0 && (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '6px', textAlign: 'left' }}>
            <div class="eyebrow">{T('Life goals · {n}/{max}', { n: (s.player.goals ?? []).filter((g) => g.done).length, max: (s.player.goals ?? []).length })}</div>
            {(s.player.goals ?? []).map((g) => (
              <div key={g.id} class="row" style={{ gap: '8px', color: g.done ? 'var(--text)' : 'var(--muted)' }}>
                <span aria-hidden="true">{g.done ? '✓' : '✗'}</span>
                <span>{goalDef(g.id) ? goalLabel(goalDef(g.id)!, app.lang, s) : g.id}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
          {rows.map(([k, v, hi], i) => (
            <div key={k} class="row between" style={{ padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 'none', alignItems: 'flex-start' }}>
              <span class="muted">{k}</span>
              <span style={{ fontWeight: 600, textAlign: 'right', color: hi ? 'var(--accent)' : undefined }}>{v}</span>
            </div>
          ))}
        </div>
      </div>

      {kids.length > 0 && !handed && !onlyNiblings && (
        <Tip app={app} id="continue" icon="family">
          {T('This is where Heirloom begins. Continue as one of your children: they inherit the family home, the heirlooms and their share of your money.')}
        </Tip>
      )}
      {onlyNiblings && (
        <div class="banner">
          {T('No child of your own is left, so a niece or nephew can carry the family on: they inherit your home, your heirlooms and your money.')}
        </div>
      )}
      <div class="list" style={{ gap: '10px' }}>
        {kids.length > 0 && <h2 class="title-l">{T('Who carries on?')}</h2>}
        {/* heir cards (ui agent): job, closeness, starting money, home and heirlooms per option */}
        <div class="heir-list">
          {cards.map(({ person: k, ...card }) => (
            <HeirCardView
              key={k.id}
              v={fromCard({ person: k, ...card })}
              s={s}
              lang={app.lang}
              selected={chosen?.person.id === k.id}
              label={
                grandkid.has(k.id)
                  ? T('Continue as your grandchild {name}, {n}', { name: k.firstName, n: ageOf(s, k) })
                  : nibling.has(k.id)
                    ? k.gender === 'female'
                      ? T('Continue as your niece {name}, {n}', { name: k.firstName, n: ageOf(s, k) })
                      : T('Continue as your nephew {name}, {n}', { name: k.firstName, n: ageOf(s, k) })
                    : T('Continue as {name}, {n}', { name: k.firstName, n: ageOf(s, k) })
              }
              onPick={() => {
                setPicked(k.id);
                setChoice(undefined);
              }}
            />
          ))}
        </div>
        {/* econ v2: the settlement for the chosen heir, before the choice is final (engine/estate.ts) */}
        {chosen && settlement && <EstateBreakdown st={settlement} loan={s.player.home.loan} countryId={s.player.countryId} lang={app.lang} />}
        {chosen && settlement && settlement.canSell && settlement.canKeep && (
          <div class="banner">
            {T('The family home is worth more than {name}\'s part. Keep it and pay the brothers and sisters, or sell it and share the money.', { name: chosen.person.firstName })}
            <div class="row" style={{ gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
              <button type="button" class={`btn small${settlement.choice === 'keep' ? ' primary' : ' ghost'}`} aria-pressed={settlement.choice === 'keep'} onClick={() => setChoice('keep')}>
                {T('Keep the home')}
              </button>
              <button type="button" class={`btn small${settlement.choice === 'sell' ? ' primary' : ' ghost'}`} aria-pressed={settlement.choice === 'sell'} onClick={() => setChoice('sell')}>
                {T('Sell and share')}
              </button>
            </div>
          </div>
        )}
        {chosen && settlement && settlement.homeTo === 'sold' && !settlement.canKeep && (
          <div class="banner">{T('{name} cannot pay the brothers and sisters for the home, and no bank would lend it on their pay: the home is sold and the money shared.', { name: chosen.person.firstName })}</div>
        )}
        {chosen && (
          <button
            type="button"
            class="btn primary"
            style={{ minHeight: '58px' }}
            onClick={() => {
              track('continue_child', { gen: s.dynasty.generation + 1 });
              const pilot = familyLoanDecision(s);
              if (pilot) trackFamilyLoan('handover', { decision: pilot, handed_over: !!s.dead?.handedOver });
              const id = chosen.person.id;
              const pick = choice;
              app.act((g) => continueAsChild(g, id, pick));
              app.go('life');
            }}
          >
            {T('Continue as {name}', { name: chosen.person.firstName })}
          </button>
        )}
        {kids.length === 0 && (
          <div class="banner">
            <strong>{T('The {name} family story ends here', { name: s.dynasty.familyName })}.</strong>
            {' '}
            {dynastyEnd.filter(Boolean).join(' ')}
          </div>
        )}
        <button type="button" class="btn" onClick={shareCard}>
          <Icon name="share" size={18} /> {T('Share as a card')}
        </button>
        <button type="button" class="btn ghost" onClick={share}>
          <Icon name="share" size={18} /> {r.gender === 'female' ? T('Share her story') : T('Share his story')}
        </button>
        {/* playtest round 4 (P0): one tap here used to delete the whole family, album and heirlooms with no question */}
        {confirmNew ? (
          <ConfirmEnd
            title={T('Start a new family?')}
            body={familyLoss(s, kids.length > 0)}
            yes={T('Yes, delete this family')}
            onYes={() => { setConfirmNew(false); app.endGame(); }}
            onNo={() => setConfirmNew(false)}
          />
        ) : (
          <button type="button" class="btn ghost" onClick={() => setConfirmNew(true)}>
            {T('Start a new family')}
          </button>
        )}
      </div>
    </div>
  );
}
