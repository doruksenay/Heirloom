import type { Ctx, EventDef, ForSale } from '../types';
import type { GameState, Lang } from '../../engine/types';
import { ageOf, fmtMoney } from '../../engine/context';
import { localizeEn } from '../../i18n/dialect';
import { dat, gen } from '../../i18n/tr-grammar';
import { hhPerson, type Household } from '../../engine/households';
import {
  BUYOUT_YEARS,
  FIRE_SALE,
  buyOut,
  buyoutPrice,
  callParts,
  closeShop,
  coverCall,
  declineOffer,
  duePartnership,
  earlierDecision,
  heldPartnership,
  joinCapital,
  nextTrade,
  openPartnership,
  partnerCanBuy,
  partnerCanPay,
  partnerCapital,
  partnerOffer,
  partnershipHousehold,
  partnershipsOf,
  partnershipsOnYear,
  payCall,
  playerShare,
  ptOfferId,
  sellShare,
  type Partnership,
  type PartnershipNews,
  type Trade,
} from '../../engine/partnership';
import { decisionLine, familyWord } from './households';

/**
 * A shop with an old family friend's child (engine/partnership.ts runs the books): the offer (base.pt_offer, second
 * generation on), the capital call after a loss (base.pt_call), the friend leaving or gone (base.pt_out), the yearly
 * line in the life log and the words the album and the Bank sheet use. Both languages; everything reads the save.
 */

const tt = (lang: Lang, countryId: string, en: string, tr: string) => (lang === 'tr' ? tr : localizeEn(en, countryId));

export function tradeWord(lang: Lang, t: Trade): string {
  if (lang === 'tr') return t === 'repair' ? 'tamirhane' : t === 'bakery' ? 'fırın' : 'kafe';
  return t === 'repair' ? 'repair shop' : t === 'bakery' ? 'bakery' : 'café';
}
const cap = (x: string) => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1);

/** "The repair shop with Kuzey" / "Kuzey ile ortak tamirhane". */
export function shopName(s: GameState, pt: Partnership, lang: Lang): string {
  const t = tradeWord(lang, pt.trade);
  if (pt.solo) return tt(lang, s.player.countryId, `The ${t} (now the family's alone)`, `${cap(t)} (artık yalnız ailenin)`);
  return tt(lang, s.player.countryId, `The ${t} with ${pt.partnerName}`, `${pt.partnerName} ile ortak ${t}`);
}

// ---------------------------------------------------------------- the yearly line

function newsLine(c: Ctx, n: PartnershipNews): { text: string; tone?: 'good' | 'bad' } | undefined {
  const pt = n.pt;
  const name = shopName(c.s, pt, c.lang);
  const fam = partnershipHousehold(c.s, pt);
  const famName = fam ? fam.name : '';
  const f = (x: number) => c.h.fmt(x);
  switch (n.k) {
    case 'year': {
      const e = n.e!;
      const sh = e.share;
      if (e.result < 0)
        return { text: c.t(`${name}: a loss of ${f(-e.result)} this year; the till covered it.`, `${name}: bu yıl ${f(-e.result)} zarar; kasa karşıladı.`), tone: 'bad' };
      if (!e.toPlayer && !e.toPartner) return { text: c.t(`${name}: a profit of ${f(e.result)}, kept in the till to rebuild the reserve.`, `${name}: ${f(e.result)} kâr; yedeği tamamlamak için kasada kaldı.`) };
      // part of the profit first refills the reserve after a bad year
      const kept = e.result - e.toPlayer - e.toPartner;
      const rest = kept > 0 ? c.t(` ${f(kept)} went back into the reserve.`, ` ${f(kept)} yedeğe ayrıldı.`) : '';
      if (pt.solo) return { text: c.t(`${name}: a profit of ${f(e.result)}; ${f(e.toPlayer)} paid out to you.`, `${name}: ${f(e.result)} kâr; sana ${f(e.toPlayer)} ödendi.`) + rest, tone: 'good' };
      return {
        text:
          c.t(
            `${name}: a profit of ${f(e.result)}. Your ${sh}% share: ${f(e.toPlayer)}; ${pt.partnerName}'s ${100 - sh}%: ${f(e.toPartner)}.`,
            `${name}: ${f(e.result)} kâr. Senin payın (%${sh}): ${f(e.toPlayer)}; ${gen(pt.partnerName)} payı (%${100 - sh}): ${f(e.toPartner)}.`,
          ) + rest,
        tone: 'good',
      };
    }
    case 'call':
      return { text: c.t(`${name}: a loss of ${f(-(n.e?.result ?? 0))} emptied the till.`, `${name}: ${f(-(n.e?.result ?? 0))} zarar kasayı boşalttı.`), tone: 'bad' };
    case 'successor':
      return { text: c.t(`${name}: ${n.n} of the ${famName} family runs the shop now.`, `${name}: dükkânı artık ${famName} ailesinden ${n.n} çeviriyor.`) };
    case 'boIn':
      return { text: c.t(`The ${famName} family paid ${f(n.amt ?? 0)} of the price of your share.`, `${famName} ailesi pay bedelinden ${f(n.amt ?? 0)} ödedi.`), tone: 'good' };
    case 'boOut':
      return { text: c.t(`You paid the ${famName} family ${f(n.amt ?? 0)} towards their share.`, `${famName} ailesine pay bedelinden ${f(n.amt ?? 0)} ödedin.`) };
    case 'boLate':
      return { text: c.t(`The ${famName} family could not pay this year's ${f(n.amt ?? 0)} towards your share.`, `${famName} ailesi bu yılki ${f(n.amt ?? 0)} pay taksidini ödeyemedi.`), tone: 'bad' };
    default:
      return undefined;
  }
}

/** content/base/households.ts householdsYear: the partnerships' year after the households', one log line each. */
export function partnershipsYear(c: Ctx): void {
  for (const n of partnershipsOnYear(c.s)) {
    const l = newsLine(c, n);
    if (l) c.h.log(l.text, l.tone);
  }
}

// ---------------------------------------------------------------- the offer

const offerHh = (c: Ctx) => (c.vars.hh ? c.s.households?.list.find((h) => h.id === c.vars.hh) : undefined);
const offerKid = (c: Ctx) => (c.vars.kid ? hhPerson(c.s, String(c.vars.kid)) : undefined);
const offerShare = (c: Ctx, minor: boolean) => {
  const hh = offerHh(c);
  return hh ? playerShare({ playerPut: joinCapital(c.s, minor), partnerPut: partnerCapital(c.s, hh) }) : 50;
};
/** The offer is still the one shown (a changed save cannot open a second shop). */
const offerLive = (c: Ctx) => {
  const o = partnerOffer(c.s);
  return o && o.hh.id === c.vars.hh && o.kid.id === c.vars.kid ? o : undefined;
};

function offerText(c: Ctx): string {
  const hh = offerHh(c);
  const kid = offerKid(c);
  if (!hh || !kid) return '';
  const trade = tradeWord(c.lang, (c.vars.trade as Trade) ?? 'repair');
  const back = earlierDecision(c.s, hh);
  const past = back !== undefined ? hh.decisions[back] : undefined;
  const theirs = partnerCapital(c.s, hh);
  const mine = joinCapital(c.s, false);
  const sh = offerShare(c, false);
  return [
    c.t(`${kid.firstName} of ${familyWord('en', hh)} (${ageOf(c.s, kid)}) is at your door.`, `${hh.name} ailesinden ${kid.firstName} (${ageOf(c.s, kid)}) kapında.`),
    past
      ? c.t(`Your families go back a long way: in ${past.y}, ${decisionLine(c.s, hh, past, 'en')}`, `Aileleriniz eskiden tanışır: ${past.y} yılında ${decisionLine(c.s, hh, past, 'tr')}`)
      : c.t(`Your families have known each other since ${hh.tie.y}.`, `Aileleriniz ${hh.tie.y} yılından beri tanışır.`),
    c.t(
      `"I want to open a ${trade}, and I'll run it myself. I'm putting in ${c.h.fmt(theirs)}. Put in ${c.h.fmt(mine)} and you own ${sh}% of it."`,
      `“Bir ${trade} açmak istiyorum, işin başında ben duracağım. Ben ${c.h.fmt(theirs)} koyuyorum. Sen ${c.h.fmt(mine)} koyarsan dükkânda %${sh} payın olur.”`,
    ),
    c.t(
      `The shop keeps a fifth of its starting capital in the till as a reserve; anything above it is paid out by share every year. If a loss empties the till, both of you refill it by share. Nobody loses more than they put in.`,
      `Kasada başlangıç sermayesinin beşte biri yedek kalır; üstü her yıl paya göre bölünür. Zarar kasayı boşaltırsa ikiniz payınız kadar koyarsınız. Kimse koyduğundan fazlasını kaybetmez.`,
    ),
    c.t(`In the bank: ${c.h.fmt(c.p.money)}.`, `Bankada: ${c.h.fmt(c.p.money)}.`),
  ].join(' ');
}

export const partnershipOffer: EventDef = {
  id: 'base.pt_offer',
  category: 'business',
  scheduled: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => !!partnerOffer(c.s),
  setup: (c) => {
    const o = partnerOffer(c.s);
    c.vars.hh = o?.hh.id ?? '';
    c.vars.kid = o?.kid.id ?? '';
    c.vars.trade = nextTrade(c.s);
  },
  title: (c) => c.t('A shop, together', 'Ortak bir dükkân'),
  text: offerText,
  choices: [
    {
      id: 'join',
      label: (c) => c.t(`Put in ${c.h.fmt(joinCapital(c.s, false))} (${offerShare(c, false)}%)`, `${c.h.fmt(joinCapital(c.s, false))} koy (%${offerShare(c, false)})`),
      requires: (c) => c.p.money >= joinCapital(c.s, false),
      requiresLabel: 'Not enough money',
      resolve: (c) => joinShop(c, false),
      tone: 'good',
    },
    {
      id: 'minor',
      label: (c) => c.t(`Put in ${c.h.fmt(joinCapital(c.s, true))} (${offerShare(c, true)}%)`, `${c.h.fmt(joinCapital(c.s, true))} koy (%${offerShare(c, true)})`),
      requires: (c) => c.p.money >= joinCapital(c.s, true),
      requiresLabel: 'Not enough money',
      resolve: (c) => joinShop(c, true),
    },
    {
      id: 'no',
      label: (c) => c.t('Wish them luck, stay out', 'Başarı dile, katılma'),
      resolve: (c) => {
        const o = offerLive(c);
        c.h.flag('pt_offered');
        if (!o) return '';
        declineOffer(c.s, o.hh, o.kid, ptOfferId(c.s, o.hh, o.kid));
        o.hh.bond = Math.max(0, o.hh.bond - 4);
        return c.t(`You wished ${o.kid.firstName} luck and stayed out of it.`, `${dat(o.kid.firstName)} başarılar diledin ve işe girmedin.`);
      },
    },
  ],
};

function joinShop(c: Ctx, minor: boolean): string {
  const o = offerLive(c);
  c.h.flag('pt_offered');
  if (!o || c.p.money < joinCapital(c.s, minor)) return '';
  const pt = openPartnership(c.s, o.hh, o.kid, minor, ptOfferId(c.s, o.hh, o.kid));
  o.hh.bond = Math.min(100, o.hh.bond + 8);
  // the friend becomes someone the player knows (as the heir's old matter does)
  const b = c.s.households!;
  if (b.people[o.kid.id] && !c.s.people[o.kid.id]) {
    c.s.people[o.kid.id] = o.kid;
    delete b.people[o.kid.id];
  }
  if (!c.p.relations.some((r) => r.personId === o.kid.id)) c.p.relations.push({ personId: o.kid.id, kind: 'friend', closeness: Math.max(30, Math.min(90, o.hh.bond)), sinceYear: c.s.year });
  const sh = playerShare(pt);
  return c.t(
    `You put ${c.h.fmt(pt.playerPut)} into the ${tradeWord('en', pt.trade)}; ${o.kid.firstName} put in ${c.h.fmt(pt.partnerPut)} and runs it. You own ${sh}%, ${o.kid.firstName} ${100 - sh}%.`,
    `${cap(tradeWord('tr', pt.trade))} için ${c.h.fmt(pt.playerPut)} koydun; ${o.kid.firstName} ${c.h.fmt(pt.partnerPut)} koydu ve işi o yürütüyor. Payın %${sh}, ${gen(o.kid.firstName)} %${100 - sh}.`,
  );
}

// ---------------------------------------------------------------- the capital call

const duePt = (c: Ctx) => (c.vars.pt ? partnershipsOf(c.s).find((p) => p.id === c.vars.pt) : undefined);
const dueIs = (kind: 'call' | 'out') => (c: Ctx) => {
  const pt = duePt(c);
  return pt && pt.state === 'open' && pt.due?.kind === kind && pt.holderId === c.p.id ? pt : undefined;
};
const callPt = dueIs('call');
const outPt = dueIs('out');

/** What closing the shop would bring the player now. */
function closeMine(pt: Partnership): number {
  const left = Math.max(0, Math.round(pt.fittings * FIRE_SALE) + pt.till);
  return Math.round((left * playerShare(pt)) / 100);
}

/** The family's share of a shop run with another family, sold the only way that pays at once: the shop closes. No RNG. */
export function partnershipForSale(c: Ctx): ForSale | undefined {
  const pt = heldPartnership(c.s);
  const value = pt ? closeMine(pt) : 0;
  if (!pt || value <= 0) return undefined;
  return {
    what: pt.solo ? ['the shop (it closes)', 'dükkânı (kapanır)'] : ['your share of the shared shop (it closes)', 'ortak dükkândaki payını (dükkân kapanır)'],
    value,
    sell: (x) => closeShop(x.s, pt).mine,
  };
}

function callText(c: Ctx): string {
  const pt = callPt(c);
  if (!pt) return '';
  const { need, mine, theirs } = callParts(pt);
  const sh = playerShare(pt);
  // the year the till ran out: a hand-over since then adds a line with no result of its own (S2-02)
  const lost = pt.book.find((e) => e.y === pt.due?.y) ?? [...pt.book].reverse().find((e) => e.result < 0);
  const loss = c.h.fmt(Math.max(0, -(lost?.result ?? 0)));
  const till = c.h.fmt(-pt.till);
  const hh = partnershipHousehold(c.s, pt);
  const name = shopName(c.s, pt, c.lang);
  return [
    !lost || lost.result >= 0
      ? c.t(`${name}: the till is ${till} overdrawn.`, `${name}: kasa ${till} ekside.`)
      : pt.due?.y === c.s.year
        ? c.t(`${name} lost ${loss} this year and the till is ${till} overdrawn.`, `${name} bu yıl ${loss} zarar etti; kasa ${till} ekside.`)
        : c.t(`${name} lost ${loss} in ${pt.due?.y} and the till is still ${till} overdrawn.`, `${name} ${pt.due?.y} yılında ${loss} zarar etti; kasa hâlâ ${till} ekside.`),
    pt.solo
      ? c.t(`Bringing it back to the reserve takes ${c.h.fmt(need)}, and the shop is yours alone.`, `Kasayı yedeğe getirmek ${c.h.fmt(need)} istiyor ve dükkân yalnız senin.`)
      : c.t(
          `Bringing it back to the reserve takes ${c.h.fmt(need)}: your ${sh}% is ${c.h.fmt(mine)}, ${pt.partnerName}'s ${100 - sh}% is ${c.h.fmt(theirs)}.`,
          `Kasayı yedeğe getirmek ${c.h.fmt(need)} istiyor: senin payın (%${sh}) ${c.h.fmt(mine)}, ${gen(pt.partnerName)} payı (%${100 - sh}) ${c.h.fmt(theirs)}.`,
        ),
    !pt.solo && !partnerCanPay(c.s, pt) && hh
      ? c.t(`${familyWord('en', hh)} is short this year: ${pt.partnerName} cannot put in their part.`, `${hh.name} ailesi bu yıl darda: ${pt.partnerName} kendi payını koyamıyor.`)
      : '',
    c.t(`In the bank: ${c.h.fmt(c.p.money)}.`, `Bankada: ${c.h.fmt(c.p.money)}.`),
  ]
    .filter(Boolean)
    .join(' ');
}

export const partnershipCall: EventDef = {
  id: 'base.pt_call',
  category: 'business',
  scheduled: true,
  noRewind: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => duePartnership(c.s)?.due?.kind === 'call',
  setup: (c) => {
    c.vars.pt = duePartnership(c.s)?.id ?? '';
  },
  title: (c) => c.t('The till is empty', 'Kasa boşaldı'),
  text: callText,
  choices: [
    {
      id: 'pay',
      label: (c) => c.t(`Both put in by share (you ${c.h.fmt(callParts(callPt(c)!).mine)})`, `İkiniz payınız kadar koyun (sen ${c.h.fmt(callParts(callPt(c)!).mine)})`),
      hidden: (c) => !callPt(c) || !partnerCanPay(c.s, callPt(c)!),
      requires: (c) => !!callPt(c) && c.p.money >= callParts(callPt(c)!).mine,
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const pt = callPt(c);
        if (!pt || !partnerCanPay(c.s, pt)) return '';
        const { mine, theirs } = callParts(pt);
        payCall(c.s, pt);
        return c.t(`You put in ${c.h.fmt(mine)} and ${pt.partnerName} ${c.h.fmt(theirs)}. The shop opened again on Monday.`, `Sen ${c.h.fmt(mine)}, ${pt.partnerName} ${c.h.fmt(theirs)} koydu. Dükkân pazartesi yeniden açıldı.`);
      },
    },
    {
      id: 'cover',
      label: (c) => {
        const pt = callPt(c);
        const need = pt ? callParts(pt).need : 0;
        return pt?.solo ? c.t(`Refill the till (${c.h.fmt(need)})`, `Kasayı doldur (${c.h.fmt(need)})`) : c.t(`Put in all ${c.h.fmt(need)} yourself`, `${c.h.fmt(need)} tamamını sen koy`);
      },
      requires: (c) => !!callPt(c) && c.p.money >= callParts(callPt(c)!).need,
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const pt = callPt(c);
        if (!pt) return '';
        const before = playerShare(pt);
        const need = callParts(pt).need;
        coverCall(c.s, pt);
        if (pt.solo) return c.t(`You put ${c.h.fmt(need)} into the till.`, `Kasaya ${c.h.fmt(need)} koydun.`);
        if (playerShare(pt) === before)
          return c.t(
            `You put in all ${c.h.fmt(need)}. Your share stays at ${before}%: ${pt.partnerName} runs the shop, and that work counts too.`,
            `${c.h.fmt(need)} tamamını sen koydun. Payın %${before} olarak kaldı: dükkânı ${pt.partnerName} yürütüyor ve bu emek de sayılıyor.`,
          );
        return c.t(
          `You put in all ${c.h.fmt(need)}. Your share grew from ${before}% to ${playerShare(pt)}%; ${pt.partnerName}'s shrank.`,
          `${c.h.fmt(need)} tamamını sen koydun. Payın %${before} iken %${playerShare(pt)} oldu; ${gen(pt.partnerName)} payı küçüldü.`,
        );
      },
    },
    {
      id: 'sell',
      label: (c) => {
        const pt = callPt(c);
        return pt ? c.t(`Sell them your share (${c.h.fmt(buyoutPrice(pt, playerShare(pt)))} over ${BUYOUT_YEARS} years)`, `Payını onlara sat (${BUYOUT_YEARS} yılda ${c.h.fmt(buyoutPrice(pt, playerShare(pt)))})`) : '';
      },
      hidden: (c) => !callPt(c) || !partnerCanBuy(c.s, callPt(c)!),
      resolve: (c) => {
        const pt = callPt(c);
        if (!pt || !partnerCanBuy(c.s, pt)) return '';
        const price = sellShare(c.s, pt);
        return c.t(
          `${pt.partnerName}'s family refilled the till and bought your share for ${c.h.fmt(price)}, to be paid over ${BUYOUT_YEARS} years.`,
          `${gen(pt.partnerName)} ailesi kasayı doldurdu ve payını ${c.h.fmt(price)} karşılığında satın aldı; ${BUYOUT_YEARS} yılda ödenecek.`,
        );
      },
    },
    {
      id: 'close',
      label: (c) => {
        const pt = callPt(c);
        return c.t(`Close the shop (you get ${c.h.fmt(pt ? closeMine(pt) : 0)})`, `Dükkânı kapat (sana ${c.h.fmt(pt ? closeMine(pt) : 0)} kalır)`);
      },
      resolve: (c) => closeLine(c, callPt(c)),
      tone: 'bad',
    },
  ],
};

function closeLine(c: Ctx, pt: Partnership | undefined): string {
  if (!pt) return '';
  const put = pt.playerPut;
  const { mine, theirs } = closeShop(c.s, pt);
  if (pt.solo || !theirs)
    return c.t(`The ${tradeWord('en', pt.trade)} closed. The fittings went for half their worth; ${c.h.fmt(mine)} came back to you of the ${c.h.fmt(put)} you put in.`, `${cap(tradeWord('tr', pt.trade))} kapandı. Demirbaş yarı fiyatına satıldı; koyduğun ${c.h.fmt(put)} paranın ${c.h.fmt(mine)} kadarı sana döndü.`);
  return c.t(
    `The ${tradeWord('en', pt.trade)} closed. The fittings went for half their worth: ${c.h.fmt(mine)} came back to you (you had put in ${c.h.fmt(put)}), ${c.h.fmt(theirs)} to ${pt.partnerName}.`,
    `${cap(tradeWord('tr', pt.trade))} kapandı. Demirbaş yarı fiyatına satıldı: sana ${c.h.fmt(mine)} döndü (koyduğun ${c.h.fmt(put)}), ${dat(pt.partnerName)} ${c.h.fmt(theirs)}.`,
  );
}

// ---------------------------------------------------------------- the friend leaves

function outText(c: Ctx): string {
  const pt = outPt(c);
  if (!pt || pt.due?.kind !== 'out') return '';
  const hh = partnershipHousehold(c.s, pt);
  const sh = playerShare(pt);
  const price = buyoutPrice(pt, 100 - sh);
  const why = pt.due.why;
  const fam = hh ? hh.name : '';
  return [
    why === 'gone'
      ? c.t(`${pt.partnerName} has died, and nobody in the ${fam} family can take over the shop.`, `${pt.partnerName} hayatını kaybetti ve ${fam} ailesinde dükkânı devralacak kimse yok.`)
      : why === 'broke'
        ? c.t(`The ${fam} family has fallen on hard times: ${pt.partnerName} needs their money out of the shop.`, `${fam} ailesi zor günlerden geçiyor: ${pt.partnerName} parasını dükkândan çekmek zorunda.`)
        : c.t(`${pt.partnerName} wants to move on and leave the shop.`, `${pt.partnerName} başka bir yola girmek, dükkândan ayrılmak istiyor.`),
    c.t(
      `Their ${100 - sh}% can be yours for its book value less a fifth: ${c.h.fmt(price)}, paid over ${BUYOUT_YEARS} years. Or the shop closes: the fittings sell for half, the till is split by share, and you get ${c.h.fmt(closeMine(pt))}.`,
      `Onların %${100 - sh} payı, defter değerinin beşte bir eksiğine senin olabilir: ${c.h.fmt(price)}, ${BUYOUT_YEARS} yılda ödenir. Ya da dükkân kapanır: demirbaş yarı fiyatına satılır, kasa paya göre bölünür ve sana ${c.h.fmt(closeMine(pt))} kalır.`,
    ),
    c.t(`In the bank: ${c.h.fmt(c.p.money)}.`, `Bankada: ${c.h.fmt(c.p.money)}.`),
  ].join(' ');
}

export const partnershipOut: EventDef = {
  id: 'base.pt_out',
  category: 'business',
  scheduled: true,
  noRewind: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => duePartnership(c.s)?.due?.kind === 'out',
  setup: (c) => {
    c.vars.pt = duePartnership(c.s)?.id ?? '';
  },
  title: (c) => {
    const pt = outPt(c);
    return pt ? c.t(`${pt.partnerName} is leaving the shop`, `${pt.partnerName} dükkândan ayrılıyor`) : '';
  },
  text: outText,
  choices: [
    {
      id: 'buyout',
      label: (c) => {
        const pt = outPt(c);
        return pt ? c.t(`Buy their share (${c.h.fmt(buyoutPrice(pt, 100 - playerShare(pt)))})`, `Paylarını satın al (${c.h.fmt(buyoutPrice(pt, 100 - playerShare(pt)))})`) : '';
      },
      requires: (c) => {
        const pt = outPt(c);
        return !!pt && c.p.money >= Math.ceil(buyoutPrice(pt, 100 - playerShare(pt)) / BUYOUT_YEARS);
      },
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const pt = outPt(c);
        if (!pt) return '';
        const name = pt.partnerName;
        const price = buyOut(c.s, pt);
        return c.t(
          `You bought ${name}'s share for ${c.h.fmt(price)}, the first instalment today. The ${tradeWord('en', pt.trade)} is your family's alone now.`,
          `${gen(name)} payını ${c.h.fmt(price)} karşılığında aldın; ilk taksit bugün ödendi. ${cap(tradeWord('tr', pt.trade))} artık yalnız ailenin.`,
        );
      },
      tone: 'good',
    },
    {
      id: 'close',
      label: (c) => {
        const pt = outPt(c);
        return c.t(`Close the shop (you get ${c.h.fmt(pt ? closeMine(pt) : 0)})`, `Dükkânı kapat (sana ${c.h.fmt(pt ? closeMine(pt) : 0)} kalır)`);
      },
      resolve: (c) => closeLine(c, outPt(c)),
    },
  ],
};

// ---------------------------------------------------------------- hooks and words

/** Base pack schedule, after the households: a waiting decision of the shop first, then the offer. Free slot only. */
export function partnershipSchedule(c: Ctx, current: string | null): string | null {
  if (current || c.p.jailYears > 0 || c.s.daily || c.s.dead) return current;
  const pt = duePartnership(c.s);
  if (pt?.due?.kind === 'call') return partnershipCall.id;
  if (pt?.due?.kind === 'out') return partnershipOut.id;
  if (partnerOffer(c.s)) return partnershipOffer.id;
  return null;
}

/** The shops the album shows on a household's card (open ones first). */
export const householdShops = (s: GameState, hh: Household): Partnership[] =>
  partnershipsOf(s)
    .filter((pt) => pt.hhId === hh.id)
    .sort((a, z) => (a.state === 'open' ? 0 : 1) - (z.state === 'open' ? 0 : 1) || z.since - a.since);

export const money = (s: GameState, lang: Lang) => (x: number) => fmtMoney(x, s.player.countryId, lang);
