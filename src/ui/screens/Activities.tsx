import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { trackActivity } from '../playlog';
import { activitiesFor, packPanels } from '../../content/registry';
import { educationPanel } from '../../content/base/job-board';
import { activityLimit, activityUsesLeft, allowedInJail, deadEndKey, doActivity, grantBonusActions, hasPlus, playerAge } from '../../engine/game';
import { goalDef, goalLabel } from '../../engine/goals';
import { AD_REWARDS } from '../../platform/ads';
import { makeCtx } from '../../engine/context';
import type { ActivityGroup, PackPanel } from '../../content/types';
import { Icon } from '../icons';
import { T } from '../../i18n/ui';
import { Tip } from '../Tip';
import type { Txt } from '../../content/types';
import { WEB_PUBLIC } from '../../platform/channel';
import { fmtShort } from '../money';
import { applyCareerAction, careerProgressView, requestCareerPromotion } from '../../engine/career-progress';

const GROUPS: ActivityGroup[] = ['Mind & Body', 'School', 'Love', 'Family', 'Campus', 'Career', 'Business', 'Fame', 'Money', 'Street', 'Pets', 'After dark'];

/** Remembered while the app is open, so switching tabs keeps the player's place. */
let lastGroup: ActivityGroup | null = null;

export function Activities({ app }: { app: AppApi }) {
  const s = app.game!;
  const age = playerAge(s);
  const left = activityUsesLeft(s);
  // availability is evaluated on a throwaway copy so checks never mutate the save
  const probe = makeCtx(JSON.parse(JSON.stringify(s)));
  const acts = activitiesFor(s.enabledPacks).filter(
    (a) => age >= a.minAge && (a.maxAge === undefined || age <= a.maxAge) && !(a.hideWhenUnavailable && a.available && !a.available(probe)) && !(a.onlyWhere && !a.onlyWhere(probe)),
  );

  const txt = (x: Txt | undefined) => (typeof x === 'function' ? x(probe) : (x ?? ''));

  // friend playtest (2026-12-10): every activity used to jump to the Life screen, so doing three things meant opening
  // Activities three times. Now a plain result shows here and the player stays; only an activity that opens an event
  // with choices (or ends the life) goes to the Life screen, where the event sheet lives.
  const [result, setResult] = useState<{ text: string; change: [string, number][] } | null>(null);
  const run = (id: string) => {
    let leave = false;
    let text = '';
    let change: [string, number][] = [];
    app.act((g) => {
      const before = { money: g.player.money, ...g.player.stats } as Record<string, number>;
      const logLen = g.player.log.length;
      trackActivity(g, id);
      doActivity(g, id);
      leave = !!g.pending || !!g.dead;
      text = g.player.log.length > logLen ? g.player.log[g.player.log.length - 1].text : '';
      const after = { money: g.player.money, ...g.player.stats } as Record<string, number>;
      change = Object.keys(before).map((k) => [k, after[k] - before[k]] as [string, number]).filter(([, d]) => d !== 0);
    });
    if (leave) {
      app.go('life');
      return;
    }
    if (text) setResult({ text, change });
  };

  return (
    <div class="screen">
      <div class="section-head">
        <h1 class="title-xl">{T('Activities')}</h1>
        <span class="chip accent num">
          {T('{n}/{max} this year', { n: left, max: activityLimit(s) })}
        </span>
      </div>
      {result && (
        <div class="card tight act-result" role="status" aria-live="polite">
          <span class="grow">{result.text}</span>
          {result.change.length > 0 && (
            <div class="chip-row">
              {result.change.map(([k, d]) => (
                <span key={k} class={`chip ${d < 0 ? 'bad' : 'accent'}`}>
                  {k === 'money' ? T('Bank') : T(k[0].toUpperCase() + k.slice(1))} {d > 0 ? '+' : '−'}
                  {k === 'money' ? fmtShort(Math.abs(d), s.player.countryId, app.lang) : Math.abs(d)}
                </span>
              ))}
            </div>
          )}
          <button type="button" class="btn small ghost" aria-label={T('Close')} onClick={() => setResult(null)}>
            ✕
          </button>
        </div>
      )}
      <Tip app={app} id="goals" icon="bolt">
        {T('You get a few activities each year. Every life also has 3 goals; each one you finish adds legacy points to your family.')}
      </Tip>
      <CareerProgressPanel app={app} />
      {(s.player.goals ?? []).length > 0 && (
        <section class="card tight" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} aria-label={T('Life goals')}>
          <div class="eyebrow">{T("This life's goals")}</div>
          {(s.player.goals ?? []).map((g) => (
            <div class="row" key={g.id} style={{ gap: '10px' }}>
              <span class={`chip ${g.done ? 'accent' : ''}`} aria-hidden="true" style={{ width: '26px', textAlign: 'center', padding: '4px 0' }}>
                {g.done ? '✓' : '·'}
              </span>
              <span style={g.done ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}>{goalDef(g.id) ? goalLabel(goalDef(g.id)!, s.lang, s) : g.id}</span>
            </div>
          ))}
        </section>
      )}
      {s.player.jailYears > 0 && <div class="banner">{T('You are in prison. Most activities are off-limits.')}</div>}
      <GroupedList
        panels={[educationPanel(s), ...packPanels(s)].filter((x): x is NonNullable<typeof x> => !!x)}
        groups={GROUPS.map((g) => ({
          group: g,
          rows: acts
            .filter((a) => a.group === g)
            .map((a) => {
              const usedUp = (s.player.actionsThisYear[a.id] ?? 0) >= (a.perYear ?? 1) || !!s.player.actionsThisYear[deadEndKey(a.id)];
              const jailed = s.player.jailYears > 0 && !allowedInJail(a);
              const ok = (!a.available || a.available(probe)) && !jailed;
              // playtest round 2 (#9): say why something is greyed out
              const why = ok ? undefined : jailed ? T('Not in prison') : a.lockReason ? a.lockReason(probe) : moneyGap(a, probe) ? T('Not enough money') : T('Not right now');
              return { a, usedUp, ok, why };
            }),
        })).filter((x) => x.rows.length > 0)}
        render={({ a, usedUp, ok, why }) => (
          <button type="button" class="item" key={a.id} disabled={!ok || usedUp || left === 0 || !!s.pending} onClick={() => run(a.id)}>
            <div class="grow">
              <div class="item-title">{txt(a.label)}</div>
              <div class="item-sub">{usedUp ? (s.player.actionsThisYear[deadEndKey(a.id)] ? T('Nothing within reach this year') : T('Done for this year')) : why ? `${txt(a.description)} · ${why}` : txt(a.description)}</div>
            </div>
            {a.group === 'After dark' && <span class="chip bad">18+</span>}
          </button>
        )}
      />
      {/* an optional bonus under the list, never a gate above it (review 5 §3.11) */}
      {!WEB_PUBLIC && !s.player.bonusActions && !hasPlus(s) && !s.pending && s.player.jailYears === 0 && (
        <div class="row between muted" style={{ fontSize: 'calc(13px * var(--fs, 1))', gap: '10px', padding: '2px 4px' }}>
          <span class="grow">{T('Bonus: a short ad gives you 2 more activities this year.')}</span>
          <button
            type="button"
            class="btn small ghost"
            onClick={async () => {
              if (await app.watchAd('extra_activities')) {
                app.act((g) => grantBonusActions(g, AD_REWARDS.extra_activities.amount));
                app.toast(T('2 extra activities unlocked for this year.'));
              }
            }}
          >
            <Icon name="bolt" size={14} /> {T('Watch')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Whether money is all that keeps an activity locked: `available` is pure, so ask it again with deep pockets. */
function moneyGap(a: Row['a'], probe: Parameters<NonNullable<Row['a']['available']>>[0]): boolean {
  if (!a.available) return false;
  const p = probe.p;
  const was = p.money;
  try {
    p.money = Number.MAX_SAFE_INTEGER / 4;
    return a.available(probe);
  } finally {
    p.money = was;
  }
}

function CareerProgressPanel({ app }: { app: AppApi }) {
  const s = app.game!;
  const view = careerProgressView(s);
  if (!view) return null;

  const doWorkAction = (id: (typeof view.actions)[number]['id']) => {
    let result = '';
    app.act((g) => {
      const before = g.player.log.length;
      if (applyCareerAction(g, id)) result = g.player.log[before]?.text ?? '';
    });
    if (result) app.toast(result);
  };
  const requestRoute = (id: (typeof view.routes)[number]['id']) => {
    let result = '';
    app.act((g) => {
      const before = g.player.log.length;
      if (requestCareerPromotion(g, id)) result = g.player.log[before]?.text ?? '';
    });
    if (result) app.toast(result);
  };

  return (
    <section class="card tight" aria-label={T('Career progress')} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div>
        <div class="eyebrow">{T('Career progress')}</div>
        <div class="item-sub">{T('Current title: {title}', { title: view.currentTitle })}</div>
        {view.note && <div class="item-sub">{view.note}</div>}
      </div>
      {view.actions.length > 0 && (
        <div class="list" style={{ gap: '8px' }}>
          <div class="eyebrow">{T('Ways to build experience')}</div>
          {view.actions.map((action) => (
            <button type="button" class="choice" key={action.id} disabled={!!action.reason} onClick={() => doWorkAction(action.id)}>
              <span class="grow">{action.label}</span>
              {action.reason && <span class="chip">{action.reason}</span>}
            </button>
          ))}
        </div>
      )}
      {view.routes.length > 0 && (
        <div class="list" style={{ gap: '8px' }}>
          {view.routes.map((route) => (
            <div class="choice" key={`${route.id}:${route.title}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
              <div class="item-title">{T('Next title: {title}', { title: route.title })}</div>
              {route.requirements.map((requirement) => (
                <div key={requirement.label} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div class="row between" style={{ gap: '8px' }}>
                    <span class="item-sub">{requirement.label}</span>
                    <span class="item-sub num">{T('Current {value} · goal {needed}', { value: requirement.value, needed: requirement.needed })}</span>
                  </div>
                  <div class="bar thin" role="meter" aria-label={T('Career requirement: {name}', { name: requirement.label })} aria-valuenow={Math.min(requirement.value, requirement.needed)} aria-valuemin={0} aria-valuemax={requirement.needed}>
                    <div style={{ width: `${Math.min(100, Math.max(0, (requirement.value / Math.max(1, requirement.needed)) * 100))}%`, background: 'var(--text-accent)' }} />
                  </div>
                </div>
              ))}
              {route.reason && <span class="chip" role="status">{route.reason}</span>}
              <button type="button" class="btn small" disabled={!!route.reason} onClick={() => requestRoute(route.id)}>
                {view.routes.length > 1
                  ? T('Choose the {title} path', { title: route.title })
                  : T('Apply for {title}', { title: route.title })}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type Row = { a: ReturnType<typeof activitiesFor>[number]; usedUp: boolean; ok: boolean; why?: string };

/**
 * One activity group at a time, picked from a row of chips, so a long list never becomes a wall.
 * Activities that are locked right now (no partner, wrong job…) fold into a "show" line at the bottom.
 */
function GroupedList({ groups, render, panels = [] }: { groups: { group: ActivityGroup; rows: Row[] }[]; render: (r: Row) => preact.JSX.Element; panels?: PackPanel[] }) {
  const usable = (rows: Row[]) => rows.filter((r) => r.ok).length;
  const fallback = groups.find((g) => usable(g.rows) > 0)?.group ?? groups[0]?.group ?? null;
  // playtest round 2 (#26): the last tab is remembered only while it has something to do; in prison it opened on an
  // empty tab with the prison activities one tap away
  const [picked, setPicked] = useState<ActivityGroup | null>(() => {
    const last = groups.find((g) => g.group === lastGroup);
    return last && usable(last.rows) > 0 ? lastGroup : fallback;
  });
  const [showLocked, setShowLocked] = useState(false);
  const current = groups.find((g) => g.group === picked) ?? groups.find((g) => g.group === fallback);
  if (!current) return null;
  const open = current.rows.filter((r) => r.ok);
  const locked = current.rows.filter((r) => !r.ok);
  const pick = (g: ActivityGroup) => {
    lastGroup = g;
    setPicked(g);
    setShowLocked(false);
  };
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div class="chip-row" role="tablist" aria-label={T('Activities')}>
        {groups.map((g) => (
          <button
            type="button"
            role="tab"
            key={g.group}
            aria-selected={g.group === current.group}
            class={`chip-tab ${g.group === current.group ? 'on' : ''}`}
            onClick={() => pick(g.group)}
          >
            {T(g.group)}
            <span class="num">{usable(g.rows)}</span>
          </button>
        ))}
      </div>
      {panels.filter((x) => x.group === current.group).map((x) => (
        <section class="card tight books" key={x.title} aria-label={x.title}>
          <div class="item-title">{x.title}</div>
          <dl class="books-rows">
            {x.rows.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd class={`num${r.tone ? ` ${r.tone}` : ''}`}>{r.value}</dd>
              </div>
            ))}
          </dl>
          {x.note && <div class="item-sub">{x.note}</div>}
        </section>
      ))}
      <div class="list">{open.map(render)}</div>
      {open.length === 0 && <div class="card tight muted">{T('Nothing to do here right now.')}</div>}
      {locked.length > 0 && (
        <>
          <button type="button" class="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setShowLocked(!showLocked)}>
            {showLocked ? T('Hide locked activities') : T('{n} locked for now', { n: locked.length })}
          </button>
          {showLocked && <div class="list">{locked.map(render)}</div>}
        </>
      )}
    </section>
  );
}
