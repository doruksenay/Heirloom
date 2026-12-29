import { useState } from 'preact/hooks';
import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { ageOf, fmtMoney } from '../engine/context';
import { livingMembers, type Household } from '../engine/households';
import { albumHouseholds, bandWord, decisionLine, entryLine, householdLabel, originLine } from '../content/base/households';
import { heirJobTitle } from '../engine/game';
import { householdShops } from '../content/base/partnership';
import { PartnershipBooks } from './Partnership';
import { albumMemoryLine } from '../content/base/family-memory';

/**
 * Family album: the households around the family (living NPC households, engine/households.ts). Each card shows how
 * the family stands (a band, never a sum), who lives there, what they owe, the decisions the player's family made
 * about them with the earlier decision each one came from, and the household's own history.
 */
export function HouseholdsSection({ app }: { app: AppApi }) {
  const s = app.game!;
  const list = albumHouseholds(s).filter((hh) => !hh.archived || hh.decisions.length > 0);
  if (!list.length) return null;
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} aria-label={T('Families around you')}>
      <h2 class="title-l">{T('Families around you')}</h2>
      <div class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>{T('They live their own lives, year by year. What your family decides about them is remembered.')}</div>
      <div class="list">
        {list.map((hh) => (
          <HouseholdCard app={app} hh={hh} key={hh.id} />
        ))}
      </div>
    </section>
  );
}

/** How many people of a family show before the "Show {n} more people" button; it always hides three or more. */
export const shownPeople = (n: number): number => (n <= 8 ? n : 6);

function HouseholdCard({ app, hh }: { app: AppApi; hh: Household }) {
  const s = app.game!;
  const lang = app.lang;
  const [open, setOpen] = useState(false);
  const [everyone, setEveryone] = useState(false);
  const money = (n: number) => fmtMoney(n, s.player.countryId, lang);
  const people = livingMembers(s, hh).sort((a, z) => a.birthYear - z.birthYear);
  // playtest round 6 (#48): sixty relatives were one paragraph; a long family starts folded
  const shown = shownPeople(people.length);
  const moreText = everyone ? T('Show fewer people') : T('Show {n} more people', { n: people.length - shown });
  // and seven buttons in a row were called "Their story": a screen reader hears whose (families can share a surname)
  const whose = `${T('The {name} family', { name: hh.name })}, ${householdLabel(s, hh, lang)}`;
  const storyText = open ? T('Hide their story') : T('Their story');
  const cl = hh.claim;
  const history = [...hh.log].reverse();
  // the family's memory of them: source and outcome, read from the decisions (reading never changes the save)
  const memory = albumMemoryLine(s, hh, lang);
  return (
    <div class="card tight" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div class="row between" style={{ gap: '8px' }}>
        <div class="item-title">{T('The {name} family', { name: hh.name })}</div>
        <span class={`chip${hh.band === 'struggling' ? ' bad' : hh.band === 'comfortable' ? ' accent' : ''}`}>{hh.archived ? T('Nobody left') : bandWord(lang, hh.band)}</span>
      </div>
      <span class="item-sub">{householdLabel(s, hh, lang)}{hh.far && !hh.archived ? ` · ${T('Far away: news every few years')}` : ''}</span>
      {people.length > 0 && (
        <ul class="hh-people item-sub">
          {(everyone ? people : people.slice(0, shown)).map((q) => {
            const job = q.jobId ? heirJobTitle(s, q) : undefined;
            return (
              <li key={q.id}>
                <b>{q.firstName}</b> {ageOf(s, q)}{job ? ` · ${job}` : ''}
              </li>
            );
          })}
        </ul>
      )}
      {people.length > shown && (
        <button type="button" class="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setEveryone(!everyone)} aria-expanded={everyone} aria-label={`${moreText}: ${whose}`}>
          {moreText}
        </button>
      )}
      {cl?.state === 'open' && cl.lenderId === s.player.id && (
        <strong>{T('Owes you {amount} · {inst} a year when they can', { amount: money(cl.remaining), inst: money(cl.instalment) })}</strong>
      )}
      {householdShops(s, hh).map((pt) => (
        <PartnershipBooks app={app} pt={pt} key={pt.id} />
      ))}
      {hh.decisions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div class="eyebrow">{T('What your family decided')}</div>
          {hh.decisions.map((d, i) => {
            const from = originLine(s, hh, d, lang);
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column' }}>
                <span>
                  <strong class="num">{d.y}</strong> · {decisionLine(s, hh, d, lang)}
                </span>
                {from && <span class="item-sub">↳ {from}</span>}
              </div>
            );
          })}
        </div>
      )}
      {memory && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div class="eyebrow">{T('What the families remember')}</div>
          <span class="item-sub">{memory}</span>
        </div>
      )}
      {history.length > 0 && (
        <>
          <button type="button" class="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${storyText}: ${whose}`}>
            {storyText}
          </button>
          {open && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {history.map((e, i) => (
                <span class="item-sub" key={i}>
                  <span class="num">{e.y}</span> · {entryLine(s, hh, e, lang)}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
