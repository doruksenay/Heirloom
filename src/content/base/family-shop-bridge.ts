import type { Ctx, EventDef } from '../types';
import { familyMemory } from '../../engine/family-memory';
import { TERMS_EVENT, bridgedOffer, canJoin, type BridgedOffer } from '../../engine/family-shop-bridge';
import { declineOffer, offerPreview, openPartnership, playerShare } from '../../engine/partnership';
import { dat, gen } from '../../i18n/tr-grammar';
import { memorySentence, memoryState } from './family-memory';
import { tradeWord } from './partnership';

/**
 * The written terms of a memory meeting (base.hh_memory → "ask for the terms in writing") as the shop's real offer
 * (engine/family-shop-bridge.ts). The family side says who and why; the numbers are offerPreview's, and only signing
 * opens the shop (openPartnership, with the same offer id the neighbour's offer uses). Stepping back moves no money.
 */

const cap = (x: string) => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1);

/** The offer this card shows, if it is still the one on the table (a changed save, a second tap or a reload: none). */
function live(c: Ctx): BridgedOffer | undefined {
  const o = bridgedOffer(c.s);
  return o && o.id === c.vars.offer ? o : undefined;
}

/** The family's memory and the player's own tie, said apart: what the families carry is not what the two of you are. */
function trustLines(c: Ctx, o: BridgedOffer): string {
  const m = familyMemory(c.s, o.hh, o.kid.id);
  const fam = c.t(`What your families carry: ${memoryState(c.s, m, 'en')}.`, `Ailelerin taşıdığı: ${memoryState(c.s, m, 'tr')}.`);
  const k = o.kid.firstName;
  const cl = m.personal?.closeness;
  const own =
    cl === undefined
      ? c.t(`You and ${k} hardly know each other yet.`, `${k} ile henüz pek tanışmıyorsunuz.`)
      : cl >= 60
        ? c.t(`You and ${k} trust each other.`, `${k} ile birbirinize güveniyorsunuz.`)
        : cl >= 35
          ? c.t(`You and ${k} are getting to know each other.`, `${k} ile yeni yeni tanışıyorsunuz.`)
          : c.t(`You and ${k} keep your distance.`, `${k} ile aranız mesafeli.`);
  return `${fam} ${own}`;
}

function termsText(c: Ctx): string {
  const o = live(c);
  if (!o) return '';
  const p = offerPreview(c.s, o.hh, o.kid, o.trade);
  const f = (x: number) => c.h.fmt(x);
  const k = o.kid.firstName;
  const tr = tradeWord('tr', o.trade);
  const en = tradeWord('en', o.trade);
  // the meeting said the old story a moment ago; written terms that come back a year later say it again
  const said = o.hh.decisions[o.termsIndex]?.y === c.s.year;
  return [
    said ? '' : memorySentence(c.s, o.hh, o.memory, c.lang),
    trustLines(c, o),
    c.t(`${k} brought the draft for the ${en}, written down as you asked:`, `${k}, ${tr} için taslağı istediğin gibi yazıp getirdi:`),
    c.t(
      `${k} runs the shop and puts in ${f(p.theirs)}. You put in ${f(p.join.mine)} for ${p.join.share}%, or ${f(p.minor.mine)} for ${p.minor.share}%.`,
      `Dükkânı ${k} çevirir ve ${f(p.theirs)} koyar. Sen ${f(p.join.mine)} koyarsan payın %${p.join.share}, ${f(p.minor.mine)} koyarsan %${p.minor.share} olur.`,
    ),
    c.t(
      `A fifth of the starting capital stays in the till as a reserve (${f(p.reserve)} if you put in the full amount); anything above it is paid out by share every year. If a loss empties the till, both refill it by share. Nobody loses more than they put in.`,
      `Başlangıç sermayesinin beşte biri kasada yedek kalır (tam koyarsan ${f(p.reserve)}); üstü her yıl paya göre bölünür. Zarar kasayı boşaltırsa ikiniz payınız kadar koyarsınız. Kimse koyduğundan fazlasını kaybetmez.`,
    ),
    c.t(`Nothing is signed yet. In the bank: ${f(c.p.money)}.`, `Henüz hiçbir şey imzalanmadı. Bankada: ${f(c.p.money)}.`),
  ]
    .filter(Boolean)
    .join(' ');
}

function sign(c: Ctx, minor: boolean): string {
  const o = live(c);
  if (!o || !canJoin(c.s, minor)) return '';
  c.h.flag('pt_offered');
  const pt = openPartnership(c.s, o.hh, o.kid, minor, o.id, { trade: o.trade, from: o.termsIndex });
  // the families' bond (reputation) and the two people's own trust move apart
  o.hh.bond = Math.min(100, o.hh.bond + 6);
  const rel = c.p.relations.find((r) => r.personId === o.kid.id);
  if (rel) rel.closeness = Math.min(100, rel.closeness + 8);
  const sh = playerShare(pt);
  const k = o.kid.firstName;
  return c.t(
    `You signed. You put ${c.h.fmt(pt.playerPut)} into the ${tradeWord('en', pt.trade)}; ${k} put in ${c.h.fmt(pt.partnerPut)} and runs it. You own ${sh}%, ${k} ${100 - sh}%.`,
    `İmzaladınız. ${cap(tradeWord('tr', pt.trade))} için ${c.h.fmt(pt.playerPut)} koydun; ${k} ${c.h.fmt(pt.partnerPut)} koydu ve işi o yürütüyor. Payın %${sh}, ${gen(k)} %${100 - sh}.`,
  );
}

export const familyShopTerms: EventDef = {
  id: TERMS_EVENT,
  category: 'business',
  scheduled: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => !!bridgedOffer(c.s),
  setup: (c) => {
    const o = bridgedOffer(c.s);
    c.vars.offer = o?.id ?? '';
    c.vars.hh = o?.hh.id ?? '';
    c.vars.kid = o?.kid.id ?? '';
  },
  title: (c) => c.t('The terms, in writing', 'Yazılı şartlar'),
  text: termsText,
  choices: [
    {
      id: 'join',
      label: (c) => {
        const o = live(c);
        const p = o ? offerPreview(c.s, o.hh, o.kid, o.trade) : undefined;
        return p ? c.t(`Sign: put in ${c.h.fmt(p.join.mine)} (${p.join.share}%)`, `İmzala: ${c.h.fmt(p.join.mine)} koy (%${p.join.share})`) : '';
      },
      requires: (c) => canJoin(c.s, false),
      requiresLabel: 'Not enough money',
      resolve: (c) => sign(c, false),
      tone: 'good',
    },
    {
      id: 'minor',
      label: (c) => {
        const o = live(c);
        const p = o ? offerPreview(c.s, o.hh, o.kid, o.trade) : undefined;
        return p ? c.t(`Sign for less: put in ${c.h.fmt(p.minor.mine)} (${p.minor.share}%)`, `Daha az koy: ${c.h.fmt(p.minor.mine)} (%${p.minor.share})`) : '';
      },
      requires: (c) => canJoin(c.s, true),
      requiresLabel: 'Not enough money',
      resolve: (c) => sign(c, true),
    },
    {
      id: 'no',
      label: (c) => c.t('Thank them, do not sign', 'Teşekkür et, imzalama'),
      resolve: (c) => {
        const o = live(c);
        if (!o) return '';
        c.h.flag('pt_offered');
        declineOffer(c.s, o.hh, o.kid, o.id, o.termsIndex);
        o.hh.bond = Math.max(0, o.hh.bond - 2);
        return c.t(`You thanked ${o.kid.firstName} for the draft and did not sign. No money changed hands.`, `${dat(o.kid.firstName)} taslak için teşekkür ettin ve imzalamadın. Hiç para el değiştirmedi.`);
      },
    },
  ],
};

/** Base pack schedule: written terms left waiting (a reload, a closed app) come back the next free slot, once. */
export function bridgeSchedule(c: Ctx, current: string | null): string | null {
  if (current || c.p.jailYears > 0 || c.s.daily || c.s.dead) return current;
  return bridgedOffer(c.s) ? familyShopTerms.id : null;
}
