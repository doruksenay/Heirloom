import { FamilyStoryShareButton } from '../FamilyStory';
import { HouseholdsSection } from '../Households';
import { PRODUCTS } from '../../platform/purchases';
import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { ENDINGS, endingQuestion, interact, interactionsFor, usesWith, INTERACTIONS_PER_PERSON } from '../../engine/interactions';
import { Icon } from '../icons';
import { RibbonIcon } from '../art/RibbonIcon';
import { allRibbons, ribbonDesc, ribbonName } from '../../engine/ribbons';
import { allJobs, ribbonPack } from '../../content/registry';
import { T, Tn, fmtInt, inDialect } from '../../i18n/ui';
import { Modal } from '../Modal';
import { Tip } from '../Tip';
import { ageOf, fmtMoney } from '../../engine/context';
import { TORCH_AGE, canPassTorch, estateSettlement, grandchildren, passTorch, playerAge, torchDebt, torchHeirs } from '../../engine/game';
import { EstateBreakdown } from '../EstateBreakdown';
import type { LifeRecord } from '../../engine/types';
import { track } from '../../platform/analytics';
import type { GameState, Person, Relation, RelationKind } from '../../engine/types';
import { ConfirmEnd } from '../ConfirmEnd';
import { Avatar } from '../Avatar';
import { HeirloomArt } from '../art/HeirloomArt';
import { cityName } from '../../engine/places';
import { HeirCardView, torchView } from '../HeirCard';
import { capsName } from '../caps';
import { skinTone } from '../../engine/skin';
import { familyBookText, familyCardData, shareCardImage } from '../chronicle';
import { portraitProps } from '../../engine/looks';
import { shopInstalment } from '../../content/base/sibling-business';
import { canHelpNpcPlan, helpNpcPlan } from '../../engine/npc-plans';
import { titleFor } from '../../engine/careers';

const KIN: Record<RelationKind, [string, string]> = {
  mother: ['Mother', 'Mother'],
  father: ['Father', 'Father'],
  sibling: ['Sister', 'Brother'],
  partner: ['Girlfriend', 'Boyfriend'],
  spouse: ['Wife', 'Husband'],
  ex: ['Ex', 'Ex'],
  child: ['Daughter', 'Son'],
  friend: ['Friend', 'Friend'],
  grandparent: ['Grandmother', 'Grandfather'],
  aunt: ['Aunt', 'Uncle'],
};
/**
 * The label under a relative's name (review 5 §3.10): an older sister is "Abla", a grandmother is "Anneanne" or
 * "Babaanne" by side, a partner is "Sevgili", a daughter "Kızın".
 */
export function kinLabel(rel: Relation, person: Person, me: Person, lang: 'en' | 'tr'): string {
  const f = person.gender === 'female';
  if (rel.step) return T(f ? 'Stepmother' : 'Stepfather');
  if (rel.kind === 'ex' && rel.married) return T(f ? 'Ex-wife' : 'Ex-husband');
  if (rel.kind === 'sibling' && person.birthYear < me.birthYear) return T(f ? 'Big sister' : 'Big brother');
  if (rel.kind === 'grandparent' && f && lang === 'tr' && rel.side) return rel.side === 'mother' ? 'Anneanne' : 'Babaanne';
  // a parent's brother or sister: Turkish names the side (teyze/dayı on the mother's, hala/amca on the father's)
  if (rel.kind === 'aunt' && lang === 'tr') return rel.side === 'mother' ? (f ? 'Teyze' : 'Dayı') : f ? 'Hala' : 'Amca';
  return T(KIN[rel.kind][f ? 0 : 1]);
}

const ORDER: RelationKind[] = ['spouse', 'partner', 'child', 'mother', 'father', 'grandparent', 'sibling', 'aunt', 'friend', 'ex'];

/** "Engineer · lived 81 (2026–2107)", or for a hand-over "… · handed over at 68, lived 84". */
function lifeLine(life: LifeRecord): string {
  if (!life.handedOver) return T('{career} · lived {age} ({from}–{to})', { career: life.career, age: life.age, from: life.birthYear, to: life.deathYear });
  if (life.diedYear === undefined) return T('{career} · handed over at {age}, still living (born {from})', { career: life.career, age: life.age, from: life.birthYear });
  return T('{career} · handed over at {age}, lived {died} ({from}–{to})', { career: life.career, age: life.age, died: life.diedYear - life.birthYear, from: life.birthYear, to: life.diedYear });
}

function trainingCompletionLine(plan: NonNullable<Person['npcPlan']>, year: number, job?: string): string {
  switch (plan.outcome) {
    case 'hired':
      return job
        ? T('Training completed in {year}; hired as {job}.', { year, job })
        : T('Training completed in {year}; found a job.', { year });
    case 'promoted':
      return job
        ? T('Training completed in {year}; promoted to {job}.', { year, job })
        : T('Training completed in {year}; got a promotion.', { year });
    case 'qualification':
      return T('Training completed in {year}; earned a qualification.', { year });
    default:
      return T('Training completed in {year}', { year });
  }
}

// playtest round 3: "Fame paketi" in Turkish; the store's own name for the pack
const packTitle = (pk: { title: string; entitlement?: string | null }, lang: string) => (lang === 'tr' && PRODUCTS.find((x) => x.id === pk.entitlement)?.titleTr) || pk.title;

export function Family({ app }: { app: AppApi }) {
  const s = app.game!;
  const p = s.player;
  const d = s.dynasty;
  const [openId, setOpenId] = useState<string | null>(null);
  const [torchOpen, setTorchOpen] = useState(false);
  const age = playerAge(s);
  const years = s.year - d.startYear;
  const living = p.relations
    .map((rel) => ({ rel, person: s.people[rel.personId] }))
    .filter((x) => x.person && x.person.deathYear === undefined && x.rel.kind !== 'ex')
    .sort((a, b) => ORDER.indexOf(a.rel.kind) - ORDER.indexOf(b.rel.kind));
  const kidsKids = grandchildren(s).filter((g) => g.person.deathYear === undefined);

  const shareBookCard = async () => {
    track('share_card', { kind: 'family', gen: d.generation });
    const ok = await shareCardImage(app, familyCardData(s, app.lang), `heirloom-${d.familyName.toLowerCase()}-family.png`, `${T('The {name} family', { name: d.familyName })} · #HeirloomLifeSim`);
    if (!ok) await shareBook();
  };
  const shareBook = async () => {
    const text = familyBookText(s, app.lang);
    track('share_family_book', { gen: d.generation });
    try {
      await navigator.clipboard.writeText(text);
      app.toast(T('Family book copied. Paste it anywhere.'));
    } catch {
      app.toast(text);
    }
  };

  return (
    <div class="screen">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div class="eyebrow">{T('Family album')}</div>
        <h1 class="title-xl">{T('The {name} family', { name: d.familyName })}</h1>
      </div>
      <div class="tiles">
        <div class="tile">
          <span class="v">{d.generation}</span>
          <span class="k">{T('Generations')}</span>
        </div>
        <div class="tile">
          <span class="v num">{T('{n} yrs', { n: years })}</span>
          <span class="k">{T('History')}</span>
        </div>
        <div class="tile">
          <span class="v num" style={{ color: 'var(--text-accent)' }}>
            {fmtInt(d.legacyScore)}
          </span>
          <span class="k">{T('Legacy')}</span>
        </div>
      </div>

      {d.lives.length > 0 && (
        <div class="row" style={{ gap: '8px' }}>
          <button type="button" class="btn" style={{ flex: 1 }} onClick={shareBookCard}>
            <Icon name="share" size={18} /> {T('Share as a card')}
          </button>
          <button type="button" class="btn ghost" style={{ flex: 1 }} onClick={shareBook}>
            <Icon name="share" size={18} /> {T('Share the family book')}
          </button>
        </div>
      )}

      <div class="album" aria-label={T('Generations')}>
        {d.lives.map((life, i) => {
          // older pages fade: the photos of the first generations are the most sepia
          const fade = d.lives.length > 1 ? Math.round(((d.lives.length - 1 - i) / (d.lives.length - 1)) * 70) / 100 : 0;
          return (
            <figure class="polaroid" key={life.personId} style={{ '--tilt': `${i % 2 ? 1.2 : -1.2}deg`, '--fade': String(fade) }}>
              <div class="photo">
                <Avatar id={life.personId + life.name} gender={life.gender} age={life.age} size={84} label={life.name} {...(s.people[life.personId]?.portrait ? portraitProps(s, s.people[life.personId]) : {})} frame={life.generation === 1 ? 'founder' : life.handedOver && !life.diedYear ? 'family' : 'deceased'} />
              </div>
              <figcaption>
                <div class="eyebrow">{T('Gen {n}', { n: life.generation })}</div>
                <div class="item-title">
                  {life.name}
                  {life.partnerName ? ` & ${life.partnerName}` : ''}
                </div>
                <div class="item-sub">{lifeLine(life)}</div>
                {life.finalWords && <div class="item-sub hand">{`"${life.finalWords}"`}</div>}
                {life.heirloomNote && <span class="chip accent" style={{ alignSelf: 'flex-start', marginTop: '4px' }}>{life.handedOver ? T('Handed on {item}', { item: life.heirloomNote }) : T('Left {item}', { item: life.heirloomNote })}</span>}
              </figcaption>
            </figure>
          );
        })}
        <figure class="polaroid you" style={{ '--tilt': '0deg', '--fade': '0' }}>
          <div class="photo">
            <Avatar id={p.id + p.firstName} gender={p.gender} age={Math.max(age, 1)} size={84} label={p.firstName} tone={skinTone(s, p)} {...portraitProps(s, p)} frame={d.generation === 1 ? 'founder' : 'player'} />
          </div>
          <figcaption>
            <div class="eyebrow" style={{ color: 'var(--text-accent)' }}>
              {T('Gen {n} · You', { n: d.generation })}
            </div>
            <div class="item-title">
              {p.firstName} {p.lastName}
            </div>
            <div class="item-sub">
              {playerAge(s)} · {p.jobTitle && p.jobId ? p.jobTitle : cityName(p.city, app.lang)}
            </div>
          </figcaption>
        </figure>
      </div>

      {d.heirlooms.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h2 class="title-l">{T('Keepsake box')}</h2>
          <div class="keepsakes">
            {d.heirlooms.map((h) => (
              <div class="keepsake" key={h.uid}>
                <HeirloomArt id={h.defId} size={64} label={h.name} />
                <span class="item-sub">{h.name}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h2 class="title-l">{T('Living family')}</h2>
        {living.length > 0 && (
          <Tip app={app} id="family" icon="family">
            {T('Tap someone to spend time together, give a gift or have it out. Close family helps you when you are old.')}
          </Tip>
        )}
        {living.length === 0 && <div class="card tight muted">{T('Nobody yet. Go out and meet people.')}</div>}
        <div class="list">
          {living.map(({ rel, person }) => (
            <button type="button" class="item" key={person.id} onClick={() => setOpenId(person.id)} aria-label={T('{name}: open interactions', { name: person.firstName })}>
              <Avatar id={person.id + person.firstName} gender={person.gender} age={ageOf(s, person)} size={44} label={person.firstName} tone={skinTone(s, person)} {...portraitProps(s, person)} frame={rel.kind === 'friend' ? 'friend' : rel.kind === 'ex' ? 'npc' : 'family'} />
              {/* round 5 (P2): the closeness bar took most of the card and every close child's card looked the same;
                  now the name and kin lead, and closeness is a number with a thin line under it */}
              <div class="grow fam-card">
                <div class="row between" style={{ gap: '8px' }}>
                  <div class="item-title fam-name">
                    {person.firstName} {person.lastName}
                  </div>
                  <span class="fam-close num" aria-hidden="true">{rel.closeness}%</span>
                </div>
                <span class="item-sub">{kinLabel(rel, person, p, app.lang)} · {ageOf(s, person)}</span>
                <div class="bar thin" role="meter" aria-label={T('Closeness with {name}', { name: person.firstName })} aria-valuenow={rel.closeness} aria-valuemin={0} aria-valuemax={100}>
                  <div style={{ width: `${rel.closeness}%`, background: 'var(--stat-looks)' }} />
                </div>
                {person.npcPlan && (
                  <span class="item-sub">
                    {person.npcPlan.completedYear !== undefined
                      ? T('Training completed in {year}', { year: person.npcPlan.completedYear })
                      : T('Training since {year} · {progress}/{required} steps', { year: person.npcPlan.startedYear, progress: person.npcPlan.progress, required: person.npcPlan.required })}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
        {/* the grandchildren (playtest round 2, #19: a player with five children could not see any of theirs) */}
        {kidsKids.length > 0 && (
          <>
            <h3 class="eyebrow" style={{ margin: '6px 0 0' }}>{T('Grandchildren')}</h3>
            <div class="list">
              {kidsKids.map(({ person, parent }) => (
                <div class="item" key={person.id}>
                  <Avatar id={person.id + person.firstName} gender={person.gender} age={ageOf(s, person)} size={36} label={person.firstName} tone={skinTone(s, person)} {...portraitProps(s, person)} frame="family" />
                  <div class="grow row between">
                    <div class="item-title">{person.firstName} {person.lastName}</div>
                    <span class="item-sub">{T('{parent}\'s child · {n}', { parent: parent.firstName, n: ageOf(s, person) })}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
      <HouseholdsSection app={app} />
      {age >= TORCH_AGE && !s.dead && !s.daily && <TorchCard app={app} onOpen={() => setTorchOpen(true)} />}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div class="section-head">
          <h2 class="title-l">{T('Ribbons')}</h2>
          <span class="muted num" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
            {T('{n}/{max} collected', { n: (app.profile.ribbons ?? []).length, max: allRibbons().length })}
          </span>
        </div>
        <div class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>{T('Tap a ribbon to see how to earn it.')}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: '8px' }}>
          {allRibbons().map((rb) => {
            const got = (app.profile.ribbons ?? []).includes(rb.id);
            // playtest round 2 (#13): a tap says how to earn it (title= never shows on a phone), and ribbons from a
            // pack the player does not have are marked instead of looking like plain "???"
            const pack = ribbonPack(rb.id);
            const locked = !!pack && !s.enabledPacks.includes(pack.id);
            return (
              <button
                type="button"
                key={rb.id}
                title={inDialect(ribbonDesc(rb, app.lang))}
                aria-label={got ? `${inDialect(ribbonName(rb, app.lang))}: ${inDialect(ribbonDesc(rb, app.lang))}` : inDialect(ribbonDesc(rb, app.lang))}
                onClick={() => app.toast(got ? `${inDialect(ribbonName(rb, app.lang))}: ${inDialect(ribbonDesc(rb, app.lang))}` : locked ? `${inDialect(ribbonDesc(rb, app.lang))} (${T('{pack} pack', { pack: packTitle(pack!, app.lang) })})` : inDialect(ribbonDesc(rb, app.lang)))}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', padding: '8px 4px 6px', borderRadius: '12px', background: 'var(--surface)', border: 0, color: 'inherit', font: 'inherit', cursor: 'pointer', opacity: got ? 1 : locked ? 0.45 : 0.7, textAlign: 'center', minWidth: 0, minHeight: '44px' }}
              >
                <RibbonIcon id={rb.id} size={44} locked={!got} />
                <span class="muted" style={{ fontSize: 'calc(11px * var(--fs, 1))', fontWeight: 700, lineHeight: 1.2, color: got ? 'var(--text-soft)' : undefined, overflowWrap: 'anywhere' }}>
                  {got ? inDialect(ribbonName(rb, app.lang)) : locked ? T('Pack') : '???'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      {openId && <PersonSheet app={app} personId={openId} onClose={() => setOpenId(null)} />}
      {torchOpen && <TorchSheet app={app} onClose={() => setTorchOpen(false)} />}
    </div>
  );
}

function PersonSheet({ app, personId, onClose }: { app: AppApi; personId: string; onClose: () => void }) {
  // playtest round 6 (#26): ending a relationship asks first, with what it costs
  const [ending, setEnding] = useState<string | null>(null);
  const s = app.game!;
  const person = s.people[personId];
  const rel = s.player.relations.find((r) => r.personId === personId);
  if (!person || !rel) return null;
  const loan = person.siblingBusiness?.lenderId === s.player.id ? person.siblingBusiness : undefined;
  const options = interactionsFor(s, personId);
  const left = INTERACTIONS_PER_PERSON - usesWith(s, personId);
  const age = ageOf(s, person);
  const trainingJob = person.npcPlan?.jobId
    ? allJobs(s.enabledPacks).find((job) => job.id === person.npcPlan?.jobId)
    : undefined;
  const trainingTitle = trainingJob && person.npcPlan?.level !== undefined
    ? titleFor(trainingJob, person.npcPlan.level, app.lang)
    : undefined;
  const question = ending && options.some((o) => o.id === ending && !o.disabled) ? endingQuestion(s, personId, ending) : null;
  const run = (id: string) => {
    setEnding(null);
    let line: string | null = null;
    app.act((g) => {
      line = interact(g, personId, id);
    });
    if (line) app.toast(line);
  };
  return (
    <Modal labelledby="person-name" onClose={onClose} tapOutside>
      <div class="row">
        <Avatar id={person.id + person.firstName} gender={person.gender} age={age} size={64} label={person.firstName} tone={skinTone(s, person)} {...portraitProps(s, person)} frame="selected" />
        <div class="grow">
          <h2 id="person-name" class="title-l" style={{ fontSize: 'calc(22px * var(--fs, 1))' }}>
            {person.firstName} {person.lastName}
          </h2>
          <div class="muted">
            {kinLabel(rel, person, s.player, app.lang)} · {age}
            {person.jobTitle && age >= 18 ? ` · ${person.jobTitle}` : ''}
          </div>
        </div>
        <button type="button" class="btn small ghost" onClick={onClose} aria-label={T('Close')}>
          ✕
        </button>
      </div>
      <div class="stat">
        <div class="stat-head">
          <span>{T('Closeness')}</span>
          <span class="num">{rel.closeness}</span>
        </div>
        <div class="bar">
          <div style={{ width: `${rel.closeness}%`, background: 'var(--stat-looks)' }} />
        </div>
      </div>
      {/* nothing to do with an ex: no count of interactions left (playtest round 6, #45); in prison each closed
          button says why instead (round 7, S4-12) */}
      {options.length > 0 && s.player.jailYears === 0 && <div class="eyebrow">{left > 0 ? Tn(left, '{n} interaction left with {name} this year', '{n} interactions left with {name} this year', { name: capsName(person.firstName, app.lang) }) : T('See {name} again next year', { name: capsName(person.firstName, app.lang) })}</div>}
      {loan && (
        <section class="card tight" aria-label={loan.inheritedFrom ? T('Family loan you inherited') : T('Repair shop loan')}>
          <div class="eyebrow">{loan.inheritedFrom ? T('Family loan you inherited') : T('Repair shop loan')}</div>
          <div>
            {loan.inheritedFrom
              ? T('{name} lent {amount} in {year}. The claim came to you in {year2}.', { name: s.people[loan.inheritedFrom]?.firstName ?? '', amount: fmtMoney(loan.principal, s.player.countryId, app.lang), year: loan.startedYear, year2: loan.inheritedYear ?? '' })
              : T('You lent {amount} in {year}.', { amount: fmtMoney(loan.principal, s.player.countryId, app.lang), year: loan.startedYear })}
          </div>
          {loan.remaining > 0 ? (
            <>
              <strong>{T('Still owed to you: {amount}', { amount: fmtMoney(loan.remaining, s.player.countryId, app.lang) })}</strong>
              {/* V2.1 (P2): what was really paid back, apart from the planned instalment below (an estimate) */}
              {loan.principal > loan.remaining && (
                <div class="item-sub">
                  {T('Paid back so far: {amount}', { amount: fmtMoney(loan.principal - loan.remaining, s.player.countryId, app.lang) })}
                  {loan.lastPaymentYear !== undefined && loan.lastOutcome
                    ? ` · ${loan.lastOutcome === 'paid' ? T('last paid in {year}', { year: loan.lastPaymentYear }) : loan.lastOutcome === 'short' ? T('only part paid in {year}', { year: loan.lastPaymentYear }) : T('nothing paid in {year}', { year: loan.lastPaymentYear })}`
                    : ''}
                </div>
              )}
              <div class="item-sub">
                {loan.fromWages
                  ? T('Planned, on extended terms: {amount} a year from wages', { amount: fmtMoney(shopInstalment(loan), s.player.countryId, app.lang) })
                  : T('Planned instalment: up to {amount} a year, when the shop can pay', { amount: fmtMoney(shopInstalment(loan), s.player.countryId, app.lang) })}
              </div>
              <div class="item-sub">{loan.state === 'failed' ? T('The repair shop closed.') : loan.state === 'growing' ? T('The repair shop expanded.') : T('The repair shop is open.')}</div>
            </>
          ) : <strong>{T('The loan was repaid in full.')}</strong>}
        </section>
      )}
      {!loan && person.familyLoan?.decision === 'refused' && (
        <section class="card tight" aria-label={T('The shop loan')}>
          <div class="eyebrow">{T('The shop loan')}</div>
          <div>
            {person.familyLoan.byId === s.player.id
              ? T('You turned down the shop loan in {year}.', { year: person.familyLoan.year })
              : T('{name} turned down the shop loan in {year}.', { name: person.familyLoan.byName, year: person.familyLoan.year })}
          </div>
          {person.familyLoan.heirChoice === 'help' && <div class="item-sub">{T('You helped out with a gift.')}</div>}
          {person.familyLoan.heirChoice === 'distance' && <div class="item-sub">{T('You kept your distance.')}</div>}
        </section>
      )}
      {person.familyLoan?.heirOutcome && person.familyLoan.heirId === s.player.id && (
        <section class="card tight" aria-label={T('Family story card')} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div class="eyebrow">{T('Family story card')}</div>
          <FamilyStoryShareButton app={app} surface="family" primary={false} />
        </section>
      )}
      {person.npcPlan && (
        <section class="card tight" aria-label={T('Occupational training')} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div class="eyebrow">{T('Occupational training')}</div>
          {person.npcPlan.completedYear !== undefined ? (
            <>
              <div class="item-sub">{trainingCompletionLine(person.npcPlan, person.npcPlan.completedYear, trainingTitle)}</div>
              {person.npcPlan.helped && <div class="chip accent" role="status">{T('Practiced with support from someone close.')}</div>}
            </>
          ) : (
            <>
              <div class="item-sub">{T('Training since {year} · {progress} of {required} steps', { year: person.npcPlan.startedYear, progress: person.npcPlan.progress, required: person.npcPlan.required })}</div>
              <div class="bar" role="meter" aria-label={T('Training progress for {name}', { name: person.firstName })} aria-valuenow={person.npcPlan.progress} aria-valuemin={0} aria-valuemax={person.npcPlan.required}>
                <div style={{ width: `${Math.min(100, Math.max(0, (person.npcPlan.progress / Math.max(1, person.npcPlan.required)) * 100))}%`, background: 'var(--text-accent)' }} />
              </div>
              {canHelpNpcPlan(s, personId) && !person.npcPlan.helped && (
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    let helped = false;
                    app.act((g) => { helped = helpNpcPlan(g, personId); });
                    if (helped) app.toast(T('You prepared together.'));
                  }}
                >
                  {T('Practice together')}
                </button>
              )}
              {person.npcPlan.helped && <div class="chip accent" role="status">{T('Practiced with support from someone close.')}</div>}
            </>
          )}
        </section>
      )}
      {question && <ConfirmEnd {...question} onYes={() => run(ending!)} onNo={() => setEnding(null)} />}
      {/* hidden, not removed, while the question is open: the focus goes back to the button that asked it */}
      <div class="list" style={{ gap: '8px', ...(question ? { display: 'none' } : {}) }}>
        {options.map((o) => (
          <button type="button" class="choice" key={o.id} disabled={o.disabled} onClick={() => (ENDINGS.has(o.id) ? setEnding(o.id) : run(o.id))}>
            <span>{o.label}</span>
            {o.reason && <span class="chip">{o.reason}</span>}
            {(o.id === 'divorce' || o.id === 'breakup' || o.id === 'argue') && <span class="chip bad">{T('Risky')}</span>}
            {o.id === 'gift' && <Icon name="bag" size={18} />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** "Pass the torch": from 65, hand the family to an adult child or grandchild and play on as them. */
function TorchCard({ app, onOpen }: { app: AppApi; onOpen: () => void }) {
  const s = app.game!;
  const options = torchHeirs(s);
  const p = s.player;
  const why = p.jailYears > 0 ? T('Not from a prison cell.') : options.length === 0 ? T('You need an adult child or grandchild to take over.') : null;
  return (
    <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div class="row" style={{ gap: '10px' }}>
        <div class="icon-box" style={{ width: '36px', height: '36px', flex: 'none' }}>
          <Icon name="family" size={20} />
        </div>
        <h2 class="title-l">{T('Pass the torch')}</h2>
      </div>
      <p class="muted" style={{ margin: 0, lineHeight: 1.45 }}>
        {T('Retire from the story and continue as an adult child or grandchild. You stay in their life as family, and they inherit the rest when you are gone.')}
      </p>
      {why ? (
        <div class="banner">{why}</div>
      ) : (
        <button type="button" class="btn primary" disabled={!canPassTorch(s)} onClick={onOpen}>
          {T('Choose your heir ({n} eligible)', { n: options.length })}
        </button>
      )}
    </section>
  );
}

/** What passing the torch means, in one line. The home is named only when it really goes to the heir (round 5, #16). */
export function torchWords(s: GameState, heir: Person): string {
  const st = estateSettlement(s, heir.id);
  const home = st?.homeTo === 'heir';
  const ways = st?.ways ?? 1;
  // with brothers and sisters the half that is given now is shared out, not one heir's (playtest round 9)
  if (ways > 1)
    return T(
      home
        ? "Your life as {me} ends here, at {age}. {name} gets the home and the heirlooms. Half your savings is shared between {n} heirs, and the home counts towards your heir's share. What is left after that stays with you until you die."
        : 'Your life as {me} ends here, at {age}. {name} gets the heirlooms, and half your savings is shared between {n} heirs. What is left after that stays with you until you die.',
      { me: s.player.firstName, age: playerAge(s), name: heir.firstName, n: ways },
    );
  return T(
    home
      ? 'Your life as {me} ends here, at {age}. {name} gets the home, the heirlooms and half your savings; the rest stays with you until you die.'
      : 'Your life as {me} ends here, at {age}. {name} gets the heirlooms and half your savings; the rest stays with you until you die.',
    { me: s.player.firstName, age: playerAge(s), name: heir.firstName },
  );
}

function TorchSheet({ app, onClose }: { app: AppApi; onClose: () => void }) {
  const s = app.game!;
  const [picked, setPicked] = useState<string | null>(null);
  const options = torchHeirs(s);
  const chosen = options.find((o) => o.person.id === picked);
  const confirm = () => {
    if (!chosen) return;
    track('pass_torch', { age: playerAge(s), gen: s.dynasty.generation, grandchild: chosen.kind === 'grandchild' });
    onClose();
    app.act((g) => passTorch(g, chosen.person.id));
  };
  return (
    <Modal labelledby="torch-title" onClose={onClose} tapOutside>
      <div class="row between">
        <h2 id="torch-title" class="title-l" style={{ fontSize: 'calc(22px * var(--fs, 1))' }}>
          {T('Who carries on?')}
        </h2>
        <button type="button" class="btn small ghost" onClick={onClose} aria-label={T('Close')}>
          ✕
        </button>
      </div>
      <div class="heir-list">
        {options.map(({ person, kind }) => (
          <HeirCardView key={person.id} v={torchView(s, person, kind)} s={s} lang={app.lang} selected={picked === person.id} onPick={() => setPicked(person.id)} />
        ))}
      </div>
      {chosen && (
        <p class="muted" style={{ margin: 0, lineHeight: 1.45 }}>
          {torchWords(s, chosen.person)}
        </p>
      )}
      {/* econ v2: the same settlement the heir will get (engine/estate.ts), before the hand-over is final */}
      {chosen && (() => {
        const st = estateSettlement(s, chosen.person.id);
        return st ? <EstateBreakdown st={st} loan={s.player.home.loan} countryId={s.player.countryId} lang={app.lang} /> : null;
      })()}
      {chosen && torchDebt(s) > 0 && (
        <div class="banner">
          {T('You owe {debt}. The debt goes to {name} with the family.', { debt: fmtMoney(torchDebt(s), s.player.countryId, app.lang), name: chosen.person.firstName })}
        </div>
      )}
      <button type="button" class="btn primary" disabled={!chosen} onClick={confirm} style={{ minHeight: '58px' }}>
        {chosen ? T('Hand over to {name}', { name: chosen.person.firstName }) : T('Pick someone first')}
      </button>
    </Modal>
  );
}
