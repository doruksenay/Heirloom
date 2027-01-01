import { meetAlbumWords } from './family-meet';
import type { Ctx, EventDef } from '../types';
import type { GameState, Lang, Person, Relation } from '../../engine/types';
import { ageOf, fmtMoney } from '../../engine/context';
import { BASE_JOBS, titleFor } from '../../engine/careers';
import { allJobs } from '../registry';
import { getCountry } from '../../engine/world';
import { stableSeed } from '../../engine/rng';
import { familyMemory } from '../../engine/family-memory';
import { heirJobTitle } from '../../engine/game';
import { localizeEn } from '../../i18n/dialect';
import { rotateIndex, type Pair } from './lines';
import { cap } from './util';
import { abl, da, dat, gen, pctPoss, wth } from '../../i18n/tr-grammar';
import {
  HOUSEHOLDS,
  INSTALMENT_SHARE,
  aliveIn,
  askAmount,
  askingHousehold,
  decide,
  heirDueHousehold,
  householdChild,
  householdsOnYear,
  hhPerson,
  livingMembers,
  openClaim,
  spouseOfParent,
  type Band,
  type DecisionKind,
  type HhDecision,
  type HhEntry,
  type Household,
} from '../../engine/households';

/**
 * Living NPC households, the player's side (engine/households.ts runs the families): the news line in the life log,
 * the request for help (base.hh_ask), the heir's decision that comes from it (base.hh_heir) and the words the family
 * album uses. Everything here is in both languages and reads only the save, so a language change rewrites it.
 */

const tt = (lang: Lang, countryId: string, en: string, tr: string) => (lang === 'tr' ? tr : localizeEn(en, countryId));

// ---------------------------------------------------------------- words about a household

/** "the Kaya family" / "Kaya ailesi". */
export const familyWord = (lang: Lang, hh: Household) => (lang === 'tr' ? `${hh.name} ailesi` : `the ${hh.name} family`);

/** Whose home a parents' household is now ("annenin", "your mother's"), by who still lives there; undefined for both parents. */
function parentOwner(s: GameState, hh: Household): Pair | undefined {
  const rels = s.player.relations.filter((r) => (r.kind === 'mother' || r.kind === 'father') && hh.memberIds.includes(r.personId));
  let real = rels.filter((r) => !r.step);
  // an older save not yet played on still has divorced parents under one roof
  if (real.length === 2 && spouseOfParent(s, real[0].personId) !== real[1].personId) {
    const left = real.filter((r) => aliveIn(s, hh, r.personId));
    real = left.length === 1 ? left : real.filter((r) => r.personId === hh.anchorId);
  }
  const alive = real.filter((r) => aliveIn(s, hh, r.personId));
  const who = alive.length ? alive : [...rels.filter((r) => r.step && aliveIn(s, hh, r.personId)), ...real].slice(0, real.length || 1);
  return who.length === 1 ? parentGen(who[0]) : undefined;
}

/** "your mother's" / "annenin"; a step-parent says so. */
const parentGen = (r: Relation): Pair => [
  `your ${r.step ? 'step' : ''}${r.kind}'s`,
  `${r.step ? 'üvey ' : ''}${r.kind === 'mother' ? 'annenin' : 'babanın'}`,
];

/** How the household stands to the current player, in a few words (the album card's subtitle). */
export function householdLabel(s: GameState, hh: Household, lang: Lang): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const rel = s.player.relations.find((r) => r.personId === hh.anchorId);
  const anchor = hhPerson(s, hh.anchorId);
  if (hh.kind === 'neighbour')
    return hh.tie.gen < s.dynasty.generation
      ? t(`Family friends since ${hh.tie.y} (${hh.tie.byName})`, `${hh.tie.y}'den beri ailenin dostları (${hh.tie.byName})`)
      : t('Neighbours', 'Komşu aile');
  const parent = rel?.kind === 'mother' || rel?.kind === 'father';
  if (hh.kind === 'parents' && parent) {
    const [en, tr] = parentOwner(s, hh) ?? ["your parents'", 'annenlerin'];
    return t(`${cap(en)} home`, `${cap(tr)} evi`);
  }
  if (hh.kind === 'sibling' && rel?.kind === 'sibling' && anchor) return t(`${anchor.firstName}'s family`, `${gen(anchor.firstName)} ailesi`);
  if (hh.kind === 'inlaws' && rel?.kind === 'spouse') return t("Your spouse's family", 'Eşinin ailesi');
  if (hh.kind === 'inlaws' && rel?.kind === 'ex') return t("Your ex's family", 'Eski eşinin ailesi');
  if (hh.kind === 'inlaws' && parent) {
    const [en, tr] = parentGen(rel);
    return t(`${cap(en)} family`, `${cap(tr)} ailesi`);
  }
  const by = hh.tie.byName;
  if (hh.kind === 'inlaws' && anchor) return t(`${anchor.firstName}'s parents (relatives since ${by})`, `${gen(anchor.firstName)} ailesi (${by} zamanından akraba)`);
  if (anchor && anchor.id !== s.player.id && !s.dynasty.lives.some((l) => l.personId === anchor.id))
    return t(`${anchor.firstName}'s family (relatives since ${by})`, `${gen(anchor.firstName)} ailesi (${by} zamanından akraba)`);
  return t(`Relatives since ${by}`, `${by} zamanından akrabalar`);
}

export function bandWord(lang: Lang, band: Band): string {
  if (lang === 'tr') return band === 'comfortable' ? 'Rahat' : band === 'getting_by' ? 'Geçiniyor' : 'Zorda';
  return band === 'comfortable' ? 'Comfortable' : band === 'getting_by' ? 'Getting by' : 'Struggling';
}

const jobTitle = (lang: Lang, jobId?: string | null) => {
  const j = jobId ? BASE_JOBS.find((x) => x.id === jobId) ?? allJobs([]).find((x) => x.id === jobId) : undefined;
  return j ? titleFor(j, 0, lang) : '';
};

/** One history line of a household, in the given language. */
export function entryLine(s: GameState, hh: Household, e: HhEntry, lang: Lang): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const n = e.n ?? '';
  const money = (x: number) => fmtMoney(x, s.player.countryId, lang);
  switch (e.k) {
    case 'grad':
      return t(`${n} finished high school.`, `${n} liseyi bitirdi.`);
    case 'uni':
      return t(`${n} graduated from university.`, `${n} üniversiteden mezun oldu.`);
    case 'job': {
      const title = jobTitle(lang, e.j);
      return title ? t(`${n} started work as ${/^[aeiou]/i.test(title) ? 'an' : 'a'} ${title.toLowerCase()}.`, `${n} ${title.toLocaleLowerCase('tr')} olarak işe başladı.`) : t(`${n} found a job.`, `${n} iş buldu.`);
    }
    case 'jobless':
      return t(`${n} was laid off.`, `${n} işini kaybetti.`);
    case 'retire':
      return t(`${n} retired.`, `${n} emekli oldu.`);
    case 'marry':
      return t(`${n} married ${e.n2}.`, `${n}, ${wth(e.n2 ?? '')} evlendi.`);
    case 'birth':
      return t(`${e.n2} had a baby: ${n}.`, `${gen(e.n2 ?? '')} bebeği oldu: ${n}.`);
    case 'death':
      return t(`${n} died.`, `${n} hayatını kaybetti.`);
    case 'hard':
      return t(`A hard year: the household fell into debt.`, `Zor bir yıl: hane borca girdi.`);
    case 'windfall':
      return t(`Some unexpected money came in.`, `Beklenmedik bir para geldi.`);
    case 'recover':
      return t(`They are out of debt again.`, `Borçtan yeniden çıktılar.`);
    case 'paid':
      return t(`An instalment of ${money(e.amt ?? 0)} was paid back.`, `${money(e.amt ?? 0)} taksit geri ödendi.`);
    case 'repaid':
      return t(`The last instalment, ${money(e.amt ?? 0)}, was paid: the loan is closed.`, `Son taksit (${money(e.amt ?? 0)}) ödendi: borç kapandı.`);
    case 'head':
      return t(`${n} now runs the household.`, `Haneyi artık ${n} çekip çeviriyor.`);
    case 'sold':
      return t(`The ${money(e.amt ?? 0)} still owed to your family was taken over by the bank.`, `Ailene olan ${money(e.amt ?? 0)} borçlarını banka devraldı.`);
    case 'lost':
      return t(`Nobody is left: the ${money(e.amt ?? 0)} still owed died with them.`, `Hanede kimse kalmadı: kalan ${money(e.amt ?? 0)} borç da onlarla birlikte kapandı.`);
    default:
      return '';
  }
  void hh;
}

/** One decision of the player's family about a household, as the album tells it. */
export function decisionLine(s: GameState, hh: Household, d: HhDecision, lang: Lang): string {
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  const money = (x: number) => fmtMoney(x, s.player.countryId, lang);
  const a = money(d.amt ?? 0);
  const by = d.byName;
  const w = d.withName ?? '';
  switch (d.kind) {
    case 'lent':
      return t(`${by} lent ${w} ${a} in a hard year.`, `${by}, zor bir yılda ${dat(w)} ${a} borç verdi.`);
    case 'gift':
      return t(`${by} gave ${w} ${a}, no strings.`, `${by}, ${dat(w)} karşılıksız ${a} verdi.`);
    case 'refused':
      return t(`${by} turned down ${w}'s request for ${a}.`, `${by}, ${gen(w)} istediği ${a} borcu vermedi.`);
    case 'collect':
      return t(`${by} asked ${w} for the rest at once: ${a} came back.`, `${by}, kalan borcu ${da(w)} bir seferde istedi: ${a} geri geldi.`);
    case 'extend':
      return t(`${by} extended the term for ${w}.`, `${by}, ${wth(w)} vadeyi uzattı.`);
    case 'forgive':
      return t(`${by} wrote off the ${a} still owed.`, `${by}, kalan ${a} borcu sildi.`);
    case 'amends':
      return t(`${by} gave ${w} ${a} to make amends.`, `${by}, gönül almak için ${dat(w)} ${a} verdi.`);
    case 'distance':
      return t(`${by} kept their distance from ${w}.`, `${by}, ${wth(w)} mesafesini korudu.`);
    case 'accept':
      return t(`${by} took back the ${a} ${w} brought.`, `${by}, ${gen(w)} geri getirdiği ${a} kabul etti.`);
    case 'decline':
      return t(`${by} told ${w} to keep the ${a}.`, `${by}, ${dat(w)} ${a} kendinde kalsın dedi.`);
    case 'lend2':
      return t(`${by} lent ${w} ${a}.`, `${by}, ${dat(w)} ${a} borç verdi.`);
    case 'refuse2':
      return t(`${by} would not lend ${w} ${a}.`, `${by}, ${dat(w)} ${a} borç vermedi.`);
    case 'meet':
      return meetAlbumWords(lang, s.player.countryId, d.y, by, w, d.opt ?? '').replace(/^In \d+ |^\d+ yılında /, '').replace(/^./, (x) => x.toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en'));
    // a shop with the household's child (engine/partnership.ts)
    case 'ptJoin':
      return t(`${by} opened a shop with ${w}, putting in ${a}.`, `${by}, ${wth(w)} ortak dükkân açtı ve ${a} sermaye koydu.`);
    case 'ptNo':
      return t(`${by} turned down ${w}'s offer of a shop together.`, `${by}, ${gen(w)} ortak dükkân teklifini geri çevirdi.`);
    case 'ptPay':
      return t(`${by} and ${w} refilled the shop's till by share (${by}: ${a}).`, `${by} ve ${w} dükkânın kasasını payları kadar doldurdu (${by}: ${a}).`);
    case 'ptCover':
      return t(`${by} refilled the shop's till alone (${a}) when ${w} could not.`, `${w} koyamayınca ${by} dükkânın kasasını tek başına doldurdu (${a}).`);
    case 'ptClose':
      return t(`${by} closed the shop shared with ${w}; ${a} came back.`, `${by}, ${wth(w)} ortak dükkânı kapattı; geriye ${a} döndü.`);
    case 'ptSell':
      return t(`${by} sold the family's share of the shop to ${w} for ${a}.`, `${by}, dükkândaki aile payını ${a} karşılığında ${dat(w)} sattı.`);
    case 'ptBuyout':
      return t(`${by} bought ${w}'s share of the shop for ${a}.`, `${by}, ${gen(w)} dükkân payını ${a} karşılığında satın aldı.`);
    // a meeting about an old story (content/base/family-memory.ts): no money changed hands
    case 'terms':
      return t(`${by} asked ${w} to put the terms in writing.`, `${by}, ${abl(w)} şartları yazılı istedi.`);
    case 'talk':
      return t(`${by} talked the old story over with ${w}.`, `${by}, eski hikâyeyi ${wth(w)} konuştu.`);
    case 'pass':
      return t(`${by} politely stepped back from ${w}'s idea.`, `${by}, ${gen(w)} teklifinden nazikçe vazgeçti.`);
  }
  void hh;
}

/** "From the decision of 2041: …" for a decision that came from an earlier one (the album's origin line). */
export function originLine(s: GameState, hh: Household, d: HhDecision, lang: Lang): string | undefined {
  if (d.from === undefined) return undefined;
  const o = hh.decisions[d.from];
  if (!o) return undefined;
  const t = (en: string, tr: string) => tt(lang, s.player.countryId, en, tr);
  return t(`Came from ${o.y}: ${decisionLine(s, hh, o, lang)}`, `${o.y} yılındaki karardan doğdu: ${decisionLine(s, hh, o, lang)}`);
}

// ---------------------------------------------------------------- the yearly news line

const NEWS_ORDER: HhEntry['k'][] = ['lost', 'death', 'marry', 'birth', 'uni', 'hard'];

/** game.ts yearlyTick (after the relatives): the households' year, and one news line in the life log at most. */
export function householdsYear(c: Ctx): void {
  const news = householdsOnYear(c.s);
  if (!news.length || !HOUSEHOLDS_VISIBLE()) return;
  const best = news.filter((n) => NEWS_ORDER.includes(n.e.k)).sort((a, z) => NEWS_ORDER.indexOf(a.e.k) - NEWS_ORDER.indexOf(z.e.k))[0];
  if (!best) return;
  const line = entryLine(c.s, best.hh, best.e, c.lang);
  if (!line) return;
  c.h.log(`${newsFrom(c, best.hh)}: ${line}`, best.e.k === 'death' || best.e.k === 'hard' || best.e.k === 'lost' ? 'bad' : undefined);
}

const HOUSEHOLDS_VISIBLE = () => HOUSEHOLDS.visible;

/** "News from your parents" / "Annenlerden haber", "Kaya ailesinden haber". */
function newsFrom(c: Ctx, hh: Household): string {
  const rel = c.p.relations.find((r) => r.personId === hh.anchorId);
  const anchor = hhPerson(c.s, hh.anchorId);
  if (hh.kind === 'parents' && (rel?.kind === 'mother' || rel?.kind === 'father')) {
    const one = parentOwner(c.s, hh);
    return one ? c.t(`News from ${one[0]} home`, `${cap(one[1])} evinden haber`) : c.t('News from your parents', 'Annenlerden haber');
  }
  if (hh.kind === 'sibling' && rel?.kind === 'sibling' && anchor) return c.t(`News from ${anchor.firstName}'s home`, `${gen(anchor.firstName)} evinden haber`);
  if (hh.kind === 'inlaws' && rel?.kind === 'spouse') return c.t("News from your in-laws", 'Eşinin ailesinden haber');
  return c.t(`News from ${familyWord('en', hh)}`, `${hh.name} ailesinden haber`);
}

// ---------------------------------------------------------------- the request for help

const askHh = (c: Ctx) => (c.vars.hh ? c.s.households?.list.find((h) => h.id === c.vars.hh) : undefined);
const headOf = (c: Ctx, hh: Household) => hhPerson(c.s, hh.headId);
const adultLife = (c: Ctx) => c.age >= 21 && !c.s.daily && !c.s.dead && c.p.jailYears === 0;

/** Why the household is short this time, from its own book (the latest hard line of the last three years). */
type AskWhy = 'jobless' | 'death' | 'birth' | 'roof' | 'health' | 'rent' | 'business';
function askWhy(s: GameState, hh: Household): AskWhy {
  const recent = [...hh.log].reverse().find((e) => s.year - e.y <= 3 && (e.k === 'jobless' || e.k === 'death' || e.k === 'birth'));
  if (recent) return recent.k as AskWhy;
  const pool: AskWhy[] = ['roof', 'health', 'rent', 'business'];
  return pool[stableSeed(`${s.households?.salt ?? 0}:${hh.id}:${s.year}:why`) % pool.length];
}

/** The first words of the request, by reason; which one is fixed when the card opens (setup), without an RNG call. */
const WHY_LINES: Record<AskWhy, Pair[]> = {
  jobless: [
    ['"I lost my job and the savings are gone.', '“İşimi kaybettim, birikim de bitti.'],
    ['"There has been no work for months, and we have been living on what we had put by.', '“Aylardır iş yok; kenarda ne varsa onunla geçindik.'],
    ['"The wage stopped coming in. The bills did not.', '“Maaş kesildi ama faturalar kesilmedi.'],
    ['"I look for work every day. Meanwhile the cupboard is getting empty.', '“Her gün iş arıyorum ama bu arada dolap boşalıyor.'],
  ],
  death: [
    ['"After the funeral, the debts came one by one.', '“Cenazeden sonra borçlar birer birer çıktı.'],
    ['"We lost one of our own, and the costs did not stop at the funeral.', '“Bir canımızı toprağa verdik; masraflar cenazeyle bitmedi.'],
    ['"Since the loss there is less money coming into the house.', '“Onu kaybettiğimizden beri eve giren para azaldı.'],
    ['"The house has been quieter since the loss, and the bills heavier.', '“O gittiğinden beri ev daha sessiz, faturalar daha ağır.'],
  ],
  birth: [
    ['"With the baby, the money does not stretch any more.', '“Bebekle birlikte para artık yetmiyor.'],
    ['"There is a baby at home now, and every month runs out a week too early.', '“Evde artık bir bebek var; ayın sonunu bir türlü getiremiyoruz.'],
    ['"Milk, clothes, the doctor: the little one costs more than we had planned for.', '“Mama, bez, doktor derken küçüğün masrafı hesabımızı aştı.'],
    ['"The family grew. The wage did not.', '“Aile büyüdü ama maaş büyümedi.'],
  ],
  roof: [
    ['"The roof gave in this winter and the repair put us in debt.', '“Bu kış çatı çöktü; tamiri bizi borca soktu.'],
    ['"Water came in through the ceiling, and the builder wanted his money up front.', '“Tavandan su girdi; usta da parayı peşin istedi.'],
    ['"The boiler and the pipes went in the same month, and we had both fixed on credit.', '“Kombi ile tesisat aynı ay bozuldu; ikisini de borçla yaptırdık.'],
    ['"A wall cracked, and mending it cost more than we had.', '“Evin duvarı çatladı; onarımı elimizdeki parayı aştı.'],
  ],
  health: [
    ['"The hospital bills have piled up.', '“Hastane masrafları üst üste bindi.'],
    ['"An operation that could not wait emptied the account.', '“Bekletemeyeceğimiz bir ameliyat hesabı boşalttı.'],
    ['"The treatment is working, but it takes everything we have.', '“Tedavi işe yarıyor ama neyimiz varsa götürüyor.'],
    ['"Medicine, tests, more medicine. We are behind on everything else.', '“İlaç, tahlil, yine ilaç derken geri kalan her şeyde borca girdik.'],
  ],
  rent: [
    ['"The rent went up and we fell behind.', '“Kira arttı, geride kaldık.'],
    ['"The landlord raised the rent again, and we are two months short.', '“Ev sahibi kirayı yine artırdı; iki aylık açığımız var.'],
    ['"The rent takes almost everything now, and the rest went on credit.', '“Kira artık neredeyse her şeyi alıyor; gerisini borçla çevirdik.'],
    ['"If we cannot catch up with the rent, we will have to leave the flat.', '“Kira borcunu kapatamazsak evden çıkacağız.'],
  ],
  business: [
    ['"The little business did not work out and left us in debt.', '“Küçük işimiz tutmadı, bizi borçlu bıraktı.'],
    ['"Our little shop never found its customers, and the suppliers still want paying.', '“Açtığımız dükkân müşteri bulamadı; toptancılar hâlâ parasını istiyor.'],
    ['"We put everything into a small business, and it closed within the year.', '“Neyimiz varsa küçük bir işe yatırdık; bir yıl dolmadan kapandı.'],
    ['"We tried to work for ourselves for a while. All it left us is the debt.', '“Kendi işimizi yapalım dedik; elimizde borcu kaldı.'],
  ],
};

const whyLine = (c: Ctx) => {
  const lines = WHY_LINES[c.vars.why as AskWhy] ?? WHY_LINES.business;
  return c.t(...lines[Number(c.vars.whyV ?? 0) % lines.length]);
};

/** What the family remembers of earlier help, said by the one who asks (one sentence, or nothing). */
function pastLine(c: Ctx, hh: Household): string {
  const m = familyMemory(c.s, hh, undefined, { anyGen: true });
  if (!m.source) return '';
  switch (m.outcome) {
    case 'repaid':
      return c.t('Your family helped us once and we paid back every penny; I hope that counts for something.', 'Ailen bize bir kez yardım etmişti, kuruşu kuruşuna ödemiştik; umarım bunun bir anlamı vardır.');
    case 'gift':
      return c.t('Your family helped us once and never asked for anything back; I am ashamed to come again.', 'Ailen bize bir kez karşılıksız yardım etmişti; yeniden gelmeye utanıyorum.');
    case 'forgiven':
      return c.t('We know your family once wrote off what we owed, so we ask for less this time.', 'Ailenin bir zamanlar borcumuzu sildiğini biliyoruz; bu yüzden bu kez daha azını istiyoruz.');
    case 'refused':
      return c.t('Your family said no to us once; I hope times have changed.', 'Ailen bize bir kez hayır demişti; umarım zaman değişmiştir.');
    default:
      return '';
  }
}

/** The part of the request that is a small loan (a third, rounded like the request itself). */
const smallOf = (c: Ctx, amt: number) => {
  const unit = Math.max(1, Math.round(getCountry(c.p.countryId).costOfLiving / 100));
  return Math.max(unit, Math.round(amt / 3 / unit) * unit);
};

/**
 * The plain warning when a request is a large share of the player's money (Economy V2.1 task 5): from a third of the
 * cash, the share in words; from two thirds, what is left after it; more than the cash, said too.
 */
export function shareWarning(c: Ctx, amt: number): string {
  const cash = c.p.money;
  if (cash <= 0) return c.t('You have no cash of your own to give.', 'Verebileceğin kendi nakdin yok.');
  if (amt > cash) return c.t(`That is more than all the cash you have (${c.h.fmt(cash)}).`, `Bu, bankadaki bütün paran olan ${c.h.fmt(cash)} tutarından fazla.`);
  const pct = Math.round((amt / cash) * 100);
  if (pct >= 67) return c.t(`Careful: that is ${pct}% of your cash; ${c.h.fmt(cash - amt)} would be left.`, `Dikkat: bu, nakdinin ${pctPoss(pct)}; geriye ${c.h.fmt(cash - amt)} kalır.`);
  if (pct >= 33) return c.t(`That is ${pct}% of your cash.`, `Bu, nakdinin ${pctPoss(pct)}.`);
  return '';
}

export const householdAsk: EventDef = {
  id: 'base.hh_ask',
  category: 'family',
  scheduled: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => adultLife(c) && !!askingHousehold(c.s),
  setup: (c) => {
    const hh = askingHousehold(c.s);
    c.vars.hh = hh?.id ?? '';
    c.vars.amt = askAmount(c.s, hh);
    c.vars.who = hh ? headOf(c, hh)?.id ?? '' : '';
    c.vars.why = hh ? askWhy(c.s, hh) : 'roof';
    c.vars.whyV = rotateIndex(c, `hh.why.${c.vars.why}`, WHY_LINES[c.vars.why as AskWhy].length);
  },
  title: (c) => {
    const hh = askHh(c);
    return hh?.kind === 'neighbour' ? c.t('A neighbour at the door', 'Kapıdaki komşu') : c.t('A knock at the door', 'Kapı çalındı');
  },
  text: (c) => {
    const hh = askHh(c);
    const q = hh && hhPerson(c.s, String(c.vars.who));
    if (!hh || !q) return '';
    const amt = Number(c.vars.amt);
    const inst = Math.ceil(amt * INSTALMENT_SHARE);
    const past = pastLine(c, hh);
    return [
      `${personRef(c, hh, q)} ${c.t('knocks on your door.', 'kapını çalıyor.')}`,
      `${whyLine(c)} ${c.t(`Could you lend us ${c.h.fmt(amt)}? We will pay you back ${c.h.fmt(inst)} a year.`, `Bize ${c.h.fmt(amt)} borç verebilir misin? Yılda ${c.h.fmt(inst)} geri öderiz.`)}${past ? ' ' + past : ''}${c.t('"', '”')}`,
      c.t(`In the bank: ${c.h.fmt(c.p.money)}.`, `Bankada: ${c.h.fmt(c.p.money)}.`),
      shareWarning(c, amt),
      c.t('Whatever you decide, the families will remember it.', 'Ne karar verirsen ver, iki aile bunu hatırlayacak.'),
    ]
      .filter(Boolean)
      .join(' ');
  },
  choices: [
    {
      id: 'lend',
      label: (c) => c.t(`Lend ${c.h.fmt(Number(c.vars.amt))}`, `${c.h.fmt(Number(c.vars.amt))} borç ver`),
      requires: (c) => c.p.money >= Number(c.vars.amt),
      requiresLabel: 'Not enough money',
      resolve: (c) => lendNow(c, Number(c.vars.amt)),
      tone: 'neutral',
    },
    {
      id: 'small',
      label: (c) => c.t(`Lend a smaller sum: ${c.h.fmt(smallOf(c, Number(c.vars.amt)))}`, `Daha azını borç ver: ${c.h.fmt(smallOf(c, Number(c.vars.amt)))}`),
      requires: (c) => c.p.money >= smallOf(c, Number(c.vars.amt)),
      requiresLabel: 'Not enough money',
      resolve: (c) => lendNow(c, smallOf(c, Number(c.vars.amt))),
      tone: 'neutral',
    },
    {
      id: 'gift',
      label: (c) => c.t(`Give ${c.h.fmt(Math.round(Number(c.vars.amt) / 2))}, no strings`, `Karşılıksız ${c.h.fmt(Math.round(Number(c.vars.amt) / 2))} ver`),
      requires: (c) => c.p.money >= Math.round(Number(c.vars.amt) / 2),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const hh = askHh(c);
        const q = hh && hhPerson(c.s, String(c.vars.who));
        if (!hh || !q || hh.askedY === c.s.year) return '';
        const gift = Math.round(Number(c.vars.amt) / 2);
        c.h.money(-gift, 'family');
        hh.cash += gift;
        answered(c, hh, 'gift', gift, q, 12);
        return c.t(`You gave ${q.firstName} ${c.h.fmt(gift)} and said it was not a loan.`, `${dat(q.firstName)} ${c.h.fmt(gift)} verdin ve bunun borç olmadığını söyledin.`);
      },
      tone: 'good',
    },
    {
      id: 'refuse',
      label: (c) => c.t('Say you cannot', 'Veremeyeceğini söyle'),
      resolve: (c) => {
        const hh = askHh(c);
        const q = hh && hhPerson(c.s, String(c.vars.who));
        if (!hh || !q || hh.askedY === c.s.year) return '';
        answered(c, hh, 'refused', Number(c.vars.amt), q, -10);
        return c.t(`You told ${q.firstName} you could not. ${q.firstName} nodded and went home.`, `${dat(q.firstName)} veremeyeceğini söyledin. ${q.firstName} başını salladı ve evine döndü.`);
      },
      tone: 'neutral',
    },
  ],
};

/** A loan of `amt` to the asking household (the whole request or the smaller sum): one claim, the ledger, the book. */
function lendNow(c: Ctx, amt: number): string {
  const hh = askHh(c);
  const q = hh && hhPerson(c.s, String(c.vars.who));
  if (!hh || !q || hh.askedY === c.s.year) return '';
  const full = amt >= Number(c.vars.amt);
  c.h.money(-amt, 'familyLoanOut');
  hh.cash += amt;
  openClaim(c.s, hh, amt);
  answered(c, hh, 'lent', amt, q, full ? 8 : 4);
  const inst = Math.ceil(amt * INSTALMENT_SHARE);
  return full
    ? c.t(`You lent ${q.firstName} ${c.h.fmt(amt)}. "We won't forget this," ${q.firstName} said.`, `${dat(q.firstName)} ${c.h.fmt(amt)} borç verdin. “Bunu unutmayacağız,” dedi ${q.firstName}.`)
    : c.t(
        `You lent ${q.firstName} ${c.h.fmt(amt)}, less than they asked; they will pay back ${c.h.fmt(inst)} a year. "It helps," ${q.firstName} said.`,
        `${dat(q.firstName)} istediğinden az, ${c.h.fmt(amt)} borç verdin; yılda ${c.h.fmt(inst)} geri ödeyecekler. “Bu da işimizi görür,” dedi ${q.firstName}.`,
      );
}

/** "Your father Batuhan" / "Baban Batuhan", "Deniz of the Ünal family" / "Ünal ailesinden Deniz": a person at the door. */
export function personRef(c: Ctx, hh: Household, q: Person): string {
  const rel = c.p.relations.find((r) => r.personId === q.id);
  const f = q.gender === 'female';
  if (rel?.kind === 'mother' || rel?.kind === 'father') return c.t(`Your ${f ? 'mother' : 'father'} ${q.firstName}`, `${f ? 'Annen' : 'Baban'} ${q.firstName}`);
  if (rel?.kind === 'sibling') return c.t(`Your ${f ? 'sister' : 'brother'} ${q.firstName}`, `Kardeşin ${q.firstName}`);
  return c.t(`${q.firstName} of ${familyWord('en', hh)}`, `${hh.name} ailesinden ${q.firstName}`);
}

function answered(c: Ctx, hh: Household, kind: DecisionKind, amt: number, q: Person, bond: number): void {
  decide(c.s, hh, { kind, amt, withId: q.id, withName: q.firstName });
  hh.askedY = c.s.year;
  delete hh.need;
  if (c.s.households) c.s.households.askedY = c.s.year;
  hh.bond = Math.max(0, Math.min(100, hh.bond + bond));
  hh.band = hh.cash >= 0 ? (hh.band === 'struggling' ? 'getting_by' : hh.band) : hh.band;
}

// ---------------------------------------------------------------- the heir's decision

type HeirState = 'open' | 'refused' | 'given' | 'settled';

function heirState(c: Ctx, hh: Household): HeirState {
  const o = hh.decisions[hh.heirDue ?? -1];
  if (hh.claim?.state === 'open' && hh.claim.lenderId === c.p.id) return 'open';
  if (!o) return 'settled';
  if (o.kind === 'refused' || o.kind === 'distance' || o.kind === 'refuse2') return 'refused';
  if (o.kind === 'gift' || o.kind === 'forgive' || o.kind === 'amends') return 'given';
  return 'settled';
}

const heirAsk = (c: Ctx) => Number(c.vars.amt) || askAmount(c.s, heirHh(c));
const heirGift = (c: Ctx) => Number(c.vars.gift) || Math.round(heirAsk(c) / 2);
const heirHh = (c: Ctx) => (c.vars.hh ? c.s.households?.list.find((h) => h.id === c.vars.hh) : undefined);
const heirKid = (c: Ctx) => (c.vars.kid ? hhPerson(c.s, String(c.vars.kid)) : undefined);
const heirIs = (st: HeirState) => (c: Ctx) => {
  const hh = heirHh(c);
  return !hh || heirState(c, hh) !== st;
};

/** "your mother Ayla" / "annen Ayla", or the name alone when the decider is further away. */
function deciderWord(c: Ctx, d: HhDecision): string {
  const rel = c.p.relations.find((r) => r.personId === d.byId);
  const q = c.s.people[d.byId];
  const f = q?.gender === 'female';
  if (rel?.kind === 'mother' || rel?.kind === 'father') return c.t(`your ${f ? 'mother' : 'father'} ${d.byName}`, `${f ? 'annen' : 'baban'} ${d.byName}`);
  if (rel?.kind === 'grandparent') return c.t(`your ${f ? 'grandmother' : 'grandfather'} ${d.byName}`, `${f ? (rel.side === 'mother' ? 'anneannen' : 'babaannen') : 'deden'} ${d.byName}`);
  return d.byName;
}

function heirText(c: Ctx): string {
  const hh = heirHh(c);
  const kid = heirKid(c);
  const o = hh?.decisions[hh.heirDue ?? -1];
  if (!hh || !kid || !o) return '';
  const fam = familyWord(c.lang, hh);
  const who = deciderWord(c, o);
  const a = c.h.fmt(o.amt ?? 0);
  const origin =
    o.kind === 'lent' || o.kind === 'lend2'
      ? c.t(`In ${o.y}, ${who} lent ${o.withName} ${a} when ${fam} was in debt.`, `${o.y} yılında ${who}, ${fam} borca girdiğinde ${dat(o.withName ?? '')} ${a} borç verdi.`)
      : o.kind === 'gift'
        ? c.t(`In ${o.y}, ${who} gave ${o.withName} ${a} in a hard year, and said it was not a loan.`, `${o.y} yılında ${who}, zor bir yılda ${dat(o.withName ?? '')} ${a} verdi ve bunun borç olmadığını söyledi.`)
        : o.kind === 'refused' || o.kind === 'refuse2'
          ? c.t(`In ${o.y}, ${who} turned ${o.withName} down when ${fam} asked for ${a}.`, `${o.y} yılında ${fam} ${a} istediğinde ${who} vermedi.`)
          : `${o.y}: ${decisionLine(c.s, hh, o, c.lang)}`;
  const cl = hh.claim;
  const since =
    cl && (cl.state === 'open' || cl.y === o.y)
      ? cl.state === 'open'
        ? cl.paidTotal > 0
          ? c.t(`${c.h.fmt(cl.paidTotal)} has come back since; ${c.h.fmt(cl.remaining)} is still owed, and the claim is yours now.`, `O günden beri ${c.h.fmt(cl.paidTotal)} geri döndü; ${c.h.fmt(cl.remaining)} hâlâ borçlular ve alacak artık senin.`)
          : c.t(`Nothing has come back since; all ${c.h.fmt(cl.remaining)} is still owed, and the claim is yours now.`, `O günden beri hiçbir şey geri dönmedi; ${c.h.fmt(cl.remaining)} borcun tamamı duruyor ve alacak artık senin.`)
        : cl.state === 'closed'
          ? c.t(`They paid back every penny, ${c.h.fmt(cl.paidTotal)} in all.`, `Kuruşu kuruşuna ödediler: toplam ${c.h.fmt(cl.paidTotal)}.`)
          : c.t('The rest of that loan was written off.', 'O borcun kalanı silinmişti.')
      : '';
  const head = o.withId ? hhPerson(c.s, o.withId) : undefined;
  const headGone = head && (head.deathYear ?? hh.gone[head.id]);
  const job = kid.jobId ? heirJobTitle(c.s, kid) ?? '' : '';
  const now = [
    headGone && head && head.id !== kid.id ? c.t(`${head.firstName} died in ${headGone}.`, `${head.firstName} ${headGone} yılında öldü.`) : '',
    c.t(
      `Now ${kid.firstName} (${ageOf(c.s, kid)}${job ? `, ${job.toLowerCase()}` : ''}) is at your door. The household is ${bandWord('en', hh.band).toLowerCase()}.`,
      `Şimdi ${kid.firstName} (${ageOf(c.s, kid)}${job ? `, ${job.toLocaleLowerCase('tr')}` : ''}) kapında. Hanenin durumu: ${bandWord('tr', hh.band).toLocaleLowerCase('tr')}.`,
    ),
  ]
    .filter(Boolean)
    .join(' ');
  const st = heirState(c, hh);
  const amt = Number(c.vars.amt) || askAmount(c.s, hh);
  const ask =
    st === 'open' && cl
      ? c.t(`"We will keep paying, ${c.h.fmt(cl.instalment)} a year when we can. What do you want to do?"`, `“Ödemeye devam edeceğiz, elimize geçtikçe yılda ${c.h.fmt(cl.instalment)}. Sen ne istersin?”`)
      : st === 'refused'
        ? c.t(`"Our families have barely spoken since. I would like that to change."`, `“O günden beri ailelerimiz pek konuşmadı. Bunun değişmesini isterim.”`)
        : st === 'given'
          ? c.t(`"My family never forgot it. I have brought the ${a} back."`, `“Ailem bunu hiç unutmadı. O ${a} parayı geri getirdim.”`)
          : ageOf(c.s, kid) < 45
            ? c.t(`"Your family trusted mine once. Could you lend me ${c.h.fmt(amt)} to get started on my own?"`, `“Ailen bir zamanlar bizimkine güvendi. Kendi işimi kurmam için bana ${c.h.fmt(amt)} borç verebilir misin?”`)
            : c.t(`"Your family trusted mine once. The roof is falling in: could you lend me ${c.h.fmt(amt)}?"`, `“Ailen bir zamanlar bizimkine güvendi. Evin çatısı çöküyor; bana ${c.h.fmt(amt)} borç verebilir misin?”`);
  const warn = st === 'settled' ? shareWarning(c, amt) : st === 'refused' ? shareWarning(c, heirGift(c)) : '';
  return [origin, since, now, ask, warn].filter(Boolean).join(' ');
}

function heirAnswered(c: Ctx, hh: Household, kid: Person, kind: DecisionKind, amt: number | undefined, bond: number): void {
  decide(c.s, hh, { kind, amt, from: hh.heirDue, withId: kid.id, withName: kid.firstName });
  delete hh.heirDue;
  hh.bond = Math.max(0, Math.min(100, hh.bond + bond));
  // the child of the other family becomes someone the heir knows: a friend, as close as the families are now
  const b = c.s.households!;
  if (b.people[kid.id] && !c.s.people[kid.id]) {
    c.s.people[kid.id] = kid;
    delete b.people[kid.id];
  }
  if (!c.p.relations.some((r) => r.personId === kid.id)) c.p.relations.push({ personId: kid.id, kind: 'friend', closeness: Math.max(5, Math.min(95, hh.bond)), sinceYear: c.s.year });
  hh.band = hh.cash >= getCountry(c.p.countryId).costOfLiving * 3 ? 'comfortable' : hh.cash >= 0 ? 'getting_by' : 'struggling';
}

const guard = (c: Ctx) => {
  const hh = heirHh(c);
  const kid = heirKid(c);
  return hh && kid && hh.heirDue !== undefined ? { hh, kid } : undefined;
};

export const householdHeir: EventDef = {
  id: 'base.hh_heir',
  category: 'family',
  scheduled: true,
  noRewind: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => !!heirDueHousehold(c.s),
  setup: (c) => {
    const hh = heirDueHousehold(c.s);
    c.vars.hh = hh?.id ?? '';
    const o = hh?.decisions[hh.heirDue ?? -1];
    c.vars.kid = hh ? householdChild(c.s, hh, o?.withId)?.id ?? '' : '';
    // Economy V2.1: the amounts come from the household's own need (askAmount), fixed for the card; making amends gives
    // half of what was once turned down
    c.vars.amt = hh ? askAmount(c.s, hh) : heirAsk(c);
    c.vars.gift = Math.round((o && (o.kind === 'refused' || o.kind === 'refuse2') && (o.amt ?? 0) > 0 ? o.amt! : Number(c.vars.amt)) / 2);
  },
  title: (c) => {
    const hh = heirHh(c);
    return hh ? c.t(`An old matter with ${familyWord('en', hh)}`, `${hh.name} ailesiyle eski bir hesap`) : '';
  },
  text: heirText,
  choices: [
    {
      id: 'collect',
      label: (c) => c.t(`Ask for the ${c.h.fmt(heirHh(c)?.claim?.remaining ?? 0)} now`, `Kalan ${c.h.fmt(heirHh(c)?.claim?.remaining ?? 0)} şimdi iste`),
      hidden: heirIs('open'),
      resolve: (c) => {
        const g = guard(c);
        const cl = g?.hh.claim;
        if (!g || !cl || cl.state !== 'open') return '';
        const amt = cl.remaining;
        g.hh.cash -= amt;
        cl.remaining = 0;
        cl.paidTotal += amt;
        cl.lastPaidY = c.s.year;
        cl.state = 'closed';
        c.h.money(amt, 'familyLoanIn');
        heirAnswered(c, g.hh, g.kid, 'collect', amt, -20);
        return c.t(
          `${g.kid.firstName} paid the ${c.h.fmt(amt)}${g.hh.cash < 0 ? ', and the household went into debt to do it' : ''}. The account is closed; so is the door between you.`,
          `${g.kid.firstName} ${c.h.fmt(amt)} ödedi${g.hh.cash < 0 ? '; bunun için hane borca girdi' : ''}. Hesap kapandı; aradaki kapı da.`,
        );
      },
    },
    {
      id: 'extend',
      label: (c) => c.t('Halve the instalments', 'Taksitleri yarıya indir'),
      hidden: heirIs('open'),
      resolve: (c) => {
        const g = guard(c);
        const cl = g?.hh.claim;
        if (!g || !cl || cl.state !== 'open') return '';
        cl.instalment = Math.max(1, Math.ceil(cl.instalment / 2));
        heirAnswered(c, g.hh, g.kid, 'extend', cl.remaining, 10);
        return c.t(`You halved the instalments to ${c.h.fmt(cl.instalment)} a year. ${g.kid.firstName} shook your hand for a long time.`, `Taksitleri yılda ${c.h.fmt(cl.instalment)} olarak yarıya indirdin. ${g.kid.firstName} elini uzun uzun sıktı.`);
      },
      tone: 'good',
    },
    {
      id: 'forgive',
      label: (c) => c.t('Write off the rest', 'Kalan borcu sil'),
      hidden: heirIs('open'),
      resolve: (c) => {
        const g = guard(c);
        const cl = g?.hh.claim;
        if (!g || !cl || cl.state !== 'open') return '';
        const amt = cl.remaining;
        cl.state = 'forgiven';
        heirAnswered(c, g.hh, g.kid, 'forgive', amt, 20);
        return c.t(`You told ${g.kid.firstName} the ${c.h.fmt(amt)} was forgotten. ${g.kid.firstName} cried, then laughed.`, `${dat(g.kid.firstName)} ${c.h.fmt(amt)} borcun unutulduğunu söyledin. ${g.kid.firstName} önce ağladı, sonra güldü.`);
      },
      tone: 'good',
    },
    {
      id: 'amends',
      label: (c) => c.t(`Give ${c.h.fmt(heirGift(c))}`, `${c.h.fmt(heirGift(c))} destek ol`),
      hidden: heirIs('refused'),
      requires: (c) => c.p.money >= heirGift(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const g = guard(c);
        if (!g) return '';
        const gift = heirGift(c);
        c.h.money(-gift, 'family');
        g.hh.cash += gift;
        heirAnswered(c, g.hh, g.kid, 'amends', gift, 15);
        return c.t(`You gave ${g.kid.firstName} ${c.h.fmt(gift)}. "Not for the past," you said, "for now."`, `${dat(g.kid.firstName)} ${c.h.fmt(gift)} verdin. “Geçmiş için değil,” dedin, “bugün için.”`);
      },
      tone: 'good',
    },
    {
      id: 'distance',
      label: (c) => c.t('Keep your distance', 'Mesafeni koru'),
      hidden: heirIs('refused'),
      resolve: (c) => {
        const g = guard(c);
        if (!g) return '';
        heirAnswered(c, g.hh, g.kid, 'distance', undefined, -5);
        return c.t(`You thanked ${g.kid.firstName} for coming and left it there.`, `${dat(g.kid.firstName)} geldiği için teşekkür ettin ve orada bıraktın.`);
      },
    },
    {
      id: 'accept',
      label: (c) => c.t('Take the money', 'Parayı kabul et'),
      hidden: heirIs('given'),
      resolve: (c) => {
        const g = guard(c);
        const o = g?.hh.decisions[g.hh.heirDue ?? -1];
        if (!g || !o) return '';
        const amt = o.amt ?? 0;
        g.hh.cash -= amt;
        c.h.money(amt, 'family');
        heirAnswered(c, g.hh, g.kid, 'accept', amt, 4);
        return c.t(`You took the ${c.h.fmt(amt)}. "Now we are even," ${g.kid.firstName} said, smiling.`, `${c.h.fmt(amt)} aldın. “Artık ödeştik,” dedi ${g.kid.firstName}, gülümseyerek.`);
      },
    },
    {
      id: 'decline',
      label: (c) => c.t('Tell them to keep it', 'Sizde kalsın de'),
      hidden: heirIs('given'),
      resolve: (c) => {
        const g = guard(c);
        const o = g?.hh.decisions[g.hh.heirDue ?? -1];
        if (!g || !o) return '';
        heirAnswered(c, g.hh, g.kid, 'decline', o.amt, 12);
        return c.t(`You pushed the envelope back. "It was a gift then, and it is a gift now."`, `Zarfı geri ittin. “O gün hediyeydi, bugün de hediye.”`);
      },
      tone: 'good',
    },
    {
      id: 'lend2',
      label: (c) => c.t(`Lend ${c.h.fmt(heirAsk(c))}`, `${c.h.fmt(heirAsk(c))} borç ver`),
      hidden: heirIs('settled'),
      requires: (c) => c.p.money >= heirAsk(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const g = guard(c);
        if (!g) return '';
        const amt = heirAsk(c);
        c.h.money(-amt, 'familyLoanOut');
        g.hh.cash += amt;
        openClaim(c.s, g.hh, amt);
        heirAnswered(c, g.hh, g.kid, 'lend2', amt, 8);
        return c.t(`You lent ${g.kid.firstName} ${c.h.fmt(amt)}, as your family did before.`, `Ailenin bir zamanlar yaptığı gibi ${dat(g.kid.firstName)} ${c.h.fmt(amt)} borç verdin.`);
      },
      tone: 'neutral',
    },
    {
      id: 'refuse2',
      label: (c) => c.t('Say no', 'Hayır de'),
      hidden: heirIs('settled'),
      resolve: (c) => {
        const g = guard(c);
        if (!g) return '';
        heirAnswered(c, g.hh, g.kid, 'refuse2', heirAsk(c), -8);
        return c.t(`You told ${g.kid.firstName} no. The old trust between the families did not carry over.`, `${dat(g.kid.firstName)} hayır dedin. Aileler arasındaki eski güven sana geçmedi.`);
      },
    },
  ],
};

// ---------------------------------------------------------------- hooks

/** Base pack schedule: the heir's old matter first, then a household's request for help. Only into a free slot. */
export function householdSchedule(c: Ctx, current: string | null): string | null {
  if (current || c.p.jailYears > 0) return current;
  if (heirDueHousehold(c.s)) return householdHeir.id;
  if (adultLife(c) && askingHousehold(c.s)) return householdAsk.id;
  return null;
}

/** Base pack afterInherit: the heir is asked about the old matter at once, when there is someone to ask. */
export const householdAfterInherit = (s: GameState): string | null => (heirDueHousehold(s) ? householdHeir.id : null);

/** For the album: the households of the family, the living circle first, then the far and the gone. */
export function albumHouseholds(s: GameState): Household[] {
  const list = s.households?.list ?? [];
  const rank = (h: Household) => (h.archived ? 2 : h.far ? 1 : 0);
  return [...list].sort((a, z) => rank(a) - rank(z) || (z.decisions.length ? 1 : 0) - (a.decisions.length ? 1 : 0));
}

export { livingMembers };
