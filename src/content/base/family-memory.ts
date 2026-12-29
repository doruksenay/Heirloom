import type { Ctx, EventDef } from '../types';
import type { GameState, Lang, Person } from '../../engine/types';
import { ageOf, fmtMoney } from '../../engine/context';
import { heirJobTitle } from '../../engine/game';
import { localizeEn } from '../../i18n/dialect';
import { abl, dat, gen, wth } from '../../i18n/tr-grammar';
import { decide, hhPerson, type DecisionKind, type Household } from '../../engine/households';
import { MEMORY_KINDS, familyMemory, firstImpression, ideaOf, isKinHousehold, isSelf, counterpartTie, memoryMeeting, type FamilyMemory, type Idea, type MeetingKind } from '../../engine/family-memory';
import { elderWords, householdMeet, meetAlbumWords } from './family-meet';
import { bandWord } from './households';
import { FAMILY_SHOP_BRIDGE, TERMS_EVENT, termsOffer } from '../../engine/family-shop-bridge';

/**
 * Families remember each other, the player's side (engine/family-memory.ts reads the memory): years after the hand-over
 * the child of a family an ancestor helped, turned down or lent to comes with an idea of their own, and the old story
 * shows in one sentence. The player can ask for written terms, talk the past over or step back politely. Nothing here
 * moves money or shares: a deal, if there ever is one, belongs to the shop (pilot/shop-succession), which reads the
 * answer from the household's decisions. The words below never say a deal was made.
 */

const tt = (lang: Lang, countryId: string, en: string, tr: string) => (lang === 'tr' ? tr : localizeEn(en, countryId));

const IDEA_WORDS: Record<Idea, [string, string]> = {
  bakery: ['a bakery', 'bir fırın'],
  repair: ['a repair shop', 'bir tamirhane'],
  cafe: ['a café', 'bir kafe'],
  grocer: ['a greengrocer', 'bir manav'],
};

/** "your mother Nur" / "annen Nur", "your grandfather Ali" / "deden Ali", or the name alone. */
function ancestorWord(s: GameState, lang: Lang, byId: string, byName: string): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const rel = s.player.relations.find((r) => r.personId === byId);
  const q = s.people[byId];
  const f = q?.gender === 'female';
  if (rel?.kind === 'mother' || rel?.kind === 'father') return t(`your ${f ? 'mother' : 'father'} ${byName}`, `${f ? 'annen' : 'baban'} ${byName}`);
  if (rel?.kind === 'grandparent') return t(`your ${f ? 'grandmother' : 'grandfather'} ${byName}`, `${f ? (rel.side === 'mother' ? 'anneannen' : 'babaannen') : 'deden'} ${byName}`);
  return byName;
}

/**
 * The old story in one short sentence, from the memory (amounts are the decision's and the claim's own numbers, so they
 * match the ledger). A household with no known story reads neutral (older saves, or nothing ever happened).
 */
export function memorySentence(s: GameState, hh: Household, m: FamilyMemory, lang: Lang): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const money = (x: number) => fmtMoney(x, s.player.countryId, lang);
  const src = m.source;
  if (!src || !src.withName || src.amt === undefined) {
    const by = hh.tie?.byName;
    return by
      ? t(`Your family has known them since ${by}'s time; there is no old account between you.`, `Ailen onları ${by} zamanından tanıyor; aranızda bilinen eski bir hesap yok.`)
      : t('Your families know each other; there is no old account between you.', 'Aileleriniz birbirini tanıyor; aranızda bilinen eski bir hesap yok.');
  }
  const who = ancestorWord(s, lang, src.byId, src.byName);
  const w = src.withName;
  const a = money(src.amt);
  if (src.kind === 'refused') return t(`In ${src.y}, ${who} turned down ${w}'s request for ${a}.`, `${src.y} yılında ${who}, ${gen(w)} ${a} borç isteğini geri çevirmişti.`);
  if (src.kind === 'gift') return t(`In ${src.y}, ${who} gave ${w} ${a} in a hard year, as a gift.`, `${src.y} yılında ${who}, zor bir yılda ${dat(w)} karşılıksız ${a} vermişti.`);
  const lent = t(`In ${src.y}, ${who} lent ${w} ${a}`, `${src.y} yılında ${who}, ${dat(w)} ${a} borç vermişti`);
  const l = m.loan;
  switch (m.outcome) {
    case 'repaid':
      return t(`${lent}; it was paid back in full.`, `${lent}; borç kuruşu kuruşuna ödendi.`);
    case 'forgiven':
      return t(`${lent}; the rest was written off.`, `${lent}; kalanı silindi.`);
    case 'paying':
      return l ? t(`${lent}; ${money(l.paid)} has come back so far.`, `${lent}; şimdiye dek ${money(l.paid)} geri döndü.`) : t(`${lent}.`, `${lent}.`);
    case 'default':
      return l
        ? l.paid > 0
          ? t(
              `${lent}; ${money(l.paid)} came back, then the instalments stopped${l.lastPaidY ? ` in ${l.lastPaidY}` : ''}.`,
              `${lent}; ${money(l.paid)} geri döndü, sonra taksitler${l.lastPaidY ? ` ${l.lastPaidY} yılında` : ''} durdu.`,
            )
          : t(`${lent}; not one instalment ever came back.`, `${lent}; tek bir taksit bile geri dönmedi.`)
        : t(`${lent}.`, `${lent}.`);
    default:
      return t(`${lent}.`, `${lent}.`);
  }
}

/** What the old story left in the family, in a word or two. */
function inheritedWord(s: GameState, m: FamilyMemory, lang: Lang): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  return m.inherited === 'grudge'
      ? t('an old hurt', 'eski bir kırgınlık')
      : m.inherited === 'grateful'
        ? t('gratitude', 'minnet')
        : m.inherited === 'unpaid'
          ? t('an unpaid debt', 'ödenmemiş bir borç')
          : t('nothing known', 'bilinen bir şey yok');
}

/** "Mended in 2090 by Hilal" style note, or a short state word (album). */
export function memoryState(s: GameState, m: FamilyMemory, lang: Lang): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const tone = inheritedWord(s, m, lang);
  if (m.repaired && m.last) return t(`${tone}, mended by ${m.last.byName} in ${m.last.y}`, `${tone}; ${m.last.y} yılında ${m.last.byName} onardı`);
  return tone;
}

/** The album's memory line for a household: source and outcome, or undefined when there is no story to tell. */
export function albumMemoryLine(s: GameState, hh: Household, lang: Lang): string | undefined {
  // a story an earlier generation left, with a family that is not the player's own (the album lists the player's own
  // decisions above it already)
  if (isKinHousehold(s, hh)) return undefined;
  const m = familyMemory(s, hh);
  if (!m.source) return undefined;
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const mt = m.meeting;
  const by = mt?.byName ?? '';
  const w = mt?.withName ?? '';
  // the meeting itself mended it (the reminder that turned into a talk, the dinner): one event, so one sentence, and the
  // tone stands without its own "mended by … in …"
  const mending = m.repaired && m.last && mt?.kind === 'meet' && m.last.kind === 'meet' && m.last.y === mt.y && m.last.byName === mt.byName;
  if (mending) {
    const how =
      mt.opt === 'reminder:talk'
        ? t(`In ${mt.y} ${by} talked it over with ${w} and put things right.`, `${mt.y} yılında ${by}, ${wth(w)} konuşup arayı düzeltti.`)
        : meetAlbumWords(lang, s.player.countryId, mt.y, by, w, mt.opt ?? '') + (mt.opt?.startsWith('feud') ? '' : ' ' + t('That thawed the old chill.', 'Aradaki soğukluk da böylece geçti.'));
    return `${memorySentence(s, hh, m, lang)} ${t('What it left:', 'Ailede kalan:')} ${inheritedWord(s, m, lang)}. ${how}`;
  }
  const meet =
    mt && !(mt.kind === 'talk' && m.repaired && m.last?.y === mt.y)
      ? ' ' +
        (mt.kind === 'terms'
          ? t(`In ${mt.y} ${by} asked ${w} for written terms.`, `${mt.y} yılında ${by}, ${abl(w)} yazılı şart istedi.`)
          : mt.kind === 'talk'
            ? t(`In ${mt.y} ${by} talked it over with ${w}.`, `${mt.y} yılında ${by} bunu ${wth(w)} konuştu.`)
            : mt.kind === 'meet'
              ? meetAlbumWords(lang, s.player.countryId, mt.y, by, w, mt.opt ?? '')
              : t(`In ${mt.y} ${by} politely stepped back from ${w}'s idea.`, `${mt.y} yılında ${by}, ${gen(w)} teklifinden nazikçe vazgeçti.`))
      : '';
  return `${memorySentence(s, hh, m, lang)} ${t('What it left:', 'Ailede kalan:')} ${memoryState(s, m, lang)}.${meet}`;
}

// ---------------------------------------------------------------- the meeting

const meetHh = (c: Ctx) => (c.vars.hh ? c.s.households?.list.find((h) => h.id === c.vars.hh) : undefined);
const meetKid = (c: Ctx) => (c.vars.kid ? hhPerson(c.s, String(c.vars.kid)) : undefined);


/** What the player's family did later to mend it, in one short sentence ("you" when it was the current player). */
function mendedWords(c: Ctx, y: number, kind: DecisionKind, byName: string): string {
  const me = byName === c.p.firstName;
  const by = me ? '' : byName;
  switch (kind) {
    case 'extend':
      return me ? c.t(`In ${y} you eased the instalments.`, `${y} yılında taksitleri hafifletmiştin.`) : c.t(`In ${y} ${by} eased the instalments.`, `${y} yılında ${by} taksitleri hafifletmişti.`);
    case 'forgive':
      return me ? c.t(`In ${y} you wrote the rest off.`, `${y} yılında kalanı silmiştin.`) : c.t(`In ${y} ${by} wrote the rest off.`, `${y} yılında ${by} kalanı silmişti.`);
    case 'amends':
      return me ? c.t(`In ${y} you stood by them.`, `${y} yılında onlara destek olmuştun.`) : c.t(`In ${y} ${by} stood by them.`, `${y} yılında ${by} onlara destek olmuştu.`);
    default:
      return me ? c.t(`In ${y} you made peace with them.`, `${y} yılında aranızı düzeltmiştin.`) : c.t(`In ${y} ${by} made peace with them.`, `${y} yılında ${by} araları düzeltmişti.`);
  }
}

function meetText(c: Ctx): string {
  const hh = meetHh(c);
  const kid = meetKid(c);
  if (!hh || !kid) return '';
  const m = familyMemory(c.s, hh, kid.id);
  const src = m.source;
  if (!src) return '';
  const idea = IDEA_WORDS[ideaOf(c.s, hh, src)];
  const job = kid.jobId ? heirJobTitle(c.s, kid) ?? '' : '';
  const parentName = src.withName ?? '';
  const parent = src.withId ? hhPerson(c.s, src.withId) : undefined;
  const pf = parent?.gender === 'female';
  const kf = kid.gender === 'female';
  // Economy V2.1: the one the story was about may come in person (no grown child of theirs)
  const self = isSelf(m, kid.id);
  const grand = counterpartTie(c.s, hh, m, kid.id) === 'grandchild';
  const elder = elderWords(c, pf, grand, kf);
  const childOf = self
    ? kid.firstName
    : grand
      ? c.t(`${parentName}'s grand${kf ? 'daughter' : 'son'} ${kid.firstName}`, `${gen(parentName)} torunu ${kid.firstName}`)
      : c.t(`${parentName}'s ${kf ? 'daughter' : 'son'} ${kid.firstName}`, `${gen(parentName)} ${kf ? 'kızı' : 'oğlu'} ${kid.firstName}`);
  const head = c.t(
    `Now ${childOf} (${ageOf(c.s, kid)}${job ? `, ${job.toLowerCase()}` : ''}) wants to open ${idea[0]} and has come to talk to you. Their household is ${bandWord('en', hh.band).toLowerCase()}.`,
    `Şimdi ${childOf} (${ageOf(c.s, kid)}${job ? `, ${job.toLocaleLowerCase('tr')}` : ''}) ${idea[1]} açmak istiyor ve seninle konuşmaya geldi. Hanenin durumu: ${bandWord('tr', hh.band).toLocaleLowerCase('tr')}.`,
  );
  const mended = m.repaired && m.last ? ' ' + mendedWords(c, m.last.y, m.last.kind, m.last.byName) : '';
  const p = elder.my;
  const quote = self
    ? m.inherited === 'grudge'
      ? m.repaired
        ? c.t(`"I always remembered that, and what you did later too. Shall we write the terms down from the start this time?"`, `“Bunu hep hatırladım; senin sonradan yaptığını da. Bu kez şartları baştan yazalım mı?”`)
        : c.t(`"I always remembered that. Shall we write the terms down from the start this time?"`, `“Bunu hep hatırladım. Bu kez şartları baştan yazalım mı?”`)
      : m.inherited === 'unpaid'
        ? c.t(`"That debt was mine, and I have not forgotten it. Shall we write the terms down from the start this time?"`, `“O borç benimdi; unutmadım. Bu kez şartları baştan yazalım mı?”`)
        : c.t(`"I never forgot that year. Shall we write the terms down from the start this time, so nobody owes anybody?"`, `“O yılı hiç unutmadım. Bu kez şartları baştan yazalım mı, kimse kimseye mahcup olmasın?”`)
    : m.inherited === 'grudge'
      ? m.repaired
        ? c.t(`"${p} always remembered that, and what you did later too. Shall we write the terms down from the start this time?"`, `“${p} bu konuyu hep hatırlardı; senin sonradan yaptığını da. Bu kez şartları baştan yazalım mı?”`)
        : c.t(`"${p} always remembered that. Shall we write the terms down from the start this time?"`, `“${p} bu konuyu hep hatırlardı. Bu kez şartları baştan yazalım mı?”`)
      : m.inherited === 'unpaid'
        ? c.t(
            `"That debt was ${elder.was}, and ${pf ? 'she' : 'he'} always remembered it. I have come under my own name. Shall we write the terms down from the start this time?"`,
            `“O borç ${elder.was}; bunu hep hatırlardı. Ben kendi adımla geldim. Bu kez şartları baştan yazalım mı?”`,
          )
        : c.t(`"${p} never forgot that year. Shall we write the terms down from the start this time, so nobody owes anybody?"`, `“${p} o yılı hiç unutmadı. Bu kez şartları baştan yazalım mı, kimse kimseye mahcup olmasın?”`);
  // the player's own tie to this person, if they have one: their own story, not the parents'
  const pers = m.personal
    ? m.personal.closeness >= 60
      ? c.t(` You and ${kid.firstName} get on well.`, ` ${kid.firstName} ile aranız iyi.`)
      : m.personal.closeness < 35
        ? c.t(` You and ${kid.firstName} have kept your distance.`, ` ${kid.firstName} ile aranız mesafeli.`)
        : ''
    : '';
  const faded = m.faded ? ' ' + c.t('It is an old story now; few still talk about it.', 'Artık eski bir hikâye; pek konuşan kalmadı.') : '';
  return `${memorySentence(c.s, hh, m, c.lang)}${mended}${faded} ${head}${pers} ${quote}`;
}

/**
 * The answer: one decision in the household's book (from = the root), the person becomes known. No money.
 * `bond` (the families) and `closeness` (the two people) are the effect at full weight; an ordinary story weighs less
 * with every generation (GEN_WEIGHTS). Someone the player did not know starts from the family's first impression.
 */
function met(c: Ctx, kind: DecisionKind, bond: number, closeness: number, opt?: string): { hh: Household; kid: Person; m: FamilyMemory } | undefined {
  const hh = meetHh(c);
  const kid = meetKid(c);
  if (!hh || !kid) return undefined;
  const m = familyMemory(c.s, hh, kid.id);
  if (!m.source) return undefined;
  // answered already this year (a double tap): nothing more
  if (hh.decisions.some((d) => d.y === c.s.year && d.byId === c.p.id && MEMORY_KINDS.includes(d.kind))) return undefined;
  decide(c.s, hh, { kind, from: m.source.index, withId: kid.id, withName: kid.firstName, ...(opt !== undefined && { opt }) });
  hh.bond = Math.max(0, Math.min(100, hh.bond + Math.round(bond * m.weight)));
  const b = c.s.households!;
  // the person becomes someone the player knows: the family's story gives the first impression, the meeting their own
  if (closeness > 0) {
    if (b.people[kid.id] && !c.s.people[kid.id]) {
      c.s.people[kid.id] = kid;
      delete b.people[kid.id];
    }
    const own = Math.round(closeness / 5);
    const rel = c.p.relations.find((r) => r.personId === kid.id);
    if (rel) rel.closeness = Math.max(0, Math.min(100, rel.closeness + own));
    else c.p.relations.push({ personId: kid.id, kind: 'friend', closeness: Math.max(5, Math.min(95, firstImpression(m) + own)), sinceYear: c.s.year });
  }
  return { hh, kid, m };
}

export const householdMemory: EventDef = {
  id: 'base.hh_memory',
  category: 'family',
  scheduled: true,
  noRewind: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => memoryMeeting(c.s)?.kind === 'business',
  setup: (c) => {
    const mm = memoryMeeting(c.s);
    c.vars.hh = mm?.hh.id ?? '';
    c.vars.kid = mm?.kid.id ?? '';
  },
  title: (c) => {
    const hh = meetHh(c);
    return hh ? c.t(`An idea from the ${hh.name} family`, `${hh.name} ailesinden bir teklif`) : '';
  },
  text: meetText,
  choices: [
    {
      id: 'terms',
      label: (c) => c.t('Ask for the terms in writing', 'Şartları yazılı iste'),
      resolve: (c) => {
        const r = met(c, 'terms', 5, 45);
        if (!r) return '';
        // the shop bridge (lab, off by default): the written terms are the shop's real offer, opened next
        const draft = termsDraftLine(c, r.hh, r.kid.id);
        if (draft) return draft;
        return c.t(
          `You agreed to put everything on paper first. ${r.kid.firstName} will bring a draft; nothing is signed yet.`,
          `Her şeyi önce kâğıda dökmeye karar verdiniz. ${r.kid.firstName} bir taslak getirecek; henüz hiçbir şey imzalanmadı.`,
        );
      },
      next: (c) => termsNext(c, meetHh(c)),
      tone: 'neutral',
    },
    {
      id: 'talk',
      label: (c) => c.t('Talk about the past', 'Geçmişi konuş'),
      resolve: (c) => {
        const hh = meetHh(c);
        const tone = hh ? familyMemory(c.s, hh).inherited : 'neutral';
        const r = met(c, 'talk', tone === 'grudge' ? 20 : tone === 'unpaid' ? 13 : 8, 55);
        if (!r) return '';
        const w = r.kid.firstName;
        const line =
          tone === 'grudge'
            ? c.t(`You sat with ${w} one evening and talked about that year. Nobody asked for an apology, but you both left lighter.`, `Bir akşam ${wth(w)} oturup o yılı konuştunuz. Kimse özür beklemedi, ama ikiniz de hafiflemiş kalktınız.`)
            : tone === 'unpaid'
              ? c.t(`You talked the old debt over with ${w} and said it was never ${w}'s to carry.`, `Eski borcu ${wth(w)} konuştunuz; bunun hiçbir zaman ${gen(w)} yükü olmadığını söyledin.`)
              : c.t(`You listened to ${w} tell how the family remembered that year.`, `${gen(w)} ailesinin o yılı nasıl anlattığını dinledin.`);
        return `${line} ${c.t('The idea stays on the table for now.', 'Teklif şimdilik masada duruyor.')}`;
      },
      tone: 'good',
    },
    {
      id: 'pass',
      label: (c) => c.t('Step back politely', 'Nazikçe vazgeç'),
      resolve: (c) => {
        const r = met(c, 'pass', -3, 0);
        if (!r) return '';
        return c.t(`You thanked ${r.kid.firstName} and said you would not go into it. ${r.kid.firstName} took it well.`, `${dat(r.kid.firstName)} teşekkür edip bu işe girmeyeceğini söyledin. ${r.kid.firstName} anlayışla karşıladı.`);
      },
    },
  ],
};

/** After "ask for the terms in writing": the written terms open at once when the shop bridge has an offer (lab). */
function termsNext(c: Ctx, hh: Household | undefined): string | undefined {
  return FAMILY_SHOP_BRIDGE.on && hh && termsOffer(c.s, hh) ? TERMS_EVENT : undefined;
}

/** The meeting's answer when the written terms are a real offer: the draft is written there and then. */
function termsDraftLine(c: Ctx, hh: Household | undefined, kidId: string): string | undefined {
  if (!FAMILY_SHOP_BRIDGE.on || !hh || !termsOffer(c.s, hh)) return undefined;
  const k = hhPerson(c.s, kidId)?.firstName ?? '';
  return c.t(`You asked for everything on paper first. ${k} sat down and wrote the draft out there and then.`, `Her şeyin önce kâğıda dökülmesini istedin. ${k} oturdu, taslağı oracıkta yazdı.`);
}

/** Base pack schedule (after the households' own questions): an old story comes back only into a free slot. */
export function memorySchedule(c: Ctx, current: string | null): string | null {
  if (current || c.p.jailYears > 0 || c.s.daily || c.s.dead) return current;
  const mm = memoryMeeting(c.s);
  return mm ? (mm.kind === 'business' ? householdMemory.id : householdMeet.id) : null;
}

export { memoryMeeting };
export type { MeetingKind };
export { met, meetHh, meetKid, tt };
