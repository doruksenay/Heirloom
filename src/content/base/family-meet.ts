import type { Ctx, EventDef } from '../types';
import type { Lang } from '../../engine/types';
import { ageOf } from '../../engine/context';
import { localizeEn } from '../../i18n/dialect';
import { dat, gen, wth } from '../../i18n/tr-grammar';
import { counterpartTie, familyMemory, isSelf, memoryMeeting, type MeetingKind } from '../../engine/family-memory';
import { memorySentence, met, meetHh, meetKid } from './family-memory';

/**
 * Not every meeting about an old story is a business offer (Doruk, 2026-12-14, decision 1). The other kinds of
 * meeting (engine/family-memory.ts MEETING_MIX, trial weights): a reminder of an old debt or favour, a social
 * invitation, a career chance, a romantic meeting, an old feud coming back. One event, the kind in c.vars.mk. None
 * moves money; the answer goes in the household's book as 'meet' with opt = kind:answer (album and memory read it).
 * The person is always the verified child of the one the old decision was about: nobody new is made up.
 */

const kindOf = (c: Ctx) => String(c.vars.mk ?? '') as MeetingKind;
const is = (k: MeetingKind) => (c: Ctx) => kindOf(c) !== k;

/**
 * The elder of the story in the words of the one who comes: their parent, or (Economy V2.1) their grandparent.
 * `my`: "My father" / "Babam"; `was`: "my father's" / "babamındı"; `their`: "His father" / "Babası".
 */
export function elderWords(c: Ctx, female: boolean, grand: boolean, kidFemale: boolean): { my: string; was: string; their: string } {
  if (grand)
    return female
      ? { my: c.t('My grandmother', 'Ninem'), was: c.t("my grandmother's", 'ninemindi'), their: c.t(`${kidFemale ? 'Her' : 'His'} grandmother`, 'Ninesi') }
      : { my: c.t('My grandfather', 'Dedem'), was: c.t("my grandfather's", 'dedemindi'), their: c.t(`${kidFemale ? 'Her' : 'His'} grandfather`, 'Dedesi') };
  return female
    ? { my: c.t('My mother', 'Annem'), was: c.t("my mother's", 'annemindi'), their: c.t(`${kidFemale ? 'Her' : 'His'} mother`, 'Annesi') }
    : { my: c.t('My father', 'Babam'), was: c.t("my father's", 'babamındı'), their: c.t(`${kidFemale ? 'Her' : 'His'} father`, 'Babası') };
}

function elderOf(c: Ctx) {
  const hh = meetHh(c);
  const kid = meetKid(c);
  const m = hh && kid ? familyMemory(c.s, hh, kid.id) : undefined;
  const src = m?.source;
  const q = src?.withId ? c.s.people[src.withId] ?? c.s.households?.people[src.withId] : undefined;
  const grand = !!(hh && kid && m && counterpartTie(c.s, hh, m, kid.id) === 'grandchild');
  return elderWords(c, q?.gender === 'female', grand, kid?.gender === 'female');
}

function meetText(c: Ctx): string {
  const hh = meetHh(c);
  const kid = meetKid(c);
  if (!hh || !kid) return '';
  const m = familyMemory(c.s, hh, kid.id);
  if (!m.source) return '';
  const k0 = kid.firstName;
  const a = ageOf(c.s, kid);
  const elder = elderOf(c);
  const p = elder.my;
  const grand = counterpartTie(c.s, hh, m, kid.id) === 'grandchild';
  // who they are, at first mention: "Can's son Uğur" (the verified child of the one the old story was about)
  const pn = m.source.withName ?? '';
  const kf = kid.gender === 'female';
  // Economy V2.1: the one the story was about may come in person (no grown child): first person, no "Can's son"
  const self = isSelf(m, kid.id);
  const k =
    pn && !self
      ? grand
        ? c.t(`${pn}'s grand${kf ? 'daughter' : 'son'} ${k0}`, `${gen(pn)} torunu ${k0}`)
        : c.t(`${pn}'s ${kf ? 'daughter' : 'son'} ${k0}`, `${gen(pn)} ${kf ? 'kızı' : 'oğlu'} ${k0}`)
      : k0;
  const theirParent = elder.their;
  const old = m.faded ? ' ' + c.t('It is an old story now; few still talk about it.', 'Artık eski bir hikâye; pek konuşan kalmadı.') : '';
  const tone = m.inherited;
  let now: string;
  switch (kindOf(c)) {
    case 'reminder':
      now = self
        ? tone === 'unpaid'
          ? c.t(`${k} (${a}) stopped you in the street. "That debt was mine and it was never paid. I have not forgotten it."`, `${k} (${a}) seni yolda durdurdu. “O borç benimdi ve hiç ödenmedi. Unutmadım.”`)
          : tone === 'grudge'
            ? c.t(`${k} (${a}) stopped you in the street. "I never forgot that year. I had to say it once; now I have."`, `${k} (${a}) seni yolda durdurdu. “O yılı hiç unutmadım. Bir kez söylemem gerekiyordu, şimdi söyledim.”`)
            : c.t(`${k} (${a}) stopped you in the street. "Your family stood by me that year. I never forgot it, and I wanted to thank you."`, `${k} (${a}) seni yolda durdurdu. “O yıl ailen yanımda durmuştu. Hiç unutmadım; sana teşekkür etmek istedim.”`)
        : tone === 'unpaid'
          ? c.t(`${k} (${a}) stopped you in the street. "That debt was ${elder.was} and it was never paid. I do not want it forgotten."`, `${k} (${a}) seni yolda durdurdu. “O borç ${elder.was} ve hiç ödenmedi. Unutulsun istemiyorum.”`)
          : tone === 'grudge'
            ? c.t(`${k} (${a}) stopped you in the street. "${p} never forgot that year. I had to say it once; now I have."`, `${k} (${a}) seni yolda durdurdu. “${p} o yılı hiç unutmadı. Bir kez söylemem gerekiyordu, şimdi söyledim.”`)
            : c.t(`${k} (${a}) stopped you in the street. "${p} told that story every year. We owed your family a thank-you, and I wanted to say it."`, `${k} (${a}) seni yolda durdurdu. “${p} o hikâyeyi her yıl anlatırdı. Ailene bir teşekkür borçluyduk, ben söylemek istedim.”`);
      break;
    case 'social':
      now = self
        ? c.t(
            `${k} (${a}) has invited you to dinner with the ${hh.name} family. "I have always said our families should sit at one table again."`,
            `${k} (${a}) seni ${hh.name} ailesinin akşam yemeğine çağırdı. “Hep, iki aile yeniden aynı sofraya otursun derim.”`,
          )
        : c.t(
            `${k} (${a}) has invited you to dinner with the ${hh.name} family. "${p} always said our families should sit at one table again."`,
            `${k} (${a}) seni ${hh.name} ailesinin akşam yemeğine çağırdı. “${p} hep, iki aile yeniden aynı sofraya otursun derdi.”`,
          );
      break;
    case 'career':
      now = c.t(
        `${k} (${a}) has heard about your work. "I know people in your line. If you want, I will put in a good word for you."`,
        `${k} (${a}) işini duymuş. “Senin alanında tanıdıklarım var. İstersen senin için iyi bir söz söylerim.”`,
      );
      break;
    case 'romance':
      now = c.t(
        `At a friend's dinner you sat next to ${k} (${a}). You talked until the plates were cleared, and neither of you mentioned the old story until the end.`,
        `Bir arkadaş yemeğinde ${gen(k)} (${a}) yanına düştün. Tabaklar kalkana kadar konuştunuz; eski hikâyeyi ikiniz de ancak sonunda andınız.`,
      );
      break;
    case 'feud':
      now =
        tone === 'unpaid'
          ? c.t(`Word reached ${k} (${a}) that your family still talks about the old debt. At a wedding, ${k0} would not shake your hand.`, `Ailenin eski borcu hâlâ konuştuğu ${dat(k)} (${a}) ulaşmış. Bir düğünde ${k0} elini sıkmadı.`)
          : self
            ? c.t(`At a wedding, ${k} (${a}) turned away from you. "${k0} never forgot that year," someone whispered.`, `Bir düğünde ${k} (${a}) sana sırtını döndü. “${k0} o yılı hiç unutmadı,” diye fısıldadı biri.`)
            : c.t(`At a wedding, ${k} (${a}) turned away from you. "${theirParent} never forgot that year," someone whispered.`, `Bir düğünde ${k} (${a}) sana sırtını döndü. “${theirParent} o yılı hiç unutmadı,” diye fısıldadı biri.`);
      break;
    default:
      return '';
  }
  return `${memorySentence(c.s, hh, m, c.lang)}${old} ${now}`;
}

const answer = (c: Ctx, opt: string, bond: number, closeness: number) => met(c, 'meet', bond, closeness, `${kindOf(c)}:${opt}`);

export const householdMeet: EventDef = {
  id: 'base.hh_meet',
  category: 'family',
  scheduled: true,
  noRewind: true,
  repeat: 'contextual',
  maxPerLife: 99,
  when: (c) => {
    const k = memoryMeeting(c.s)?.kind;
    return !!k && k !== 'business';
  },
  setup: (c) => {
    const mm = memoryMeeting(c.s);
    c.vars.hh = mm?.hh.id ?? '';
    c.vars.kid = mm?.kid.id ?? '';
    c.vars.mk = mm?.kind ?? '';
  },
  title: (c) => {
    const hh = meetHh(c);
    if (!hh) return '';
    switch (kindOf(c)) {
      case 'reminder':
        return c.t(`The ${hh.name} family remembers`, `${hh.name} ailesi hatırlıyor`);
      case 'social':
        return c.t(`An invitation from the ${hh.name} family`, `${hh.name} ailesinden bir davet`);
      case 'career':
        return c.t('A good word', 'İyi bir söz');
      case 'romance':
        return c.t('A long dinner', 'Uzun bir akşam yemeği');
      default:
        return c.t('An old feud', 'Eski bir husumet');
    }
  },
  text: meetText,
  choices: [
    // a reminder
    {
      id: 'talk',
      hidden: is('reminder'),
      label: (c) => c.t('Sit down and talk it over', 'Oturup konuş'),
      resolve: (c) => {
        const r = answer(c, 'talk', 10, 50);
        return r ? c.t(`You and ${r.kid.firstName} talked for an hour. The story sounds different told from their side.`, `${wth(r.kid.firstName)} bir saat konuştunuz. Hikâye onların tarafından anlatılınca başka duyuluyor.`) : '';
      },
      tone: 'good',
    },
    {
      id: 'brief',
      hidden: is('reminder'),
      label: (c) => c.t('Keep it short', 'Kısa tut'),
      resolve: (c) => {
        const r = answer(c, 'brief', 0, 20);
        return r ? c.t(`You nodded and went on your way. ${r.kid.firstName} had said what they came to say.`, `Başını salladın ve yoluna devam ettin. ${r.kid.firstName} söyleyeceğini söylemişti.`) : '';
      },
    },
    // a social invitation
    {
      id: 'go',
      hidden: is('social'),
      label: (c) => c.t('Go to dinner', 'Yemeğe git'),
      resolve: (c) => {
        const r = answer(c, 'go', 8, 55);
        if (!r) return '';
        c.h.stat('happiness', 3);
        return c.t(`A long evening at the ${r.hh.name} table. Somebody told the old story, and this time everyone laughed.`, `${r.hh.name} sofrasında uzun bir akşam. Biri eski hikâyeyi anlattı; bu kez herkes güldü.`);
      },
      tone: 'good',
    },
    {
      id: 'no',
      hidden: is('social'),
      label: (c) => c.t('Thank them, but stay home', 'Teşekkür et, gitme'),
      resolve: (c) => {
        const r = answer(c, 'no', -1, 0);
        return r ? c.t(`You thanked ${r.kid.firstName} and stayed home.`, `${dat(r.kid.firstName)} teşekkür edip evde kaldın.`) : '';
      },
    },
    // a career chance
    {
      id: 'yes',
      hidden: is('career'),
      label: (c) => c.t('Accept the good word', 'Sözü kabul et'),
      resolve: (c) => {
        const r = answer(c, 'yes', 5, 45);
        if (!r) return '';
        // the ordinary promotion rules decide (years at the level, one promotion a year, ranked ladders)
        return c.h.promote()
          ? c.t(`${r.kid.firstName}'s word reached the right desk. You were promoted to ${c.h.jobTitle()}.`, `${gen(r.kid.firstName)} sözü doğru masaya ulaştı. ${c.h.jobTitle()} oldun.`)
          : c.t(`${r.kid.firstName} put in a good word. Nothing moved this year, but people know your name now.`, `${r.kid.firstName} senin için iyi bir söz söyledi. Bu yıl bir şey değişmedi, ama artık adını bilen var.`);
      },
      tone: 'good',
    },
    {
      id: 'decline',
      hidden: is('career'),
      label: (c) => c.t('Thank them, you will manage', 'Teşekkür et, kendin hallet'),
      resolve: (c) => {
        const r = answer(c, 'no', 0, 15);
        return r ? c.t(`You thanked ${r.kid.firstName}; you would rather get there on your own.`, `${dat(r.kid.firstName)} teşekkür ettin; oraya kendi başına varmayı tercih ediyorsun.`) : '';
      },
    },
    // a romantic meeting
    {
      id: 'again',
      hidden: is('romance'),
      label: (c) => c.t('Ask to see them again', 'Yeniden görüşmek iste'),
      resolve: (c) => {
        const r = answer(c, 'yes', 6, 60);
        if (!r) return '';
        const rel = c.p.relations.find((x) => x.personId === r.kid.id);
        if (rel && rel.kind === 'friend') c.h.setKind(r.kid.id, 'partner');
        return c.t(`${r.kid.firstName} said yes. Your families will have something new to talk about.`, `${r.kid.firstName} evet dedi. Ailelerin artık konuşacak yeni bir şeyi var.`);
      },
      tone: 'good',
    },
    {
      id: 'friends',
      hidden: is('romance'),
      label: (c) => c.t('Leave it at a pleasant evening', 'Güzel bir akşam olarak kalsın'),
      resolve: (c) => {
        const r = answer(c, 'no', 2, 30);
        return r ? c.t(`A pleasant evening, nothing more. You and ${r.kid.firstName} parted as friends.`, `Güzel bir akşamdı, o kadar. ${wth(r.kid.firstName)} arkadaş olarak ayrıldınız.`) : '';
      },
    },
    // an old feud
    {
      id: 'amends',
      hidden: is('feud'),
      label: (c) => c.t('Go over and make peace', 'Yanına git, barış'),
      resolve: (c) => {
        const r = answer(c, 'amends', 10, 40);
        return r ? c.t(`You crossed the room and held out your hand. After a long moment, ${r.kid.firstName} took it.`, `Salonu geçip elini uzattın. Uzun bir an sonra ${r.kid.firstName} elini sıktı.`) : '';
      },
      tone: 'good',
    },
    {
      id: 'firm',
      hidden: is('feud'),
      label: (c) => c.t('Stand your ground', 'Geri adım atma'),
      resolve: (c) => {
        const r = answer(c, 'firm', -6, 0);
        return r ? c.t(`You did not move. The ${r.hh.name} family left the wedding early.`, `Yerinden kıpırdamadın. ${r.hh.name} ailesi düğünden erken ayrıldı.`) : '';
      },
      tone: 'bad',
    },
    {
      id: 'ignore',
      hidden: is('feud'),
      label: (c) => c.t('Let it pass', 'Görmezden gel'),
      resolve: (c) => {
        const r = answer(c, 'ignore', -2, 0);
        return r ? c.t('You let it pass. The music went on.', 'Görmezden geldin. Müzik devam etti.') : '';
      },
    },
  ],
};

/** The album's line for a meeting of another kind ("In 2097 Mert went to dinner with Uğur."). */
export function meetAlbumWords(lang: Lang, countryId: string, y: number, by: string, w: string, opt: string): string {
  const t = (en: string, tr: string) => (lang === 'tr' ? tr : localizeEn(en, countryId));
  switch (opt) {
    case 'reminder:talk':
      return t(`In ${y} ${by} talked it over with ${w}.`, `${y} yılında ${by} bunu ${wth(w)} konuştu.`);
    case 'reminder:brief':
      return t(`In ${y} ${w} reminded ${by} of it.`, `${y} yılında ${w}, ${dat(by)} bunu hatırlattı.`);
    case 'social:go':
      return t(`In ${y} ${by} went to dinner with ${w}'s family.`, `${y} yılında ${by}, ${gen(w)} ailesinin yemeğine gitti.`);
    case 'social:no':
      return t(`In ${y} ${by} turned down ${w}'s dinner invitation.`, `${y} yılında ${by}, ${gen(w)} yemek davetine gitmedi.`);
    case 'career:yes':
      return t(`In ${y} ${w} put in a good word for ${by}.`, `${y} yılında ${w}, ${by} için iyi bir söz söyledi.`);
    case 'career:no':
      return t(`In ${y} ${by} thanked ${w} for the offer of a good word.`, `${y} yılında ${by}, ${gen(w)} iyi söz teklifine teşekkür etti.`);
    case 'romance:yes':
      return t(`In ${y} ${by} and ${w} began to see each other.`, `${y} yılında ${by} ile ${w} görüşmeye başladı.`);
    case 'romance:no':
      return t(`In ${y} ${by} and ${w} met at a dinner and parted as friends.`, `${y} yılında ${by} ile ${w} bir yemekte tanıştı, arkadaş olarak ayrıldı.`);
    case 'feud:amends':
      return t(`In ${y} the old feud came back, and ${by} made peace with ${w}.`, `${y} yılında eski husumet yeniden açıldı; ${by}, ${wth(w)} barıştı.`);
    case 'feud:firm':
      return t(`In ${y} the old feud came back; ${by} stood their ground against ${w}.`, `${y} yılında eski husumet yeniden açıldı; ${by}, ${dat(w)} karşı geri adım atmadı.`);
    default:
      return t(`In ${y} the old feud came back between ${by} and ${w}.`, `${y} yılında ${by} ile ${w} arasında eski husumet yeniden açıldı.`);
  }
}
