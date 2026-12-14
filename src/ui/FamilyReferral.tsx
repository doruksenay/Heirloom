import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppApi } from './app-state';
import { familyReferralView, actOnFamilyReferral, markFamilyReferralSeen, type FamilyReferralAction } from '../engine/family-referral';
import { uniYearLabel } from '../engine/degree';
import { T } from '../i18n/ui';
import type { TradeJobId } from '../engine/types';

type Prompt = 'offer' | 'qualified';

function hasExternalModal(own: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return false;
  return Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'))
    .some((dialog) => dialog !== own && !own?.contains(dialog));
}

/** A sibling's offer is announced in an accessible sheet, with a compact way back to it. */
export function FamilyReferral({ app, blocked = false }: { app: AppApi; blocked?: boolean }) {
  const s = app.game!;
  const view = familyReferralView(s);
  const [openPrompt, setOpenPrompt] = useState<Prompt | null>(null);
  const [armed, setArmed] = useState(false);
  const [retryAutoOpen, setRetryAutoOpen] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const laterRef = useRef<HTMLButtonElement>(null);
  const reopenRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!blocked && view?.prompt && !openPrompt && !hasExternalModal(dialogRef.current)) {
      setOpenPrompt(view.prompt);
      app.act(markFamilyReferralSeen);
    }
  }, [blocked, view?.prompt, openPrompt, retryAutoOpen]);

  useEffect(() => {
    if (blocked || !view?.prompt || openPrompt || !hasExternalModal(dialogRef.current) || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      if (!hasExternalModal(dialogRef.current)) {
        observer.disconnect();
        setRetryAutoOpen((n) => n + 1);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] });
    return () => observer.disconnect();
  }, [blocked, view?.prompt, openPrompt]);

  useEffect(() => {
    if (!openPrompt) return;
    setArmed(false);
    laterRef.current?.focus();
    const timer = window.setTimeout(() => setArmed(true), 450);
    return () => window.clearTimeout(timer);
  }, [openPrompt]);

  if (!view || s.daily || s.dead) return null;
  const sponsor = s.people[view.sponsorId];
  if (!sponsor) return null;
  const isQualified = view.stage === 'studying' && view.actions.some((action) => action.id === 'join');
  const prompt = openPrompt ?? (view.stage === 'offered' ? 'offer' : 'qualified');
  const externallyBlocked = blocked || hasExternalModal(dialogRef.current);
  const restoreFocus = () => {
    requestAnimationFrame(() => {
      const otherDialog = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'))
        .find((dialog) => dialog !== dialogRef.current && !dialogRef.current?.contains(dialog));
      const target = otherDialog?.querySelector<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]');
      (target ?? (reopenRef.current?.disabled ? document.querySelector<HTMLElement>('.age-pill, .age-disc') : reopenRef.current))?.focus();
    });
  };
  const close = () => {
    setOpenPrompt(null);
    setArmed(false);
    restoreFocus();
  };
  const choose = (id: FamilyReferralAction) => {
    if (!armed || externallyBlocked) return;
    setOpenPrompt(null);
    setArmed(false);
    app.act((g) => { actOnFamilyReferral(g, id); });
    restoreFocus();
  };
  const reopen = () => {
    if (externallyBlocked) return;
    setOpenPrompt(view.stage === 'offered' ? 'offer' : 'qualified');
  };

  if (view.stage === 'office' || view.stage === 'lawyer' || view.stage === 'apprentice') {
    return (
      <div class="chip-row" role="status">
        <span class="chip accent">
          {view.stage === 'office'
            ? T('You are working with {name} at the law office.', { name: sponsor.firstName })
            : view.stage === 'lawyer'
              ? T('You joined {name}’s law practice.', { name: sponsor.firstName })
              : T('You started paid work as a {job} with {name}.', { job: view.jobTitle ?? T('starter job'), name: sponsor.firstName })}
        </span>
      </div>
    );
  }

  const body = view.stage === 'offered'
    ? view.tradeJobId ? tradeOfferBody(view.tradeJobId) : T('We need a hand at the office. You can start with me tomorrow. If you study law, we can talk about you joining as a lawyer after you graduate.')
    : isQualified
      ? T('You finished your law degree. {name} has invited you to join the practice.', { name: sponsor.firstName })
      : s.player.school === 'university'
        ? T('You are studying law · {year}. After graduation, you can discuss joining {name}’s practice.', { year: uniYearLabel(s.player, app.lang), name: sponsor.firstName })
        : T('You are working toward a law degree. You will need to graduate before joining {name}’s practice.', { name: sponsor.firstName });

  const visibleActions = view.stage === 'offered'
    ? view.actions
    : view.actions.filter((action) => action.id === 'join' || action.id === 'decline');

  return (
    <>
      <div class="row between card tight" style={{ gap: '8px' }}>
        <div class="grow">
          <div class="eyebrow">{view.tradeJobId ? T('From your family: {name}', { name: sponsor.firstName }) : T('Sibling: {name}', { name: sponsor.firstName })}</div>
          <div class="item-title">{view.stage === 'offered' ? T('{name} has an offer for you', { name: sponsor.firstName }) : T('Your law school plan with {name}', { name: sponsor.firstName })}</div>
          {view.stage === 'studying' && <div class="item-sub">{body}</div>}
        </div>
        <button ref={reopenRef} type="button" class="btn small" disabled={externallyBlocked} onClick={reopen}>
          {view.stage === 'offered' ? T('Read the offer') : T('Review the next step')}
        </button>
      </div>

      {openPrompt && !externallyBlocked && (
        <div class="sheet-backdrop" onClick={(event) => event.target === event.currentTarget && close()}>
          <div
            ref={dialogRef}
            class="sheet family-referral-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="family-referral-dialog-title"
            onKeyDown={(event: JSX.TargetedKeyboardEvent<HTMLDivElement>) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                close();
                return;
              }
              if (event.key !== 'Tab') return;
              const buttons = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []);
              if (!buttons.length) return;
              if (event.shiftKey && document.activeElement === buttons[0]) {
                event.preventDefault();
                buttons[buttons.length - 1].focus();
              } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
                event.preventDefault();
                buttons[0].focus();
              }
            }}
          >
            <div class="eyebrow">{view.tradeJobId ? T('From your family: {name}', { name: sponsor.firstName }) : T('Sibling: {name}', { name: sponsor.firstName })}</div>
            <h2 id="family-referral-dialog-title" class="title-l">
              {prompt === 'offer'
                ? T('{name} has an offer for you', { name: sponsor.firstName })
                : isQualified
                  ? T('{name} has a place for you', { name: sponsor.firstName })
                  : T('Your next step with {name}', { name: sponsor.firstName })}
            </h2>
            <p style={{ margin: 0, color: 'var(--text-soft)', lineHeight: 1.5 }}>{body}</p>
            <div class="list" style={{ gap: '8px' }}>
              {visibleActions.map((action) => {
                const copy = referralChoice(action.id, sponsor.firstName, view.jobTitle);
                const reasonId = `family-referral-reason-${action.id}`;
                return (
                  <button
                    type="button"
                    class="choice"
                    key={action.id}
                    disabled={!armed || !!action.reason}
                    aria-describedby={action.reason ? reasonId : undefined}
                    onClick={() => choose(action.id)}
                  >
                    <span class="grow" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '3px' }}>
                      <span>{copy.label}</span>
                      <span class="item-sub">{copy.detail}</span>
                    </span>
                    {action.reason && <span class="chip" id={reasonId}>{action.reason}</span>}
                  </button>
                );
              })}
            </div>
            <button ref={laterRef} type="button" class="btn ghost" onClick={close}>{T('Look at it later')}</button>
          </div>
        </div>
      )}
    </>
  );
}

function tradeOfferBody(jobId: TradeJobId): string {
  switch (jobId) {
    case 'mechanic':
      return T('I know a garage looking for help. It is paid work, and you can get started right away. Interested?');
    case 'baker':
      return T('I know a bakery looking for help. It is paid work, and you can get started right away. Interested?');
    case 'hairdresser':
      return T('I know a salon looking for an assistant. It is paid work, and you can start right away. Interested?');
  }
}

function referralChoice(id: FamilyReferralAction, name: string, jobTitle?: string) {
  switch (id) {
    case 'office':
      return { label: T('Take the office support job'), detail: T('Start earning now and work alongside {name}.', { name }) };
    case 'study':
      return { label: T('Study law first'), detail: T('Complete a law degree before joining {name}’s practice.', { name }) };
    case 'join':
      return { label: T('Join {name}’s law practice', { name }), detail: T('Work with {name} as a lawyer after graduating in law.', { name }) };
    case 'decline':
      return { label: T('Decline the offer'), detail: T('Keep looking for a path that suits you.') };
    case 'apprentice':
      return { label: T('Take the paid position'), detail: T('Take a paid {job} position working alongside {name}.', { job: jobTitle ?? T('starter job'), name }) };
  }
}
