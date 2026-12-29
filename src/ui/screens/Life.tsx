import { FamilyStoryPrompt } from '../FamilyStory';
import type { AppApi } from '../app-state';
import { uniYearLabel } from '../../engine/degree';
import { TORCH_AGE, ageUp, canPassTorch, canRewind, choose, lifeStage, playerAge, rewind, rewindsLeft } from '../../engine/game';
import { useEffect, useState } from 'preact/hooks';
import { JOB_BOARD_EVENT } from '../../content/base/job-board';
import { JobBoard } from './JobBoard';
import { DilemmaCard, isDilemma } from '../EventCards';
import { fmtShort, glueMoney, shownMoney } from '../money';
import { getCountry } from '../../engine/world';
import { cityName } from '../../engine/places';
import { packTiles } from '../../content/registry';
import { Avatar } from '../Avatar';
import { skinParts } from '../skins';
import { Icon } from '../icons';
import { T, badgeText, fmtInt } from '../../i18n/ui';
import { track } from '../../platform/analytics';
import { countYear, trackChoice } from '../playlog';
import { Tip, tipSeen } from '../Tip';
import { DailyStrip, dateLabel } from './Daily';
import { resultFor, todayKey } from '../../engine/daily';
import { CHALLENGE_GENERATIONS, challengeGen, challengeTotal } from '../../engine/challenge';
import { challengeLiveScore, lastYearMoney, setLifestyle } from '../../engine/game';
import { LIFESTYLES, RICH_CUSHION, RICH_SPEND, WEALTH_CUSHION, WEALTH_SPEND, lifestyleOf, type Lifestyle } from '../../engine/economy';
import { businessStatus, payTile, preparingForExam, supportLabel } from '../life-money';
import { capsName } from '../caps';
import { skinTone } from '../../engine/skin';
import { SceneArt } from '../scenes/SceneArt';
import { sceneFor } from '../scenes/map';
import { portraitProps } from '../../engine/looks';
import { WEB_PUBLIC } from '../../platform/channel';
import { FamilyFileNudge } from '../WebAlpha';
import { openStoreOn } from './Store';
import { CareerArt } from '../art/CareerArt';
import { FamilyReferral } from '../FamilyReferral';
import { cashDisplayAmounts, cashStatements } from '../../engine/cash-ledger';
import { PartnershipStatements } from '../Partnership';
import { fmtMoney } from '../../engine/context';
import { BusinessYearCard, HeirFirstYear, NetWorthCard, interestOutlook, yearSummaryText } from '../MoneyStory';

const MILESTONES = [1, 3, 6, 12, 18, 25, 40, 60, 80, 100];
/** Categories whose label means nothing to a player ("random" is how the engine files odd moments). */
const HIDDEN_CATEGORIES = ['random', 'life'];
/** Small moments where the rewind button would only be noise. */
const QUIET_CATEGORIES = ['childhood', 'school', 'random', 'pets', 'culture', 'life', 'heirloom'];
const STATS_KEY = 'heirloom.ui.statsOpen';
const DETAILS_KEY = 'heirloom.ui.detailsOpen';
/** Bank, salary and heirlooms always show; the packs' tiles fold behind "Details". */
const CORE_TILES = 3;
const readFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const writeFlag = (key: string, v: boolean) => {
  try {
    localStorage.setItem(key, v ? '1' : '0');
  } catch {
    /* private mode: the choice lasts until the app closes */
  }
};
const readStatsOpen = () => {
  try {
    return localStorage.getItem(STATS_KEY) === '1';
  } catch {
    return false;
  }
};


/** "BABA AİLESİ · 1. KUŞAK" on one line: when it does not fit, the family name is shortened, never the generation. */
function FamilyLine({ text }: { text: string }) {
  const cut = text.lastIndexOf(' · ');
  return (
    <span class="life-family">
      <span class="fam">{text.slice(0, cut)}</span>
      <span class="gen">{text.slice(cut)}</span>
    </span>
  );
}

export function Life({ app }: { app: AppApi }) {
  const s = app.game!;
  const p = s.player;
  const age = playerAge(s);
  const { Stats, Log, AgeButton } = skinParts(app.theme.skin);
  const [statsOpen, setOpen] = useState(readStatsOpen);
  const setStatsOpen = (v: boolean) => {
    setOpen(v);
    // on a short screen the opened stats sit below the fold of the scrolling middle: bring them into view
    if (v) requestAnimationFrame(() => document.querySelector('.life-body')?.scrollTo({ top: 1e6, behavior: 'smooth' }));
    try {
      localStorage.setItem(STATS_KEY, v ? '1' : '0');
    } catch {
      /* private mode: the choice lasts until the app closes */
    }
  };
  const [detailsOpen, setDetails] = useState(() => readFlag(DETAILS_KEY));
  const [moneyOpen, setMoneyOpen] = useState(false);
  const setDetailsOpen = (v: boolean) => {
    setDetails(v);
    writeFlag(DETAILS_KEY, v);
  };
  // econ v2 (interface): the pay the next year really brings (seniority, a re-entry cut), as the Bank sheet shows it
  const ownBiz = businessStatus(p, app.lang);
  const status =
    p.jailYears > 0
      ? T('In prison · {n} yr left', { n: p.jailYears })
      : p.jobTitle && p.jobId
        ? p.jobTitle
        : p.retired
          ? T('Retired {job}', { job: p.jobTitle ?? '' }).trim()
          : p.jobTitle
            ? p.jobTitle
            : p.school === 'university'
              ? `${T('University student')} · ${uniYearLabel(p, app.lang)}`
              : p.school
                ? T('Student')
                : age >= 18 && ownBiz
                  ? // play test 2026-12-15 (item 6): an heir who runs the family's business is not out of work
                    ownBiz
                : preparingForExam(p)
                  ? // play test V2.1 (item 7): a graduate sitting the YKS again is not out of work
                    T('Preparing for the YKS')
                : age >= 18
                  ? // friend playtest (2026-12-11): a graduate without a job still has the degree
                    p.education === 'university'
                    ? T('University graduate · unemployed')
                    : T('Unemployed')
                  : T(lifeStage(age));
  const country = getCountry(p.countryId);

  const tiles: { k: string; v: string; tone?: 'bad' | 'accent' }[] = [
    // play test 2026-12-15 (item 12): the tiles use the short Turkish units (₺2,3 mn), "₺2,3 milyon" was cut off
    { k: T('Bank'), v: fmtShort(p.money, p.countryId, app.lang, true), tone: p.money < 0 ? 'bad' : undefined },
    // play test 2026-12-15 (item 1): an owner draws no salary; the tile shows what the business paid home last year
    payTile(s, app.lang),
    { k: T('Heirlooms'), v: String(s.dynasty.heirlooms.length), tone: 'accent' },
    ...packTiles(s).map((t) => ({ k: T(t.label), v: t.value })),
  ];
  // Doruk's iPhone (2026-12-10): with the pack tiles (fans, fame, status, era, conditions…) the cards took half the
  // screen and squeezed the story to one line. The pack tiles fold behind "Details", closed by default, remembered.
  const extraTiles = Math.max(0, tiles.length - CORE_TILES);
  const shownTiles = detailsOpen ? tiles : tiles.slice(0, CORE_TILES);
  const pending = s.pending;
  // the mantel clock is for choices that change a life, not for which crayon to eat
  const matters =
    !!pending &&
    (pending.choices.some((c) => !!c.badge) || (age >= 16 && !QUIET_CATEGORIES.includes(pending.category)));
  const showRewind = !!pending && matters && canRewind(s);
  const cardMode = !!pending && app.profile.settings.cardEvents !== false && isDilemma(pending.eventId) && pending.choices.length >= 2;
  const watch = s.dynasty.heirlooms.find((h) => h.defId === 'clock');
  const tip = LifeTip({ app, age }); // plain function (no hooks): null when no tip is due
  const armed = useArmed(pending ? `${pending.eventId}:${s.year}:${p.log.length}` : '');
  // friend playtest (2026-12-10): a tester left today's challenge for the family and could not find the way back;
  // the calendar icon alone did not say a life was waiting there
  const dailyOpen = !s.daily && !!app.daily?.daily && app.daily.daily.date === todayKey() && !app.daily.dead ? app.daily : null;

  return (
    <div class="screen fill life">
      <div class="row between life-top">
        {s.daily ? (
          <div class="row eyebrow" style={{ gap: '8px' }}>
            <Icon name="calendar" size={16} />
            {T('Daily Challenge')} · {dateLabel(s.daily.date, app.lang)}
          </div>
        ) : (
          <div class="row eyebrow" style={{ gap: '8px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)' }} />
            {s.challenge && !s.challenge.done
              ? T('{name} · Gen {n}/{max} · ~{score} pts', { name: capsName(s.dynasty.familyName, app.lang), n: challengeGen(s), max: CHALLENGE_GENERATIONS, score: fmtInt(challengeTotal(s.challenge) + challengeLiveScore(s)) })
              : <FamilyLine text={T('{name} family · Gen {n}', { name: capsName(s.dynasty.familyName, app.lang), n: s.dynasty.generation })} />}
          </div>
        )}
        <div class="row" style={{ gap: '2px' }}>
          <span class="muted num" style={{ fontSize: 'calc(13px * var(--fs, 1))', fontWeight: 600, marginRight: '4px' }}>
            {s.year}
          </span>
          {s.daily ? (
            <button type="button" class="btn small ghost icon-btn" onClick={() => app.backToFamily()}>
              {app.family ? T('My family') : T('Exit')}
            </button>
          ) : (
            <button
              type="button"
              class={`btn small ghost icon-btn daily-btn${resultFor(app.profile, todayKey()) ? '' : ' new'}`}
              aria-label={T('Daily Challenge')}
              onClick={() => app.go('daily')}
            >
              <Icon name="calendar" size={20} />
            </button>
          )}
          <button type="button" class="btn small ghost icon-btn" aria-label={T('Settings')} onClick={() => app.go('settings')}>
            <Icon name="gear" size={20} />
          </button>
        </div>
      </div>

      <div class="row life-id">
        <Avatar id={p.id + p.firstName} gender={p.gender} age={age} size={58} label={T('{name}, age {n}', { name: p.firstName, n: age })} tone={skinTone(s, p)} {...portraitProps(s, p)} frame={s.dynasty.generation === 1 ? 'founder' : 'player'} />
        <div class="grow" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <h1 class="life-name">
            {p.firstName} {p.lastName}
          </h1>
          <div class="muted life-meta">
            <b>{age}</b> · {status}
          </div>
          <div class="muted life-meta">
            {cityName(p.city, app.lang)}, {app.lang === 'tr' ? country.nameTr : country.name}
          </div>
        </div>
        {/* career art (Career Visual Expansion pilot): the current job's painted picture, family/briefcase fallback */}
        {p.jobId && p.jailYears === 0 && <CareerArt jobId={p.jobId} size={52} />}
      </div>

      {/* friend playtest (2026-12-10, Android): with many pack tiles and the stats opened, the story shrank to two lines
          and Age up was pushed off the screen. Everything between the name and Age up scrolls here instead, the story
          keeps a readable height, and Age up stays on screen above the tab bar. */}
      <div class="life-body">
      {s.daily && <DailyStrip app={app} />}
      {dailyOpen && (
        <button type="button" class="daily-resume" onClick={() => app.playDaily()}>
          <Icon name="calendar" size={18} />
          <span class="grow">
            {T("Today's challenge is waiting: {name}, age {n}", { name: dailyOpen.player.firstName, n: playerAge(dailyOpen) })}
          </span>
          <b>{T('Continue')}</b>
        </button>
      )}

      <div class="ledger" role="list" data-n={shownTiles.length}>
        {shownTiles.map((t, i) =>
          i === 0 ? (
            // the Bank tile: tap for last year's budget (friend playtest: "the salary is 612k but my money does not grow")
            <button type="button" class="ledger-item ledger-bank" key={t.k} aria-label={T('Bank: open money statement')} onClick={() => setMoneyOpen(true)}>
              <span class="k">{t.k} ⓘ</span>
              <span class={`v num${t.tone ? ` ${t.tone}` : ''}`}>{t.v}</span>
            </button>
          ) : (
            <div class="ledger-item" role="listitem" key={t.k}>
              <span class="k">{t.k}</span>
              <span class={`v num${t.tone ? ` ${t.tone}` : ''}`}>{t.v}</span>
            </div>
          ),
        )}
        {extraTiles > 0 && (
          <button type="button" class="ledger-item ledger-more" aria-expanded={detailsOpen} aria-label={detailsOpen ? T('Less') : T('Details')} onClick={() => setDetailsOpen(!detailsOpen)}>
            <span class="k">{detailsOpen ? T('Less') : T('Details')}</span>
            <span class="v num">{detailsOpen ? '−' : `+${extraTiles}`}</span>
          </button>
        )}
      </div>

      {tip}
      {/* web alpha: the family-file reminder waits until no coaching tip is showing, so the log keeps its room */}
      {!tip && WEB_PUBLIC && !s.pending && !s.daily && <FamilyFileNudge app={app} />}
      {p.lastChange && !s.pending && (
        <div class="chip-row change-row" aria-label={T('What changed')}>
          {(Object.entries(p.lastChange) as [string, number][]).map(([k, d]) => (
            <span key={k} class={`chip ${d < 0 ? 'bad' : 'accent'}`}>
              {k === 'money' ? T('Bank') : T(k[0].toUpperCase() + k.slice(1))} {d > 0 ? '+' : '−'}
              {k === 'money' ? fmtShort(Math.abs(d), p.countryId, app.lang) : Math.abs(d)}
            </span>
          ))}
        </div>
      )}
      <Log log={p.log} currentAge={age} />
      <Stats stats={p.stats} compact={!statsOpen} onToggle={() => setStatsOpen(!statsOpen)} />
      </div>
      <FamilyReferral app={app} blocked={!!s.pending || moneyOpen || !!app.ad || !!app.rescue} />
      <FamilyStoryPrompt app={app} blocked={!!s.pending || moneyOpen || !!app.ad || !!app.rescue} />
      <AgeButton
        onClick={() => {
          app.act(ageUp);
          countYear();
          const a = playerAge(s);
          if (MILESTONES.includes(a) && !s.dead) track('age_milestone', { age: a, gen: s.dynasty.generation });
        }}
        disabled={!!s.pending}
      />

      {moneyOpen && !pending && <MoneySheet app={app} onClose={() => setMoneyOpen(false)} />}
      {pending && pending.eventId === JOB_BOARD_EVENT && <JobBoard app={app} />}
      {pending && pending.eventId !== JOB_BOARD_EVENT && (
        <div class="sheet-backdrop">
          <div class={`sheet${armed ? '' : ' arming'}`} role="dialog" aria-modal="true" aria-labelledby="ev-title">
            <div class="row" style={{ gap: '10px' }}>
              <div class="icon-box" style={{ width: '40px', height: '40px' }}>
                <Icon name={pending.category === 'work' ? 'briefcase' : pending.category === 'love' ? 'life' : pending.category === 'crime' ? 'moon' : pending.category === 'family' ? 'family' : 'bolt'} />
              </div>
              <div class="eyebrow">
                {T('Age {n}', { n: age })}
                {HIDDEN_CATEGORIES.includes(pending.category) ? '' : ` · ${T(pending.category)}`}
              </div>
            </div>
            {sceneFor(pending.eventId, pending.category) && <SceneArt id={sceneFor(pending.eventId, pending.category)!} />}
            {cardMode ? (
              <DilemmaCard pending={pending} onChoose={(id) => app.act((g) => (trackChoice(g, id), choose(g, id)))} />
            ) : (
              <>
              {/* play test V2.1 (item 5): the event sheet's choices broke "(sana −" / "₺900.240)" over two lines; the
                  title, text and choices keep a sign on its amount here as on the dilemma cards (money.ts glueMoney) */}
              <h2 id="ev-title" class="event-title">
                {glueMoney(pending.title)}
              </h2>
              {pending.body && <p style={{ margin: 0, lineHeight: 1.5, color: 'var(--text-soft)', fontSize: 'calc(16px * var(--fs, 1))' }}>{glueMoney(pending.body)}</p>}
              <div class="list" style={{ gap: '10px' }}>
                {pending.choices.map((ch) => (
                  <button type="button" class="choice" key={ch.id} disabled={ch.disabled} onClick={() => app.act((g) => (trackChoice(g, ch.id), choose(g, ch.id)))}>
                    <span>{glueMoney(ch.label)}</span>
                    {ch.badge && <span class={`chip ${ch.disabled ? '' : ch.badge === 'Risky' || ch.badge === 'Riskli' ? 'bad' : 'accent'}`}>{badgeText(ch.badge)}</span>}
                  </button>
                ))}
              </div>
              </>
            )}
            {showRewind && watch && (
              <button
                type="button"
                class="rewind"
                aria-label={T('Rewind with {item} ({n} left this life)', { item: watch.name, n: rewindsLeft(s) })}
                onClick={() => app.act(rewind)}
              >
                <Icon name="clock" size={15} />
                <span>{T('Rewind')}</span>
                <span class="num rewind-n">{rewindsLeft(s)}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Friend playtest (2026-12-10): a fast second tap on Age up landed on a choice of the event that had just opened in
 * the same spot. The choices ignore taps for a moment after an event opens (CSS `.sheet.arming`), so only a deliberate
 * tap answers. `key` changes with every new event; '' means no event.
 */
export const ARM_MS = 450;
function useArmed(key: string): boolean {
  const [armedKey, setArmedKey] = useState('');
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => setArmedKey(key), ARM_MS);
    return () => clearTimeout(t);
  }, [key]);
  return !key || armedKey === key;
}

/** Last year's household budget, opened from the Bank tile: where the salary went. */
const STYLE_NAME: Record<Lifestyle, string> = { frugal: 'Frugal', normal: 'Normal', lavish: 'Lavish' };
const STYLE_HINT: Record<Lifestyle, string> = {
  frugal: 'Frugal: you spend under half of what is left and save the rest. Counting every coin costs a little happiness each year.',
  normal: 'Normal: until a year of living costs is saved you spend a little over half of what is left, after that most of it.',
  lavish: 'Lavish: you spend nearly everything that comes in, plus a fifth of your basic living costs and a share of your savings, even when it is more than you earn. Each year: more happiness, friends and partner closer, better luck on dates, now and then better looks, and more fans if you are famous.',
};
function MoneySheet({ app, onClose }: { app: AppApi; onClose: () => void }) {
  const s = app.game!;
  const p = app.game!.player;
  const level = lifestyleOf(p);
  const b = lastYearMoney(p);
  const statements = cashStatements(s);
  const [selectedYear, setSelectedYear] = useState<number | null>(() => statements[0]?.year ?? null);
  const statement = statements.find((entry) => entry.year === selectedYear) ?? statements[0];
  const statementCountry = getCountry(statement?.countryId ?? p.countryId);
  const shownStatement = statement ? cashDisplayAmounts(statement, statementCountry.currency.rate) : undefined;
  const exactAmount = (n: number, countryId = statementCountry.id) => {
    const currency = getCountry(countryId).currency;
    return fmtMoney(n / currency.rate, countryId, app.lang);
  };
  const signedExact = (n: number) => `${n < 0 ? '−' : '+'}${exactAmount(Math.abs(n))}`;
  const f = (v: number) => fmtShort(Math.abs(v), p.countryId, app.lang);
  // Doruk (2026-12-11): every amount is taken at the precision it is shown with, and the subtotals and the total are
  // sums of what is shown: a gross ₺682 bin and a net ₺511 bin show ₺171 bin of tax, not ₺170 bin
  const sh = (v: number) => shownMoney(v, p.countryId, app.lang);
  type Row = { k: string; v: string; tone?: 'bad' | 'good'; sub?: string; head?: boolean; note?: boolean };
  const rows: Row[] = [];
  let total = 0;
  const out = (k: string, v: number, sub?: string) => {
    const n = sh(v);
    if (n <= 0) return;
    rows.push({ k, v: `−${f(n)}`, tone: 'bad', sub });
    total -= n;
  };
  const inn = (k: string, v: number) => {
    const n = sh(v);
    if (n <= 0) return;
    rows.push({ k, v: `+${f(n)}`, tone: 'good' });
    total += n;
  };
  if (b?.lines) {
    const x = b.extra ?? {};
    const l = b.lines;
    // money P0 (Doruk, 2026-12-11): every kind of income and cost on its own line, the automatic ones included
    rows.push({ k: T('Income'), v: '', head: true });
    if (b.gross > 0) {
      const gross = sh(b.gross);
      const net = sh(b.pay);
      rows.push({ k: T('Salary (gross)'), v: f(gross) });
      rows.push({ k: T('Taxes and deductions'), v: `−${f(gross - net)}`, tone: 'bad' });
      rows.push({ k: T('Salary (net)'), v: f(net), note: true });
      total += net;
    }
    // play test 2026-12-15 (item 16): a pensioner who still works gets the pension (tapered), not a low-pay top-up
    inn(supportLabel(b.age, !!p.retired, b.gross), b.support);
    // econ v2 (interface): a business year can end in a loss, paid from the household's money
    inn(T('Small business profit'), x.side ?? 0);
    out(T('Small business loss'), -(x.side ?? 0));
    // play test 2026-12-15 (item 5): the wage and payout from a business's till, a company's dividends
    inn(T('Paid home by the business'), x.companyDistribution ?? 0);
    inn(T('Family loan repayments received'), x.familyLoanIn ?? 0);
    inn(T('Rent coming in'), x.rentIn ?? 0);
    inn(T('Fund returns'), x.divIn ?? 0);
    rows.push({ k: T('Spending'), v: '', head: true });
    out(T('Food, bills and getting about'), l.living);
    out(T('Children'), l.kids);
    // the tier's rent above the baseline (or a cheap room's saving) and an owned tier's upkeep come from the Home pack
    const tierHome = -(x.home ?? 0);
    const owned = b.owned ?? p.home.owned;
    const rentPaid = sh(l.rent + (owned ? 0 : tierHome));
    const instalment = sh(l.instalment);
    const upkeep = sh(l.upkeep + (owned ? tierHome : 0));
    // econ v2 (interface): the instalment's interest and principal (they add up to it; game.ts loanSplit)
    const split = b.loanSplit && instalment > 0 ? { interest: sh(b.loanSplit.interest), principal: instalment - sh(b.loanSplit.interest) } : undefined;
    const parts = [
      rentPaid > 0 ? `${T('rent')} ${f(rentPaid)}` : '',
      instalment > 0
        ? split
          ? T('loan instalment {n} ({i} interest, {p} repaying the loan)', { n: f(instalment), i: f(split.interest), p: f(split.principal) })
          : `${T('loan instalment')} ${f(instalment)}`
        : '',
      upkeep > 0 ? `${T('upkeep and tax')} ${f(upkeep)}` : '',
    ].filter(Boolean);
    const home = Math.max(0, rentPaid) + instalment + Math.max(0, upkeep);
    if (home > 0) {
      rows.push({ k: T('Housing'), v: `−${f(home)}`, tone: 'bad', sub: parts.length > 1 || split ? parts.join(' · ') : undefined });
      total -= home;
    }
    out(T('Care and medicine'), l.care);
    // econ v2 (interface): the interest charged this year, apart from next year's estimate (shown under the total)
    out(
      T('Interest charged this year'),
      l.interest,
      l.interest > 0 ? (l.instalment > 0 ? T('On what you owed when the yearly bills came due. The home loan instalment is under Housing.') : T('On what you owed when the yearly bills came due.')) : undefined,
    );
    inn(T('Repayment plan savings'), -l.plan);
    out(T('Lifestyle spending'), l.lifestyle);
    out(
      T('Spending that grows with savings'),
      l.wealth,
      T('A wealthier household spends more without deciding to: pricier habits, relatives you help out, insurance and fees. Each year {a}% of the savings above {n} years of living costs goes this way ({b}% above {m} years).', {
        a: Math.round(WEALTH_SPEND * 100),
        n: WEALTH_CUSHION,
        b: Math.round((WEALTH_SPEND + RICH_SPEND) * 100),
        m: RICH_CUSHION,
      }),
    );
    out(T('Money lent to family'), -(x.familyLoanOut ?? 0));
    out(T('Property upkeep and tax'), -(x.propCost ?? 0));
    out(T('Property loan instalment'), -(x.propLoan ?? 0));
  } else if (b) {
    // a year booked before the detailed statement (older saves): the short version
    if (b.gross > 0) {
      const gross = sh(b.gross);
      const net = sh(b.pay);
      rows.push({ k: T('Salary (gross)'), v: f(gross) });
      rows.push({ k: T('Taxes and deductions'), v: `−${f(gross - net)}`, tone: 'bad' });
      total += net;
    }
    const support = sh(b.support);
    if (support > 0) {
      rows.push({ k: T('Pension, benefits and top-ups'), v: `+${f(support)}` });
      total += support;
    }
    const style = sh(b.lifestyle ?? 0);
    const living = sh(b.cost - (b.lifestyle ?? 0));
    rows.push({ k: T('Living costs'), v: `−${f(living)}`, tone: 'bad' });
    total -= living;
    if (style > 0) {
      rows.push({ k: T('Lifestyle spending'), v: `−${f(style)}`, tone: 'bad' });
      total -= style;
    }
  }
  const cashRows = shownStatement?.rows ?? [];
  const incoming = cashRows.filter((r) => r.amount > 0);
  const outgoing = cashRows.filter((r) => r.amount < 0);
  const totalIn = incoming.reduce((sum, row) => sum + row.amount, 0);
  const totalOut = outgoing.reduce((sum, row) => sum - row.amount, 0);
  const summary = statement ? yearSummaryText(cashRows, (n) => exactAmount(n)) : undefined;
  // the instalment line of this statement's year, split (the budget record is last year's: same year only)
  const statementSplit = b?.loanSplit && statement && b.year === statement.year ? b.loanSplit : undefined;
  const rowSub = (key: string, amount: number): string | undefined => {
    if (key === 'instalment' && statementSplit) {
      // in the units shown: the interest at the display rate, the rest of the shown instalment repays the loan
      const interest = Math.min(Math.abs(amount), Math.round(statementSplit.interest * statementCountry.currency.rate));
      return T('{i} interest, {p} repaying the loan', { i: exactAmount(interest), p: exactAmount(Math.abs(amount) - interest) });
    }
    if (key === 'interest') return T('Charged on what you owed this year');
    if (key === 'familyHelpLoan') return T('A loan: it is paid back from your account once you have savings again');
    if (key === 'handover' || key === 'inheritance') return T('Cash only; the home and anything else in kind are not on this statement');
    return undefined;
  };
  const outlook = interestOutlook(s, app.lang);
  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="money-title">
        <div class="row between">
          <h2 id="money-title" class="title-l">{T('Money at a glance')}</h2>
          <button type="button" class="btn small ghost" onClick={onClose} aria-label={T('Close')}>
            ✕
          </button>
        </div>
        {statements.length > 1 && (
          <label class="row between" style={{ gap: '10px' }}>
            <span class="item-sub">{T('Statement year')}</span>
            <select aria-label={T('Choose statement year')} value={selectedYear ?? statements[0].year} onChange={(event) => setSelectedYear(Number(event.currentTarget.value))}>
              {statements.map((entry) => (
                <option key={entry.year} value={entry.year}>
                  {entry.year} · {getCountry(entry.countryId).currency.code}{entry.partial ? ` · ${T('Partial')}` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <NetWorthCard app={app} />
        <BusinessYearCard app={app} />
        {shownStatement && statement ? (
          <section class="card tight" aria-label={T('Year {year} cash statement', { year: statement.year })} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div class="row between" style={{ gap: '8px' }}>
              <div>
                <div class="eyebrow">{statement.current ? T('Current year · {year}', { year: statement.year }) : T('Year {year}', { year: statement.year })}</div>
                <div class="item-sub">{T('Currency: {code}', { code: statementCountry.currency.code })}</div>
              </div>
              {statement.partial && <span class="chip">{T('Partial')}</span>}
            </div>
            {summary && <p class="small" style={{ margin: 0, lineHeight: 1.5 }}>{summary}</p>}
            <dl class="money-rows">
              <div>
                <dt>{statement.openingKind === 'heirSavings' ? T('Heir’s previous savings') : statement.partial ? T('Balance when tracking began') : T('Opening balance')}</dt>
                <dd class="num">{exactAmount(shownStatement.opening)}</dd>
              </div>
              {incoming.length > 0 && <div class="money-head"><dt class="eyebrow">{T('Money in')}</dt></div>}
              {incoming.map((row, i) => (
                <div key={`in-${row.key}-${i}`}>
                  <dt>
                    {row.label}
                    {rowSub(row.key, row.amount) && <span class="money-sub">{rowSub(row.key, row.amount)}</span>}
                  </dt>
                  <dd class="num good">{signedExact(row.amount)}</dd>
                </div>
              ))}
              {incoming.length > 0 && (
                <div class="money-total"><dt>{T('Total in')}</dt><dd class="num good">{signedExact(totalIn)}</dd></div>
              )}
              {outgoing.length > 0 && <div class="money-head"><dt class="eyebrow">{T('Money out')}</dt></div>}
              {outgoing.map((row, i) => (
                <div key={`out-${row.key}-${i}`}>
                  <dt>
                    {row.label}
                    {rowSub(row.key, row.amount) && <span class="money-sub">{rowSub(row.key, row.amount)}</span>}
                  </dt>
                  <dd class="num bad">{signedExact(row.amount)}</dd>
                </div>
              ))}
              {outgoing.length > 0 && (
                <div class="money-total"><dt>{T('Total out')}</dt><dd class="num bad">{signedExact(-totalOut)}</dd></div>
              )}
              {cashRows.length === 0 && <div class="money-note"><dt>{T('No recorded cash movements this year.')}</dt></div>}
              <div class="money-total">
                <dt>{statement.current ? T('Current balance') : T('Closing balance')}</dt>
                <dd class={`num ${shownStatement.closing < 0 ? 'bad' : 'good'}`}>{exactAmount(shownStatement.closing)}</dd>
              </div>
            </dl>
          </section>
        ) : (
          <section class="card tight" aria-label={T('Current balance')}>
            <div class="item-title">{T('Current balance')} · {getCountry(p.countryId).currency.code}</div>
            <div class="num" style={{ fontSize: 'calc(22px * var(--fs, 1))', fontWeight: 800 }}>{fmtShort(p.money, p.countryId, app.lang)}</div>
            <div class="item-sub">{T('Detailed balance history is not available for this older save.')}</div>
          </section>
        )}
        {statement?.openingKind === 'heirSavings' && <HeirFirstYear app={app} />}
        {outlook && (
          <div class="card tight" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div class="row between" style={{ gap: '10px' }}>
              <span class="item-title">{T('Interest next year at today’s balance')}</span>
              <span class={`num${outlook.amount > 0 ? ' bad' : ''}`} style={{ whiteSpace: 'nowrap' }}>{outlook.amount > 0 ? `≈ −${fmtMoney(outlook.amount, p.countryId, app.lang)}` : fmtMoney(0, p.countryId, app.lang)}</span>
            </div>
            <span class="item-sub">{outlook.terms}</span>
          </div>
        )}
        <PartnershipStatements app={app} year={statement?.year} />
        {statement && !statement.current && !s.dead && (
          <div class="row between card tight" style={{ gap: '10px' }}>
            <span class="item-title">{T('Current balance today')} · {getCountry(p.countryId).currency.code}</span>
            <span class="num">{exactAmount(Math.round(p.money * getCountry(p.countryId).currency.rate), p.countryId)}</span>
          </div>
        )}
        {b ? (
          <>
            <div>
              <div class="eyebrow">{T('Most recent detailed budget · {year}', { year: b.year })}</div>
              <div class="item-sub">{T('At age {n}', { n: b.age })}</div>
            </div>
            <dl class="money-rows">
              {rows.map((r) =>
                r.head ? (
                  <div key={r.k} class="money-head">
                    <dt class="eyebrow">{r.k}</dt>
                  </div>
                ) : (
                  <div key={r.k} class={r.note ? 'money-note' : undefined}>
                    <dt>
                      {r.k}
                      {r.sub && <span class="money-sub">{r.sub}</span>}
                    </dt>
                    <dd class={`num${r.tone ? ` ${r.tone}` : ''}`}>{r.v}</dd>
                  </div>
                ),
              )}
              <div class="money-total">
                <dt>{total < 0 ? T('Shortfall this year') : T('Left for savings')}</dt>
                <dd class={`num ${total < 0 ? 'bad' : 'good'}`}>{total < 0 ? '−' : '+'}{f(total)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <div class="card tight muted">{T('No detailed annual budget is available yet.')}</div>
        )}
        <div class="eyebrow">{T('Your lifestyle this year')}</div>
        <div class="seg" role="group" aria-label={T('Your lifestyle')}>
          {LIFESTYLES.map((l) => (
            <button type="button" key={l} aria-pressed={level === l} onClick={() => app.act((g) => setLifestyle(g, l))}>
              {T(STYLE_NAME[l])}
            </button>
          ))}
        </div>
        <p class="muted small" style={{ margin: 0, lineHeight: 1.5 }}>{T(STYLE_HINT[level])}</p>
        {p.money < 0 && (
          <p class="muted small" style={{ margin: 0, lineHeight: 1.5 }}>
            {/* V2.1 task 8: lavish no longer cuts back by itself in debt (economy.ts LAVISH_STANDARD) */}
            {T(level === 'lavish' ? 'While you are in debt, a lavish lifestyle does not cut back by itself: the difference is borrowed, with interest. Normal and frugal spend less than half of what is left.' : 'While you are in debt, every lifestyle spends less than half of what is left, and the rest pays the debt down.')}
          </p>
        )}
        <p class="muted small" style={{ margin: 0, lineHeight: 1.5 }}>
          {T('About a quarter of a salary goes in taxes, then rent, food and bills. Your lifestyle decides how much of the rest you spend. Events, activities and purchases come on top.')}
        </p>
      </div>
    </div>
  );
}

/** First-life coaching, one card at a time: how to play → heirlooms → activities; and a welcome for generation 2. */
/**
 * The previous player as seen by the heir, in the genitive with a capital: "Your grandmother's" / "Anneannenin",
 * "Babanın", "Teyzenin". Read from the heir's own relations (parent, grandparent with side); a niece or nephew heir
 * has the old player as an aunt or uncle on the side of the parent who was their sibling.
 */
function heirKinOf(s: NonNullable<AppApi['game']>, lang: string): string {
  const last = s.dynasty.lives[s.dynasty.lives.length - 1];
  const tr = lang === 'tr';
  if (!last) return tr ? 'Ailenin' : "Your family's";
  const f = last.gender === 'female';
  const rel = s.player.relations.find((r) => r.personId === last.personId);
  if (rel?.kind === 'mother' || rel?.kind === 'father') return tr ? (f ? 'Annenin' : 'Babanın') : f ? "Your mother's" : "Your father's";
  if (rel?.kind === 'grandparent')
    return tr ? (f ? (rel.side === 'father' ? 'Babaannenin' : 'Anneannenin') : 'Dedenin') : f ? "Your grandmother's" : "Your grandfather's";
  // a niece or nephew: the old player was the sibling of this heir's mother or father
  const parent = s.player.relations.find((r) => (r.kind === 'mother' || r.kind === 'father') && !r.step);
  const viaMother = parent?.kind === 'mother';
  return tr ? (f ? (viaMother ? 'Teyzenin' : 'Halanın') : viaMother ? 'Dayının' : 'Amcanın') : f ? "Your aunt's" : "Your uncle's";
}

function LifeTip({ app, age }: { app: AppApi; age: number }) {
  const s = app.game!;
  if (s.pending || s.dead) return null;
  const seen = (id: string) => tipSeen(app, id);
  const last = s.dynasty.lives[s.dynasty.lives.length - 1];
  // only while they are alive: the tip used to wait unseen and then tell a 60-year-old that a mother buried five
  // years ago was "still around" (playtest round 2, #19)
  if (s.dynasty.generation >= 2 && !seen('gen2') && last?.handedOver && !last.diedYear && s.people[last.personId]?.deathYear === undefined) {
    return (
      <Tip app={app} id="gen2" icon="family" action={{ label: T('See the family album'), run: () => app.go('family') }}>
        {T('Generation {n}. {name} handed the family over to you and is still around: find them in the Album.', { n: s.dynasty.generation, name: last.name.split(' ')[0] })}
      </Tip>
    );
  }
  if (s.dynasty.generation >= 2 && !seen('gen2')) {
    // round 7: say who it was (review 6 §3.15: a grandchild heir read "your mother's or father's life")
    return (
      <Tip app={app} id="gen2" icon="family" action={{ label: T('See the family album'), run: () => app.go('family') }}>
        {T('Generation {n}. {Kin} life is now part of the family tree, and your part of what they left behind is yours now.', { n: s.dynasty.generation, Kin: heirKinOf(s, app.lang) })}
      </Tip>
    );
  }
  // each tip has an age window, so an undismissed one never blocks the rest or lingers for decades (review 5
  // §3.15: the "aging up / activities" tip still showing at 32)
  if (!seen('age_up') && age < 6 && s.dynasty.generation === 1) {
    return (
      <Tip app={app} id="age_up" icon="plus">
        {T('Each tap of Age up is one year. Things will happen, and some of them will ask you to choose.')}
      </Tip>
    );
  }
  if (age >= TORCH_AGE && canPassTorch(s) && !s.daily && !seen('torch')) {
    return (
      <Tip app={app} id="torch" icon="family" action={{ label: T('Open the Album'), run: () => app.go('family') }}>
        {T('You can now pass the torch: hand the family to an adult child or grandchild and play on as them. You will stay in their life.')}
      </Tip>
    );
  }
  const first = s.dynasty.heirlooms[0];
  if (age >= 3 && age < 18 && first && !seen('heirlooms')) {
    return (
      <Tip app={app} id="heirlooms" icon="clock" action={{ label: T('Show me'), run: () => app.go('home') }}>
        {T('Your family owns an heirloom: {item}. Heirlooms pass from parent to child, and each one has a power.', { item: first.name })}
      </Tip>
    );
  }
  // Doruk, 2026-12-10: the free street activities lead somewhere. At 18 a player with a street past (three acts, a
  // record, or a call home) who does not have Crime World hears once where that road goes; Packs on the web alpha.
  const fl = s.player.flags;
  const streetPast = (fl.street_acts ?? 0) >= 3 || s.player.criminalRecord > 0 || (fl.juvenile ?? 0) > 0;
  if (age >= 18 && age < 23 && !s.daily && streetPast && !s.enabledPacks.includes('crime_world') && !seen('crime_teaser')) {
    return (
      <Tip
        app={app}
        id="crime_teaser"
        icon="moon"
        action={{
          label: T('See Crime World'),
          run: () => {
            track('pack_teaser_open', { pack: 'crime_world', age });
            openStoreOn('packs');
            app.go('store');
          },
        }}
      >
        {'street_crowd' in fl
          ? T('You are eighteen. The man at the corner of the park said to come and see him then. Where that road goes (gangs, heists, big trials, years inside) is the Crime World pack.')
          : T('You are eighteen, and the street knows your name. Where that road goes (gangs, heists, big trials, years inside) is the Crime World pack.')}
      </Tip>
    );
  }
  if (age >= 6 && age < 22 && !seen('activities') && (seen('heirlooms') || !first || age >= 9)) {
    return (
      <Tip app={app} id="activities" icon="bolt" action={{ label: T('Open Activities'), run: () => app.go('activities') }}>
        {T('Besides aging up, you can do a few things every year: study, exercise, meet people, look for work.')}
      </Tip>
    );
  }
  return null;
}
