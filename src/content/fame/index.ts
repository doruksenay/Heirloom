import { lifestyleOf } from '../../engine/economy';
import { lastJobOf } from '../../engine/context';
import { titleFor } from '../../engine/careers';
import { allJobs } from '../registry';
import type { ActivityDef, ChoiceDef, ContentPack, Ctx, EventDef } from '../types';
import type { GameState, Player } from '../../engine/types';
import { aOrAn, cap, gen, wage, earn } from '../base/util';
import { fameLevel, fameState, fameTitle, gainFans, isFameTitle, isPath, loseFans, pathOrLast, payingFans, peekFame, songTitle, type FamePath } from './state';
import { byPath, compact, fameOf, free, hadPath, hasPath, reopenPath } from './util';
import { moreFameEvents } from './events-more';
import { lateFameEvents } from './events-late';
import { fixedWeight } from '../base/quick-event';
import { moreFameActivities } from './activities-more';
import { rotateWith, say, sayWith, type Pair } from '../base/lines';
import { bandNameEvent } from '../base/street-fame';
import { fameLaterActivities, fameLaterEvents, fameLaterGoals, lifetimeAwardDue } from './later';
import { withFameRepeat } from './repeat';
import { fameExtraEvents } from './events-extra';
import { because, locks } from '../locks';
import { needActing, needFame, needFans, needMusic, needPath, needSocial } from './util';

// "Fame" expansion: music, social media and acting careers, the single-player side of Popmundo.
// Builds on the free first steps (base/street-fame.ts: busking, open mics, posting videos, a local band, a small
// following). Both use the same state in p.ext.fame, so the pack picks up the free path, fans and band; without the
// pack the free following levels off (FREE_FAN_CAP). This pack sells the depth: songs and albums, record deals, gigs
// and tours, acting, awards, scandals, podcasts and the family stage name.
export const FAME_ENTITLEMENT = 'pack.fame';

/** Tour ladder: cities, fans needed to get booked. */
export const TOURS = [
  { cities: 5, fans: 10_000, name: 'regional mini-tour', pitch: 'Five cities, a borrowed van and a merch box you packed yourself.', done: 'You played five sweaty clubs and sold out of T-shirts in two.',
    nameTr: 'bölgesel mini turne', pitchTr: 'Beş şehir, ödünç bir minibüs ve kendi elinle doldurduğun bir koli tişört.', doneTr: 'Beş ter kokulu kulüpte çaldın, tişörtler daha ikinci şehirde bitti.' },
  { cities: 10, fans: 30_000, name: 'national club tour', pitch: 'Ten cities across the country. Real venues, a real sound engineer.', done: 'Ten cities, ten encores. People knew the words.',
    nameTr: 'ulusal kulüp turnesi', pitchTr: 'Ülkenin dört bir yanında on şehir. Gerçek mekânlar, gerçek bir ses teknisyeni.', doneTr: 'On şehir, on bis. İnsanlar sözleri ezbere biliyordu.' },
  { cities: 20, fans: 100_000, name: 'theater tour', pitch: 'Twenty cities with seats, lighting rigs and a tour manager who never sleeps.', done: 'Twenty theaters, twenty standing ovations, one lost suitcase.',
    nameTr: 'tiyatro turnesi', pitchTr: 'Koltuklu salonlar, ışık sistemleri ve hiç uyumayan bir turne menajeriyle yirmi şehir.', doneTr: 'Yirmi tiyatro, yirmi ayakta alkış, bir kayıp bavul.' },
  { cities: 30, fans: 300_000, name: 'arena tour', pitch: 'Thirty cities, thirty nights, one tour bus with a broken toilet.', done: 'Thirty arenas. You cannot remember which city you are in.',
    nameTr: 'arena turnesi', pitchTr: 'Otuz şehir, otuz gece ve tuvaleti bozuk tek bir turne otobüsü.', doneTr: 'Otuz arena. Hangi şehirde olduğunu artık hatırlamıyorsun.' },
  { cities: 50, fans: 1_000_000, name: 'world tour', pitch: 'Fifty cities on five continents. Stadiums. Private jet. Your face on buildings.', done: 'You played fifty cities around the world. A stadium in another continent sang your song back to you.',
    nameTr: 'dünya turnesi', pitchTr: 'Beş kıtada elli şehir. Stadyumlar. Özel jet. Binalarda kocaman suratın.', doneTr: 'Dünya çapında elli şehirde çaldın. Başka bir kıtadaki koca bir stadyum şarkını sana geri söyledi.' },
] as const;

/** Years "Chase fame" stays closed after you said "Not yet", and after you retired from the spotlight. */
export const FAME_LATER_YEARS = 8;
export const FAME_QUIT_YEARS = 5;
/** Too old to start a fame career from scratch (comebacks and reunions still happen). */
export const FAME_START_MAX_AGE = 60;
const since = (c: Ctx, flag: string) => (flag in c.p.flags ? c.s.year - c.p.flags[flag] : Infinity);
/** "Chase fame" is open: no path yet, not just declined, not just retired. */
export const canStartFame = (c: Ctx) => !hasPath(c) && since(c, 'fame_later') >= FAME_LATER_YEARS && since(c, 'fame_quit') >= FAME_QUIT_YEARS;

function nextTour(f: { tours?: number }) {
  const done = f.tours ?? 0;
  return done < TOURS.length ? TOURS[done] : TOURS[TOURS.length - 1]; // after the world tour, repeat it
}

/** Years between tour offers while the ladder goes on, and between the repeats after the world tour. */
export const TOUR_GAP = 2;
export const TOUR_REPEAT_GAP = 5;
/** Years between award nominations; each one after the first also needs new work (awardDue). */
export const AWARD_GAP = 4;
/** New work a further nomination needs: this many more roles (acting), this much more Fame (social). */
export const AWARD_MORE_ROLES = 3;
export const AWARD_MORE_FAME = 10;

/**
 * The work deserves a nomination: Fame 55+ and, per path, something new since the last one (a good album out within
 * the last year; three more roles; ten more Fame). `n` is the number of nominations this life had.
 */
export function awardDue(c: Ctx): boolean {
  const f = peekFame(c.p);
  if (!f?.path || fameLevel(f.fans) < 55) return false;
  const n = c.p.eventCount?.['fame.award'] ?? 0;
  if (f.path === 'acting') return f.roles >= 3 + AWARD_MORE_ROLES * n;
  if (f.path === 'social') return fameLevel(f.fans) >= 55 + AWARD_MORE_FAME * n;
  return f.albums.some((a) => a.quality >= 70 && c.s.year - a.year <= 1);
}

const yearsSince = (c: Ctx, id: string) => {
  const at = c.p.eventLastAge[id];
  return at === undefined ? Infinity : c.age - at;
};

/**
 * Fame's milestones (Doruk's decision 3: the chance is guaranteed, success is not). The engine asks only in a year
 * whose scheduled slot is still free, so a clash with another moment just moves the offer to a later year; the
 * conditions still hold then, so nothing is lost. Order: the lifetime award (once, late), the next tour, a nomination.
 */
export function fameLateSchedule(c: Ctx): string | null {
  const f = peekFame(c.p);
  if (!f || !free(c)) return null;
  const lifetime = lifetimeAwardDue(c);
  if (lifetime) return lifetime;
  if (f.path === 'music') {
    const gap = (f.tours ?? 0) >= TOURS.length ? TOUR_REPEAT_GAP : TOUR_GAP;
    if (f.fans >= nextTour(f).fans && yearsSince(c, 'fame.tour') >= gap) return 'fame.tour';
  }
  if (yearsSince(c, 'fame.award') >= AWARD_GAP && awardDue(c)) return 'fame.award';
  return null;
}


/** Picking a path can happen more than once in a life (after quitting or "not yet"), so each has a few lines. */
const PATH_LINES: Record<FamePath, Pair[]> = {
  music: [
    ['You decided to become a musician. Your neighbors decided to buy earplugs.', 'Müzisyen olmaya karar verdin. Komşuların da kulak tıkacı almaya karar verdi.'],
    ['You decided to make music. You wrote your first song that night; it rhymed "heart" with "heart".', 'Müzik yapmaya karar verdin. İlk şarkını o gece yazdın; "kalp" ile "kalp" kafiyeliydi.'],
    ['You bought a second-hand guitar and announced you were a musician now. The guitar had other plans for its strings.', 'İkinci el bir gitar alıp artık müzisyen olduğunu ilan ettin. Gitarın telleri başka fikirdeydi.'],
    ['Music it is. You practised in the bathroom, where the echo is kindest.', 'Kararın müzikten yana. Yankının en merhametli olduğu yerde, banyoda çalışmaya başladın.'],
  ],
  social: [
    ['You decided to become a content creator. You bought a ring light the same day.', 'İçerik üreticisi olmaya karar verdin. Aynı gün bir halka ışık aldın.'],
    ['You decided to become a content creator. Your first video was about deciding to become a content creator.', 'İçerik üreticisi olmaya karar verdin. İlk videon, içerik üreticisi olmaya karar vermen üzerineydi.'],
    ['You opened accounts on every platform and spent a whole evening choosing a username.', 'Bütün platformlarda hesap açtın ve bütün bir akşamı kullanıcı adı seçerek geçirdin.'],
    ['Social media it is. You now say "hey guys" to an empty room every morning.', 'Kararın sosyal medyadan yana. Artık her sabah boş bir odaya "Selam millet" diyorsun.'],
  ],
  acting: [
    ['You decided to become an actor. You practiced crying in the mirror for an hour.', 'Oyuncu olmaya karar verdin. Bir saat boyunca aynanın karşısında ağlama çalıştın.'],
    ['You decided to become an actor and started reading the bus timetable out loud, with feeling.', 'Oyuncu olmaya karar verdin ve otobüs saatlerini yüksek sesle, duygu katarak okumaya başladın.'],
    ['Acting it is. You signed up with an agency whose office is above a launderette.', 'Kararın oyunculuktan yana. Ofisi bir çamaşırhanenin üstünde olan bir ajansa kaydoldun.'],
    ['You decided to act. You had headshots taken; in all of them you look slightly surprised.', 'Oyuncu olmaya karar verdin. Vesikalık fotoğraflar çektirdin; hepsinde hafif şaşırmış görünüyorsun.'],
  ],
};
const FAME_LATER: Pair[] = [
  ['You decided fame can wait. It will be a while before you think about it again.', 'Şöhret biraz bekleyebilir dedin. Bir süre aklına bile gelmeyecek.'],
  ['You put the dream on a shelf, next to the guitar you never learned. Not now.', 'Hayalini, hiç çalmayı öğrenmediğin gitarın yanına, rafa kaldırdın. Şimdi değil.'],
  ['Fame can find you later. Right now you have a life to get on with.', 'Şöhret seni sonra da bulur. Şu an yaşaman gereken bir hayat var.'],
  ['You thought about it for a whole afternoon and decided normal is underrated.', 'Bütün bir öğleden sonra düşündün ve sıradan bir hayatın hakkının verilmediğine karar verdin.'],
];

function choosePath(path: FamePath): ChoiceDef {
  return {
    id: path,
    label: (c) => ({ music: c.t('Music', 'Müzik'), social: c.t('Social media', 'Sosyal medya'), acting: c.t('Acting', 'Oyunculuk') })[path],
    resolve: (c) => {
      const f = fameState(c.p);
      f.path = path;
      f.lastActiveYear = c.s.year;
      c.h.stat('happiness', 5);
      return say(c, `fame.path.${path}`, PATH_LINES[path]);
    },
    tone: 'big',
  };
}

/** Band members who are still alive (a band can outlive a drummer). */
const bandAlive = (c: Ctx) => (peekFame(c.p)?.band?.members ?? []).filter((id) => c.s.people[id] && c.s.people[id].deathYear === undefined);

const BRANDS = ['a suspicious energy drink', 'a teeth-whitening pen', 'a crypto app', 'a meal-kit company', 'a luxury hotel'];
const BRANDS_TR = ['şüpheli bir enerji içeceği', 'bir diş beyazlatma kalemi', 'bir kripto uygulaması', 'bir hazır yemek kiti şirketi', 'lüks bir otel'];
/** Genitive forms for "___ reklamını yaptın". */
const BRANDS_TR_GEN = ['şüpheli bir enerji içeceğinin', 'bir diş beyazlatma kaleminin', 'bir kripto uygulamasının', 'bir hazır yemek kiti şirketinin', 'lüks bir otelin'];

// ------------------------------------------------------------------ events
const events: EventDef[] = [
  {
    id: 'fame.choose_path',
    category: 'fame',
    scheduled: true,
    title: (c) => c.t('You want to be famous. But for what?', 'Ünlü olmak istiyorsun. Peki ama neyle?'),
    text: (c) => c.t('Every path starts small. Some end on billboards.', 'Her yol küçük başlar. Bazıları dev reklam panolarında biter.'),
    choices: [
      choosePath('music'),
      choosePath('social'),
      choosePath('acting'),
      {
        id: 'later',
        label: (c) => c.t('Not yet', 'Şimdi değil'),
        resolve: (c) => {
          c.h.flag('fame_later'); // closes "Chase fame" for a few years
          return say(c, 'fame.path.later', FAME_LATER);
        },
      },
    ],
  },
  // naming the band moved to the free game in round 4; the old id stays as a never-random alias for open saves
  { ...bandNameEvent, id: 'fame.band_name', scheduled: true },
  {
    id: 'fame.label_offer',
    category: 'fame',
    minAge: 16,
    maxAge: 60,
    once: true,
    when: (c) => isPath(c, 'music') && !fameState(c.p).label && fameState(c.p).fans >= 5000,
    setup: (c) => {
      c.vars.advance = wage(c, c.rng.int(20000, 80000));
    },
    title: (c) => c.t('A record label wants to sign you.', 'Bir plak şirketi seninle anlaşmak istiyor.'),
    text: (c) =>
      c.t(
        `The major label offers a ${c.h.fmt(Number(c.vars.advance))} advance. A small indie label offers creative freedom and free pizza.`,
        `Büyük plak şirketi ${c.h.fmt(Number(c.vars.advance))} avans teklif ediyor. Küçük bir bağımsız şirket ise yaratıcı özgürlük ve bedava pizza.`,
      ),
    choices: [
      {
        id: 'major',
        label: (c) => c.t('Sign with the major label', 'Büyük şirketle anlaş'),
        badge: 'Big money',
        resolve: (c) => {
          const f = fameState(c.p);
          f.label = 'major';
          c.h.money(Number(c.vars.advance));
          gainFans(c, f, f.fans * 0.5);
          return c.t(
            `You signed with a major label and got a ${c.h.fmt(Number(c.vars.advance))} advance. A man in sunglasses now calls you "kid".`,
            `Büyük bir plak şirketiyle anlaştın ve ${c.h.fmt(Number(c.vars.advance))} avans aldın. Güneş gözlüklü bir adam artık sana "evlat" diyor.`,
          );
        },
        tone: 'big',
      },
      {
        id: 'indie',
        label: (c) => c.t('Go with the indie label', 'Bağımsız şirketi seç'),
        resolve: (c) => {
          const f = fameState(c.p);
          f.label = 'indie';
          c.h.stat('happiness', 6);
          gainFans(c, f, f.fans * 0.2);
          return c.t('You signed with the indie label. The pizza was excellent.', 'Bağımsız şirketle anlaştın. Pizza gerçekten efsaneydi.');
        },
        tone: 'good',
      },
      { id: 'self', label: (c) => c.t('Stay independent', 'Bağımsız kal'), resolve: (c) => c.t('You turned both labels down. You will do it your way.', 'İki şirketi de geri çevirdin. Bu işi kendi bildiğin gibi yapacaksın.') },
    ],
  },
  {
    id: 'fame.viral_song',
    category: 'fame',
    cooldown: 6,
    when: (c) => isPath(c, 'music') && fameState(c.p).songs.some((s) => s.released && s.quality >= 72 && c.s.year - s.year <= 2),
    setup: (c) => {
      const song = fameState(c.p).songs.filter((s) => s.released && s.quality >= 72).pop()!;
      c.vars.title = song.title;
    },
    text: '',
    apply: (c) => {
      const f = fameState(c.p);
      const g = gainFans(c, f, f.fans * 2 + 20000);
      c.h.stat('happiness', 10);
      c.h.achieve('viral');
      return c.t(
        `"${c.vars.title}" blew up on short videos. ${compact(c, g)} new fans in a month. Strangers sing it at you on the bus.`,
        `"${c.vars.title}" kısa videolarda patladı. Bir ayda ${compact(c, g)} yeni hayran. Otobüste yabancılar şarkını sana söylüyor.`,
      );
    },
    tone: 'big',
  },
  {
    id: 'fame.paparazzi',
    category: 'fame',
    cooldown: 3,
    when: (c) => fameOf(c) >= 50 && free(c),
    title: (c) => c.t('Paparazzi are waiting outside your favorite café.', 'En sevdiğin kafenin önünde paparaziler bekliyor.'),
    text: (c) =>
      c.p.countryId === 'tr'
        ? c.t("You have no make-up, yesterday's clothes and a simit in your hand.", 'Makyaj yok, üstünde dünkü kıyafetler, elinde bir simit.')
        : c.t("You have no make-up, yesterday's clothes and a half-eaten croissant in your hand.", 'Makyaj yok, üstünde dünkü kıyafetler, elinde yarısı yenmiş bir kruvasan.'),
    choices: [
      {
        id: 'smile',
        label: (c) => c.t('Smile and wave', 'Gülümse ve el salla'),
        resolve: (c) => {
          gainFans(c, fameState(c.p), 2000);
          return c.t('You smiled and waved. "Down to earth" became your headline.', 'Gülümseyip el salladın. Ertesi gün manşet: "Ne kadar da mütevazı!"');
        },
      },
      {
        id: 'shove',
        label: (c) => c.t('Shove the camera away', 'Kamerayı it'),
        badge: 'Risky',
        resolve: (c) => {
          const f = fameState(c.p);
          if (c.rng.chance(0.5)) {
            f.scandals++;
            const lost = loseFans(f, 0.12);
            return c.t(
              `The photo of you shoving a photographer was everywhere. You lost ${compact(c, lost)} fans.`,
              `Fotoğrafçıyı ittiğin kare her yerdeydi. ${compact(c, lost)} hayran kaybettin.`,
            );
          }
          return c.t('You pushed the camera away. Weirdly, people loved it.', 'Kamerayı ittin. Nedense insanlar bayıldı.');
        },
      },
      { id: 'hide', label: (c) => c.t('Hide behind the menu', 'Menünün arkasına saklan'), resolve: (c) => c.t('You hid behind the menu for two hours. The waiter kept bringing tea.', 'İki saat menünün arkasında saklandın. Garson durmadan çay getirdi.') },
    ],
  },
  {
    id: 'fame.scandal',
    category: 'fame',
    cooldown: 7,
    when: (c) => fameOf(c) >= 40,
    title: (c) => c.t('Your old posts from ten years ago have resurfaced.', 'On yıl önceki eski paylaşımların gün yüzüne çıktı.'),
    text: (c) => c.t('They are... not great. Your name is trending for the wrong reasons.', 'Pek... iç açıcı değiller. Adın yanlış sebeplerle gündemde.'),
    choices: [
      {
        id: 'apologize',
        label: (c) => c.t('Post a sincere apology', 'İçten bir özür paylaş'),
        resolve: (c) => {
          const f = fameState(c.p);
          f.scandals++;
          const lost = loseFans(f, 0.08);
          return c.t(`You apologized. Most people moved on. You lost ${compact(c, lost)} fans.`, `Özür diledin. Çoğu kişi konuyu kapattı. ${compact(c, lost)} hayran kaybettin.`);
        },
      },
      {
        id: 'double',
        label: (c) => c.t('Double down', 'Geri adım atma'),
        badge: 'Risky',
        resolve: (c) => {
          const f = fameState(c.p);
          f.scandals++;
          if (c.rng.chance(0.35)) {
            const g = gainFans(c, f, f.fans * 0.2);
            return c.t(
              `You doubled down. Somehow you gained ${compact(c, g)} fans. The internet is a strange place.`,
              `Arkasında durdun. Nasıl olduysa ${compact(c, g)} hayran kazandın. İnternet tuhaf bir yer.`,
            );
          }
          const lost = loseFans(f, 0.35);
          c.h.stat('happiness', -10);
          return c.t(
            `You doubled down. It went very badly. You lost ${compact(c, lost)} fans and two sponsors.`,
            `Arkasında durdun. Çok kötü oldu. ${compact(c, lost)} hayran ve iki sponsor kaybettin.`,
          );
        },
      },
      {
        id: 'silent',
        label: (c) => c.t('Go silent for a while', 'Bir süre ortadan kaybol'),
        resolve: (c) => {
          const lost = loseFans(fameState(c.p), 0.15);
          return c.t(`You logged off for three months. It blew over, but ${compact(c, lost)} fans left.`, `Üç ay internete girmedin. Fırtına dindi ama ${compact(c, lost)} hayran gitti.`);
        },
      },
    ],
  },
  {
    id: 'fame.award',
    category: 'fame',
    // a milestone (repair PR, Doruk's decision 3): the nomination comes through fameLateSchedule when the work earns
    // it, not from the random draw; winning is still a roll
    scheduled: true,
    when: awardDue,
    title: (c) => c.t('You have been nominated for a major award!', 'Büyük bir ödüle aday gösterildin!'),
    text: (c) => c.t('The ceremony is next month. Your outfit costs more than your first car.', 'Tören gelecek ay. Kıyafetin ilk arabandan pahalı.'),
    choices: [
      {
        id: 'attend',
        label: (c) => c.t(`Attend and hope (outfit and travel: ${c.h.fmt(wage(c, 3000))})`, `Git ve umut et (kıyafet ve yol: ${c.h.fmt(wage(c, 3000))})`),
        resolve: (c) => {
          const f = fameState(c.p);
          c.h.money(-wage(c, 3000));
          if (c.rng.chance(0.35)) {
            f.awards++;
            gainFans(c, f, f.fans * 0.3);
            c.h.achieve('award');
            const path = f.path ?? 'music';
            const trophy = { music: 'Golden Record', social: 'Creator of the Year award', acting: 'Best Performance statuette' }[path];
            // Turkish: plain form for sentences, possessive form after "Ada'nın ..."
            const trophyTr = { music: 'Altın Plak', social: 'Yılın İçerik Üreticisi ödülü', acting: 'En İyi Performans heykelciği' }[path];
            const trophyTrPoss = { music: 'Altın Plağı', social: 'Yılın İçerik Üreticisi Ödülü', acting: 'En İyi Performans Heykelciği' }[path];
            c.h.addHeirloom(
              'trophy',
              c.t(`${c.p.firstName}'s ${trophy}`, `${gen(c.p.firstName)} ${trophyTrPoss}`),
              c.t(`${c.p.firstName} won it on stage in ${c.s.year}.`, `${c.p.firstName} bunu ${c.s.year} yılında sahnede kazandı.`),
            );
            // remember it, so collectors can come knocking (fame.trophy_auction), even generations later
            f.trophyUids = [...(f.trophyUids ?? []), c.s.dynasty.heirlooms[c.s.dynasty.heirlooms.length - 1].uid];
            c.h.stat('happiness', 15);
            return c.t(
              `You won! You forgot everyone's name in your speech except your grandmother's. The ${trophy} goes on the family shelf.`,
              `Kazandın! Konuşmanda ninen dışında herkesin adını unuttun. ${cap(trophyTr)} artık ailenin vitrininde.`,
            );
          }
          c.h.stat('happiness', -3);
          return c.t('You did not win. You clapped so hard for the winner that it became a meme.', 'Kazanamadın. Kazananı öyle coşkuyla alkışladın ki capsi oldun.');
        },
      },
      { id: 'skip', label: (c) => c.t('Skip it', 'Gitme'), resolve: (c) => c.t('You skipped the ceremony and watched it in pajamas.', 'Töreni pijamalarınla evden izledin.') },
    ],
  },
  {
    id: 'fame.bandmate_quits',
    category: 'fame',
    cooldown: 6,
    maxAge: 85,
    when: (c) => bandAlive(c).length > 0,
    setup: (c) => {
      c.vars.pid = c.rng.pick(bandAlive(c));
    },
    title: (c) => {
      const n = c.h.person(String(c.vars.pid)).firstName;
      return c.t(`${n} wants to leave the band.`, `${n} gruptan ayrılmak istiyor.`);
    },
    text: (c) => c.t(`Creative differences. Also, ${c.h.he(c.h.person(String(c.vars.pid)))} wants a salary.`, 'Sanatsal görüş ayrılıkları. Bir de maaş istiyor.'),
    choices: [
      {
        id: 'convince',
        label: (c) => c.t(`Convince ${c.h.person(String(c.vars.pid)).gender === 'female' ? 'her' : 'him'} to stay`, 'Kalması için ikna et'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.closeness(String(c.vars.pid), 8);
            const n = c.h.person(String(c.vars.pid)).firstName;
            return c.t(`${n} agreed to stay. For now.`, `${n} kalmayı kabul etti. Şimdilik.`);
          }
          fameState(c.p).band!.members = fameState(c.p).band!.members.filter((m) => m !== c.vars.pid);
          const n = c.h.person(String(c.vars.pid)).firstName;
          return c.t(`${n} left anyway and started a rival band.`, `${n} yine de ayrıldı ve rakip bir grup kurdu.`);
        },
      },
      {
        id: 'solo',
        label: (c) => c.t('Break up the band and go solo', 'Grubu dağıt, solo kariyere geç'),
        badge: 'Big change',
        resolve: (c) => {
          const f = fameState(c.p);
          const name = f.band!.name;
          f.band = null;
          f.oldBand = name;
          loseFans(f, 0.1);
          return c.t(`${name} broke up. Your solo career starts now.`, `${name} dağıldı. Solo kariyerin şimdi başlıyor.`);
        },
      },
    ],
  },
  {
    id: 'fame.brand_deal',
    category: 'fame',
    cooldown: 3,
    when: (c) => isPath(c, 'social') && fameState(c.p).fans >= 20000,
    setup: (c) => {
      c.vars.amt = wage(c, Math.min(200000, fameState(c.p).fans * 0.4));
      const bi = c.rng.int(0, BRANDS.length - 1); // same single RNG call as rng.pick(BRANDS)
      c.vars.brand = BRANDS[bi];
      c.vars.bi = bi;
    },
    title: (c) =>
      c.lang === 'tr'
        ? `${cap(BRANDS_TR[Number(c.vars.bi)])} sana reklam teklif ediyor.`
        : `${String(c.vars.brand)[0].toUpperCase()}${String(c.vars.brand).slice(1)} wants you to promote them.`,
    text: (c) => c.t(`They offer ${c.h.fmt(Number(c.vars.amt))} for three posts.`, `Üç paylaşım için ${c.h.fmt(Number(c.vars.amt))} veriyorlar.`),
    choices: [
      {
        id: 'take',
        label: (c) => c.t('Take the money', 'Parayı al'),
        resolve: (c) => {
          c.h.money(Number(c.vars.amt));
          const brandTr = BRANDS_TR_GEN[Number(c.vars.bi)];
          if (c.rng.chance(0.3)) {
            const lost = loseFans(fameState(c.p), 0.1);
            return c.t(
              `You promoted ${c.vars.brand}. Your fans called you a sellout and ${compact(c, lost)} unfollowed.`,
              `${cap(brandTr)} reklamını yaptın. Hayranların sana "satılmış" dedi ve ${compact(c, lost)} kişi takibi bıraktı.`,
            );
          }
          return c.t(
            `You promoted ${c.vars.brand} and earned ${c.h.fmt(Number(c.vars.amt))}.`,
            `${cap(brandTr)} reklamını yaptın ve ${c.h.fmt(Number(c.vars.amt))} kazandın.`,
          );
        },
      },
      {
        id: 'decline',
        label: (c) => c.t('Decline', 'Reddet'),
        resolve: (c) => {
          gainFans(c, fameState(c.p), 1000);
          return c.t('You turned the deal down and told your fans why. They respected it.', 'Anlaşmayı reddettin ve nedenini hayranlarına anlattın. Saygı duydular.');
        },
      },
    ],
  },
  {
    // Staged tours: each one unlocks after the previous is done and the fan base is big enough.
    id: 'fame.tour',
    category: 'fame',
    // a milestone: offered through fameLateSchedule once the fan base is big enough, not left to the random draw
    scheduled: true,
    when: (c) => {
      if (!isPath(c, 'music') || !free(c)) return false;
      const t = nextTour(fameState(c.p));
      return !!t && fameState(c.p).fans >= t.fans;
    },
    setup: (c) => {
      const f = fameState(c.p);
      const t = nextTour(f)!;
      c.vars.tier = TOURS.indexOf(t);
      c.vars.repeat = (f.tours ?? 0) >= TOURS.length ? 1 : 0;
    },
    title: (c) => {
      const t = TOURS[Number(c.vars.tier)];
      if (c.lang === 'tr')
        return c.vars.repeat ? `Hayranların ${t.cities} şehirlik bir ${t.nameTr} daha istiyor.` : `Menajerin ${t.cities} şehirlik bir ${t.nameTr} ayarladı.`;
      return c.vars.repeat ? `Your fans want another ${t.cities}-city ${t.name}.` : `Your manager has booked a ${t.cities}-city ${t.name}.`;
    },
    text: (c) => c.t(TOURS[Number(c.vars.tier)].pitch, TOURS[Number(c.vars.tier)].pitchTr),
    choices: [
      {
        id: 'go',
        label: (c) => c.t(`Go on the ${TOURS[Number(c.vars.tier)].cities}-city tour`, `${TOURS[Number(c.vars.tier)].cities} şehirlik turneye çık`),
        resolve: (c) => {
          const f = fameState(c.p);
          const t = TOURS[Number(c.vars.tier)];
          // a tour booked right at the edge of your fan base can play to half-empty rooms
          const shaky = f.fans < t.fans * 1.5 && c.rng.chance(0.25);
          const pay = wage(c, Math.min(5_000_000, f.fans * 0.02 * t.cities) * (shaky ? 0.45 : 1));
          c.h.money(pay);
          const g = gainFans(c, f, f.fans * (shaky ? 0.04 : 0.08 + t.cities / 250));
          c.h.stat('health', -Math.ceil(2 + t.cities / 6));
          c.h.stat('happiness', shaky ? -3 : 6);
          const partner = c.h.partner();
          if (partner) c.h.closeness(partner.person.id, -Math.ceil(t.cities / 5));
          if (!c.vars.repeat) f.tours = (f.tours ?? 0) + 1;
          if (t.cities === 50) c.h.achieve('world_tour');
          if (c.lang === 'tr') {
            const stageTr = c.vars.repeat ? '' : ` Turne ${Number(c.vars.tier) + 1}/${TOURS.length} tamamlandı.`;
            return shaky
              ? `${cap(t.nameTr)} bazı şehirlerde yarı boş salonlara çaldı. Yine de ${c.h.fmt(pay)} ve ${compact(c, g)} hayran kazandırdı.${stageTr}`
              : `${t.doneTr} Turne ${c.h.fmt(pay)} ve ${compact(c, g)} yeni hayran getirdi.${stageTr}`;
          }
          const stage = c.vars.repeat ? '' : ` Tour ${Number(c.vars.tier) + 1} of ${TOURS.length} done.`;
          return shaky
            ? `The ${t.name} played to half-empty rooms in some cities. It still earned ${c.h.fmt(pay)} and ${compact(c, g)} fans.${stage}`
            : `${t.done} The tour earned ${c.h.fmt(pay)} and ${compact(c, g)} new fans.${stage}`;
        },
        tone: 'good',
      },
      { id: 'rest', label: (c) => c.t('Not this year', 'Bu yıl olmaz'), resolve: (c) => (c.h.stat('health', 4), c.t('You said no to the tour and slept for a week.', 'Turneye hayır dedin ve bir hafta boyunca uyudun.')) },
    ],
  },
  {
    id: 'fame.reality_show',
    category: 'fame',
    once: true,
    maxAge: 70,
    when: (c) => hasPath(c) && fameOf(c) >= 30 && fameOf(c) < 70,
    title: (c) => c.t('A reality show wants you as a contestant.', 'Bir realite şovu seni yarışmacı olarak istiyor.'),
    text: (c) => c.t('Eight celebrities, one villa, unlimited cameras.', 'Sekiz ünlü, bir villa, sınırsız kamera.'),
    choices: [
      {
        id: 'join',
        label: (c) => c.t('Join the show', 'Programa katıl'),
        resolve: (c) => {
          const f = fameState(c.p);
          const g = gainFans(c, f, f.fans * 0.8);
          c.h.stat('happiness', -5);
          c.h.money(earn(c, 25000));
          return c.t(
            `You joined the show and gained ${compact(c, g)} fans. You also cried on camera about a sandwich.`,
            `Programa katıldın ve ${compact(c, g)} hayran kazandın. Bir de kamera karşısında bir sandviç yüzünden ağladın.`,
          );
        },
      },
      { id: 'no', label: (c) => c.t('Keep your dignity', 'Onurunu koru'), resolve: (c) => c.t('You said no. You watched the show anyway and judged everyone.', 'Hayır dedin. Yine de programı izleyip herkesi yerden yere vurdun.') },
    ],
  },
  {
    id: 'fame.comeback',
    category: 'fame',
    once: true,
    minAge: 40,
    when: (c) => {
      const f = peekFame(c.p);
      return !!f && hadPath(c) && f.peakFame >= 55 && fameLevel(f.fans) < 35;
    },
    title: (c) => c.t('Fans are asking for a comeback.', 'Hayranların geri dönmeni istiyor.'),
    text: (c) => c.t('A promoter thinks nostalgia is worth a lot of money.', 'Bir organizatöre göre nostalji çok para eder.'),
    choices: [
      {
        id: 'comeback',
        label: (c) => byPath(c, ['Do the comeback', 'Do the comeback', 'Do the comeback'], ['Sahnelere dön', 'Yayınlara dön', 'Setlere dön']),
        resolve: (c) => {
          const f = fameState(c.p);
          reopenPath(c, f);
          const g = gainFans(c, f, f.fans * 1.5 + 30000);
          c.h.money(earn(c, 60000));
          c.h.stat('happiness', 10);
          if (c.age >= 50) c.h.achieve('comeback50');
          const n = compact(c, g);
          return byPath(
            c,
            [`Your comeback sold out in minutes. ${n} fans, old and new, are back.`, `Your comeback video broke your own record in a day. ${n} fans, old and new, are back.`, `Your comeback series topped the ratings from its first episode. ${n} fans, old and new, are back.`],
            [`Dönüş konserinin biletleri dakikalar içinde tükendi. Eski yeni ${n} hayran geri döndü.`, `Dönüş videon bir günde kendi rekorunu kırdı. Eski yeni ${n} hayran geri döndü.`, `Dönüş dizin ilk bölümden reytinglerin zirvesine çıktı. Eski yeni ${n} hayran geri döndü.`],
          );
        },
        tone: 'big',
      },
      { id: 'no', label: (c) => c.t('Leave the past in the past', 'Geçmiş geçmişte kalsın'), resolve: (c) => c.t('You said no. Some legends stay legends by disappearing.', 'Hayır dedin. Bazı efsaneler ortadan kaybolarak efsane kalır.') },
    ],
  },
  {
    id: 'fame.fan_letter',
    category: 'fame',
    cooldown: 5,
    when: (c) => fameOf(c) >= 20,
    text: '',
    apply: (c) => {
      c.h.stat('happiness', 6);
      const i = c.rng.int(0, 2);
      return c.t(
        [
          'A fan wrote to say your work got them through the hardest year of their life. You kept the letter.',
          'A kid at the airport asked for your autograph and then asked who you were.',
          'A fan tattooed your face on their arm. It looks nothing like you.',
        ][i],
        [
          'Bir hayran, hayatının en zor yılını senin sayende atlattığını yazdı. Mektubu sakladın.',
          'Havalimanında bir çocuk senden imza istedi, sonra da kim olduğunu sordu.',
          'Bir hayranın yüzünü koluna dövme yaptırdı. Sana hiç benzemiyor.',
        ][i],
      );
    },
  },
];

// ------------------------------------------------------------------ activities
// Repeatable acting and fan lines (one rng call per pick; no repeat until most of a list has been seen).
const PRACTICE: Pair[] = [
  ['You practiced scales until your fingers hurt.', 'Parmakların acıyana kadar gam çalıştın.'],
  ['You learned a song you hate. You play it perfectly now.', 'Nefret ettiğin bir şarkıyı öğrendin. Artık kusursuz çalıyorsun.'],
  ['You practiced for four hours. Your neighbor knocked twice.', 'Dört saat çalıştın. Komşun iki kez kapıyı çaldı.'],
  ['You played along to your favourite record until you could not tell yourself apart from it.', 'En sevdiğin plakla birlikte, kendini ondan ayırt edemeyene kadar çaldın.'],
  ['You practiced with a metronome. You and the metronome are no longer on speaking terms.', 'Metronomla çalıştın. Metronomla artık küssünüz.'],
  ['You finally nailed the hard part of a song you have been failing for a year. You played it nine times in a row to celebrate.', 'Bir yıldır beceremediğin şarkının zor kısmını sonunda çıkardın. Kutlamak için arka arkaya dokuz kez çaldın.'],
  ['You recorded yourself practicing and listened back. Then you practiced a lot more.', 'Çalışırken kendini kaydedip dinledin. Sonra çok daha fazla çalıştın.'],
  ['You practiced in the park. A child danced, a dog howled, and a man gave you a coin.', 'Parkta çalıştın. Bir çocuk dans etti, bir köpek uludu, bir adam da sana bozuk para verdi.'],
  ['You learned a new chord and used it in everything for a week.', 'Yeni bir akor öğrendin ve bir hafta boyunca her şeyde onu kullandın.'],
];
const GIG_BAD: Pair[] = [
  ['Your gig was a disaster. The amp died and so did the crowd.', 'Konser tam bir felaketti. Önce amfi öldü, sonra seyirci.'],
  ['You forgot the words to your own song and hummed the second verse. Loudly.', 'Kendi şarkının sözlerini unuttun ve ikinci kıtayı mırıldandın. Hem de yüksek sesle.'],
  ['The venue double-booked you with a karaoke night. The karaoke won.', 'Mekân seni aynı geceye bir karaoke etkinliğiyle birlikte yazmış. Karaoke kazandı.'],
  ['A string snapped in the first song and the spare was at home. You did the rest a cappella.', 'İlk şarkıda bir tel koptu, yedeği de evdeydi. Gerisini çalgısız, sadece sesinle tamamladın.'],
];
const GIG_OK: ((v: { crowd: string; fans: string; band?: string }) => Pair)[] = [
  ({ crowd, fans, band }) => [`You played to ${crowd} people${band ? ` with ${band}` : ''}. ${fans} new fans.`, `${band ? `${band} ile ` : ''}${crowd} kişiye çaldın. ${fans} yeni hayran.`],
  ({ crowd, fans, band }) => [`${band ?? 'You'} played a sweaty set to ${crowd} people. Someone threw a sock on stage. ${fans} new fans.`, `${band ? `${band} ile ` : ''}${crowd} kişiye terli bir konser verdin. Biri sahneye çorap fırlattı. ${fans} yeni hayran.`],
  ({ crowd, fans, band }) => [`${crowd} people sang the chorus back at you${band ? ` and ${band}` : ''}. You pretended not to be moved. ${fans} new fans.`, `${crowd} kişi nakaratı ${band ? `sana ve ${band} grubuna` : 'sana'} geri söyledi. Duygulanmamış gibi yaptın. ${fans} yeni hayran.`],
  ({ crowd, fans, band }) => [`An encore! ${crowd} people would not let ${band ?? 'you'} leave. ${fans} new fans.`, `Bis! ${crowd} kişi ${band ? `${band} grubunu` : 'seni'} sahneden bırakmadı. ${fans} yeni hayran.`],
  ({ crowd, fans, band }) => [`You played a rooftop gig${band ? ` with ${band}` : ''} for ${crowd} people and a few confused pigeons. ${fans} new fans.`, `${band ? `${band} ile ` : ''}${crowd} kişiye ve birkaç şaşkın güvercine çatı konseri verdin. ${fans} yeni hayran.`],
  ({ crowd, fans, band }) => [`The sound engineer said it was the best show of the month${band ? ` for ${band}` : ''}. ${crowd} people agreed. ${fans} new fans.`, `Ses teknisyeni bunun ayın en iyi konseri olduğunu söyledi. ${crowd} kişi de aynı fikirdeydi. ${fans} yeni hayran.`],
];
const ACTING_CLASS: Pair[] = [
  ['Your acting coach made you be a tree for an hour.', 'Oyunculuk hocan bir saat boyunca ağaç olmanı istedi.'],
  ['You did a Shakespeare monologue. The coach nodded slowly.', 'Bir Shakespeare monoloğu yaptın. Hoca yavaşça başını salladı.'],
  ['You practiced crying on command. You are now unstoppable.', 'İstediğin an ağlamayı çalıştın. Artık seni kimse durduramaz.'],
  ['You spent a whole class walking like different animals. Your penguin got a round of applause.', 'Bütün ders boyunca farklı hayvanlar gibi yürüdün. Penguen taklidin alkış topladı.'],
  ['You learned to faint convincingly. You fainted eleven times. Your elbows filed a complaint.', 'İnandırıcı biçimde bayılmayı öğrendin. On bir kez bayıldın. Dirseklerin şikâyetçi oldu.'],
  ['Improvisation night: you played a lighthouse keeper in love with a seagull. It was surprisingly moving.', 'Doğaçlama gecesinde bir martıya âşık deniz feneri bekçisini oynadın. Şaşırtıcı derecede dokunaklıydı.'],
  ['The coach made you say "I am fine" in forty different ways. Number 31 made someone cry.', 'Hoca sana "Ben iyiyim" cümlesini kırk farklı şekilde söyletti. Otuz birincisinde biri ağladı.'],
  ['You worked on an accent for a role you do not have yet. Your family now only hears the accent.', 'Henüz elinde olmayan bir rol için aksan çalıştın. Ailen artık sadece aksanı duyuyor.'],
  ['A voice class: you hummed into a straw for an hour. Apparently that is acting.', 'Ses dersi: bir saat boyunca pipete mırıldandın. Oyunculuk buymuş meğer.'],
  ['You rehearsed a stage fight with a classmate and only hit the scenery once.', 'Bir sınıf arkadaşınla sahne dövüşü çalıştın ve dekora yalnızca bir kez vurdun.'],
];
// These wins used to be one line each (#125). No rng: the other rolls of the activity stay where they were.
const AUDITION_HIT: ((r: { en: string; tr: string; pay: string; fans: string }) => Pair)[] = [
  ({ en, tr, pay, fans }) => [`You got ${en}! Paid ${pay} and ${fans} new fans.`, `${cap(tr)} kaptın! ${pay} kazandın, ${fans} yeni hayran.`],
  ({ en, tr, pay, fans }) => [`They stopped you halfway through the audition: ${en} is yours. ${pay} and ${fans} new fans.`, `Seçmenin ortasında "tamam, sensin" dediler: ${tr} senin oldu. ${pay} kazandın, ${fans} yeni hayran.`],
  ({ en, tr, pay, fans }) => [`The call came while you were washing up. You got ${en}, ${pay} and ${fans} new fans. The plates can wait.`, `Telefon bulaşık yıkarken geldi: ${tr} sende. ${pay} kazandın, ${fans} yeni hayran. Bulaşıklar bekler.`],
  ({ en, tr, pay, fans }) => [`Two hundred people in the queue, and they picked you for ${en}. It paid ${pay} and brought ${fans} new fans.`, `Kuyrukta iki yüz kişi vardı, ${tr} için seni seçtiler. ${pay} kazandın, ${fans} yeni hayran geldi.`],
  ({ en, tr, pay, fans }) => [`You forgot a line, made one up, and they kept it. You got ${en}, ${pay} and ${fans} new fans.`, `Repliğini unutup bir tane uydurdun, çok beğendiler: ${tr} senin. ${pay} kazandın, ${fans} yeni hayran.`],
];
const COLLAB_HIT: ((n: string) => Pair)[] = [
  (n) => [`Your collab video was a hit. ${n} new followers.`, `Ortak videonuz olay oldu. ${n} yeni takipçi.`],
  (n) => [`You swapped channels for a day. Their followers liked you better, which they took quite well. ${n} new followers.`, `Bir günlüğüne kanal değiştirdiniz. Onun takipçileri seni daha çok sevdi, o da bunu olgunlukla karşıladı. ${n} yeni takipçi.`],
  (n) => [`You two tried to assemble a wardrobe live. It fell over; the video did not. ${n} new followers.`, `Kamera karşısında birlikte dolap kurmaya çalıştınız. Dolap devrildi, video tuttu. ${n} yeni takipçi.`],
  (n) => [`You laughed through the whole shoot and left the mistakes in. People watched it twice. ${n} new followers.`, `Çekim boyunca gülmekten konuşamadınız, hataları da kesmediniz. Millet iki kez izledi. ${n} yeni takipçi.`],
  (n) => [`You cooked each other's childhood dishes. One of them was edible. ${n} new followers.`, `Birbirinizin çocukluk yemeğini pişirdiniz. Biri yenebiliyordu. ${n} yeni takipçi.`],
  (n) => [`The quiz you filmed together was rigged, badly, by both of you. ${n} new followers.`, `Birlikte çektiğiniz bilgi yarışmasında ikiniz de hile yaptınız, ikiniz de yakalandınız. ${n} yeni takipçi.`],
];
const COLLAB_FEUD: ((n: undefined) => Pair)[] = [
  () => ['The collab ended in a public feud. Everybody watched. Nobody won.', 'İş birliği herkesin önünde bir kavgayla bitti. Herkes izledi. Kazanan olmadı.'],
  () => ['They posted the collab without your best part. You said so, in eleven stories. Some followers got tired of both of you.', 'Ortak videoyu senin en iyi kısmını kesip yayımladı. Bunu on bir hikâyeyle anlattın. Bazı takipçiler ikinizden de sıkıldı.'],
  () => ['You argued live about whose idea it was. It was a bad idea, so nobody knows why.', 'Canlı yayında fikrin kime ait olduğunu tartıştınız. Fikir kötüydü, niye tartıştığınızı kimse anlamadı.'],
  () => ['The other creator read your private messages out loud on camera. The comments took sides, mostly not yours.', 'Diğer fenomen özel mesajlarınızı kamerada yüksek sesle okudu. Yorumlar taraf tuttu; çoğu senin tarafın değildi.'],
];
const AUDITION_MISS: ((r: { en: string; tr: string }) => Pair)[] = [
  ({ en, tr }) => [`You auditioned for ${en}. They said you were "almost right". Next time.`, `${cap(tr)} için seçmelere girdin. "Neredeyse aradığımız kişisin" dediler. Bir dahaki sefere.`],
  ({ en, tr }) => [`You auditioned for ${en} and waited four hours for a ninety-second slot. "We'll call you." They did not.`, `${cap(tr)} için seçmelere girdin. Doksan saniyelik sıra için dört saat bekledin. "Biz sizi ararız" dediler. Aramadılar.`],
  ({ en, tr }) => [`You went up for ${en}. The director loved you, the producer's nephew got the part.`, `${cap(tr)} için şansını denedin. Yönetmen sana bayıldı, rolü yapımcının yeğeni aldı.`],
  ({ en, tr }) => [`You read for ${en}. They said you were "too much". You are trying to be less.`, `${cap(tr)} için okuma yaptın. "Biraz fazlasın" dediler. Daha az olmaya çalışıyorsun.`],
  ({ en, tr }) => [`You auditioned for ${en} with a cold. You sneezed in the middle of the big speech.`, `${cap(tr)} için seçmelere nezleyle girdin. En önemli repliğin ortasında hapşırdın.`],
  ({ en, tr }) => [`No luck with ${en}. The casting director wrote "good energy" on your photo, then put it on the wrong pile.`, `${cap(tr)} olmadı. Cast direktörü fotoğrafına "enerjisi iyi" yazdı, sonra yanlış yığına koydu.`],
  ({ en, tr }) => [`You auditioned for ${en}. They asked if you could ride a horse. You said yes. You cannot.`, `${cap(tr)} için seçmelere girdin. Ata binip binemediğini sordular. "Evet" dedin. Binemiyorsun.`],
];
const MEET_FANS: ((n: string) => Pair)[] = [
  (n) => [`You signed autographs for three hours. ${n} new fans and one sore wrist.`, `Üç saat imza dağıttın. ${n} yeni hayran ve bir ağrıyan bilek.`],
  (n) => [`You held a meet-and-greet in a shopping mall. ${n} new fans, and a security guard asked for a selfie.`, `Bir AVM'de hayranlarınla buluştun. ${n} yeni hayran; güvenlik görevlisi bile fotoğraf istedi.`],
  (n) => [`You took photos with fans until the café ran out of cups. ${n} new fans.`, `Kafede bardak bitene kadar hayranlarınla fotoğraf çektirdin. ${n} yeni hayran.`],
  (n) => [`A fan showed you a tattoo of your autograph. You signed next to it. ${n} new fans.`, `Bir hayran, koluna yaptırdığı imza dövmesini gösterdi. Yanına bir imza daha attın. ${n} yeni hayran.`],
  (n) => [`You answered fan questions in a bookshop for an hour. Someone asked for your shoe size. ${n} new fans.`, `Bir kitapçıda bir saat hayranlarının sorularını cevapladın. Biri ayakkabı numaranı sordu. ${n} yeni hayran.`],
  (n) => [`A grandmother queued two hours to tell you her grandson loves you. ${n} new fans, starting with her.`, `Bir teyze, torununun sana bayıldığını söylemek için iki saat sıra bekledi. ${n} yeni hayran; ilki o.`],
  (n) => [`You surprised a small fan club at their monthly meeting. They screamed for a full minute. ${n} new fans.`, `Küçük bir hayran kulübünü aylık toplantılarında ziyaret edip şaşırttın. Tam bir dakika çığlık attılar. ${n} yeni hayran.`],
  (n) => [`You signed a cast, a guitar and, against your better judgement, a forehead. ${n} new fans.`, `Bir alçıyı, bir gitarı ve, içinden gelmese de, bir alnı imzaladın. ${n} yeni hayran.`],
  (n) => [`Fans brought you homemade cakes. You ate a slice of each and regretted nothing. ${n} new fans.`, `Hayranların sana ev yapımı kekler getirdi. Her birinden bir dilim yedin, hiç pişman değilsin. ${n} yeni hayran.`],
  (n) => [`The signing ran so long the shop closed around you. ${n} new fans and a very patient manager.`, `İmza günü o kadar uzadı ki dükkân etrafında kapandı. ${n} yeni hayran ve çok sabırlı bir müdür.`],
];

const activities: ActivityDef[] = [
  {
    id: 'fame_start',
    label: (c) => c.t('Chase fame', 'Şöhretin peşine düş'),
    description: (c) => c.t('Music, social media or acting', 'Müzik, sosyal medya ya da oyunculuk'),
    group: 'Fame',
    minAge: 10,
    maxAge: FAME_START_MAX_AGE,
    available: (c) => canStartFame(c) && free(c),
    hideWhenUnavailable: true,
    run: () => ({ event: 'fame.choose_path' }),
  },
  // music
  {
    id: 'fame_practice',
    label: (c) => c.t('Practice your instrument', 'Enstrümanına çalış'),
    description: (c) => c.t('+Skill', '+Yetenek'),
    group: 'Fame',
    minAge: 8,
    perYear: 2,
    available: (c) => isPath(c, 'music') && free(c),
    lockReason: locks(needMusic),
    run: (c) => {
      const f = fameState(c.p);
      f.skill = Math.min(100, f.skill + c.rng.int(3, 7));
      return say(c, 'fame_practice', PRACTICE);
    },
  },
  {
    id: 'fame_write',
    label: (c) => c.t('Write a song', 'Şarkı yaz'),
    description: (c) => c.t('Quality depends on Skill, Smarts and Happiness', 'Kalite; Yetenek, Zekâ ve Mutluluğa bağlı'),
    group: 'Fame',
    minAge: 10,
    perYear: 2,
    available: (c) => isPath(c, 'music') && free(c),
    lockReason: locks(needMusic),
    run: (c) => {
      const f = fameState(c.p);
      const q = Math.max(1, Math.min(100, Math.round(f.skill * 0.55 + c.p.stats.smarts * 0.25 + c.p.stats.happiness * 0.15 + c.rng.int(-15, 15))));
      const title = songTitle(c);
      f.songs.push({ title, quality: q, year: c.s.year, released: false });
      if (c.lang === 'tr') {
        const v = q >= 80 ? 'Hit olabilir.' : q >= 60 ? 'Gayet iyi.' : q >= 40 ? 'Fena değil.' : 'Kötü. Yani gerçekten çok kötü.';
        return `"${title}" adında bir şarkı yazdın (kalite ${q}). ${v}`;
      }
      const verdict = q >= 80 ? 'It might be a hit.' : q >= 60 ? 'It is pretty good.' : q >= 40 ? 'It is fine.' : 'It is bad. Like, really bad.';
      return `You wrote a song called "${title}" (quality ${q}). ${verdict}`;
    },
  },
  {
    id: 'fame_gig',
    label: (c) => c.t('Play a gig', 'Sahneye çık'),
    description: (c) => c.t('+Fans, a little money', '+Hayran, biraz da para'),
    group: 'Fame',
    minAge: 12,
    perYear: 2,
    available: (c) => isPath(c, 'music') && free(c),
    lockReason: locks(needMusic),
    run: (c) => {
      const f = fameState(c.p);
      if (c.rng.chance(0.15)) {
        c.h.stat('happiness', -4);
        return say(c, 'fame_gig.bad', GIG_BAD);
      }
      const crowd = Math.round(20 + f.skill * 3 + f.fans * 0.04 * c.rng.next());
      const g = gainFans(c, f, crowd * (0.3 + f.skill / 200) * (f.band ? 1.3 : 1));
      c.h.money(wage(c, crowd * 2));
      return sayWith(c, 'fame_gig', GIG_OK, { crowd: compact(c, crowd), fans: compact(c, g), band: f.band?.name });
    },
  },
  {
    id: 'fame_single',
    label: (c) => c.t('Release a single', 'Single çıkar'),
    description: (c) => c.t('Put your best unreleased song out', 'Çıkmamış en iyi şarkını yayınla'),
    group: 'Fame',
    minAge: 12,
    available: (c) => isPath(c, 'music') && fameState(c.p).songs.some((s) => !s.released) && free(c),
    lockReason: locks(needMusic, because('Write a song first', 'Önce bir şarkı yaz')),
    run: (c) => {
      const f = fameState(c.p);
      const song = [...f.songs].filter((s) => !s.released).sort((a, b) => b.quality - a.quality)[0];
      song.released = true;
      song.year = c.s.year;
      const g = gainFans(c, f, (song.quality ** 2 / 10) * (1 + f.fans / 20000) * (f.label === 'major' ? 2 : f.label ? 1.3 : 1));
      return c.t(
        `You released "${song.title}". ${song.quality >= 70 ? 'Radio stations picked it up!' : 'A few people noticed.'} ${compact(c, g)} new fans.`,
        `"${song.title}" yayında. ${song.quality >= 70 ? 'Radyolar çalmaya başladı!' : 'Birkaç kişi fark etti.'} ${compact(c, g)} yeni hayran.`,
      );
    },
  },
  {
    id: 'fame_album',
    label: (c) => c.t('Record an album', 'Albüm kaydet'),
    description: (c) => c.t('Needs 4 unreleased songs', 'Çıkmamış 4 şarkı gerekir'),
    group: 'Fame',
    minAge: 15,
    available: (c) => isPath(c, 'music') && fameState(c.p).songs.filter((s) => !s.released).length >= 4 && free(c),
    lockReason: locks(needMusic, (c) => {
      const n = fameState(c.p).songs.filter((s) => !s.released).length;
      return c.t(`Needs 4 unreleased songs (now ${n})`, `Yayımlanmamış 4 şarkı gerekir (şu an ${n})`);
    }),
    run: (c) => {
      const f = fameState(c.p);
      const tracks = f.songs.filter((s) => !s.released);
      const quality = Math.round(tracks.reduce((a, s) => a + s.quality, 0) / tracks.length);
      const cost = f.label ? 0 : wage(c, 4000);
      c.h.money(-cost);
      tracks.forEach((s) => (s.released = true));
      const title = tracks.sort((a, b) => b.quality - a.quality)[0].title;
      const sales = Math.round((quality ** 2 / 50) * (1 + Math.sqrt(f.fans / 50000)) * (f.label === 'major' ? 2.5 : f.label ? 1.4 : 1));
      f.albums.push({ title, year: c.s.year, quality, sales });
      const g = gainFans(c, f, sales * 40);
      c.h.money(wage(c, sales * (f.label === 'major' ? 400 : 800)));
      return c.t(
        `You released the album "${title}" (quality ${quality}). It sold ${compact(c, sales * 1000)} copies and brought ${compact(c, g)} new fans.${cost ? ` Recording cost ${c.h.fmt(cost)}.` : ''}`,
        `"${title}" albümünü çıkardın (kalite ${quality}). ${compact(c, sales * 1000)} adet sattı ve ${compact(c, g)} yeni hayran getirdi.${cost ? ` Kayıt masrafı ${c.h.fmt(cost)}.` : ''}`,
      );
    },
  },
  // social
  {
    id: 'fame_collab',
    label: (c) => c.t('Collab with another creator', 'Başka bir fenomenle iş birliği yap'),
    description: (c) => c.t('Big boost, needs 5K followers', 'Büyük sıçrama, 5 bin takipçi gerekir'),
    group: 'Fame',
    minAge: 14,
    available: (c) => isPath(c, 'social') && fameState(c.p).fans >= 5000 && free(c),
    lockReason: locks(needSocial, needFans(5000)),
    run: (c) => {
      const f = fameState(c.p);
      if (c.rng.chance(0.2)) {
        f.scandals++;
        loseFans(f, 0.05);
        return rotateWith(c, 'fame_collab.feud', COLLAB_FEUD, undefined, c.s.year);
      }
      const g = gainFans(c, f, f.fans * 0.35);
      return rotateWith(c, 'fame_collab.hit', COLLAB_HIT, compact(c, g), c.s.year);
    },
  },
  // acting
  {
    id: 'fame_class',
    label: (c) => c.t('Take acting classes', 'Oyunculuk dersi al'),
    description: (c) => c.t('+Skill', '+Yetenek'),
    group: 'Fame',
    minAge: 8,
    perYear: 2,
    available: (c) => isPath(c, 'acting') && free(c),
    lockReason: locks(needActing),
    run: (c) => {
      const f = fameState(c.p);
      f.skill = Math.min(100, f.skill + c.rng.int(3, 7));
      c.h.money(-wage(c, 150));
      return say(c, 'fame_class', ACTING_CLASS);
    },
  },
  {
    id: 'fame_audition',
    label: (c) => c.t('Go to an audition', 'Seçmelere git'),
    description: (c) => c.t('Land a role', 'Rol kap'),
    group: 'Fame',
    minAge: 10,
    perYear: 2,
    available: (c) => isPath(c, 'acting') && free(c),
    lockReason: locks(needActing),
    run: (c) => {
      const f = fameState(c.p);
      const tier = Math.min(3, Math.floor(f.roles / 2));
      const role = ['a background role in a soap opera', 'a supporting role in a TV series', 'the lead in a TV series', 'the lead in a feature film'][tier];
      const roleTr = ['bir pembe dizide figüranlık', 'bir dizide yan rol', 'bir dizide başrol', 'bir sinema filminde başrol'][tier];
      if (c.rng.chance(0.2 + f.skill / 250 + c.p.stats.looks / 400 - tier * 0.05)) {
        f.roles++;
        const pay = wage(c, [1500, 12000, 60000, 250000][tier]);
        c.h.money(pay);
        const g = gainFans(c, f, [300, 4000, 40000, 300000][tier] * (0.5 + f.skill / 100));
        return rotateWith(c, 'fame_audition.hit', AUDITION_HIT, { en: role, tr: roleTr, pay: c.h.fmt(pay), fans: compact(c, g) }, c.s.year);
      }
      return sayWith(c, 'fame_audition', AUDITION_MISS, { en: role, tr: roleTr });
    },
  },
  {
    id: 'fame_meet',
    label: (c) => c.t('Meet your fans', 'Hayranlarınla buluş'),
    description: (c) => c.t('+Happiness, +Fans', '+Mutluluk, +Hayran'),
    group: 'Fame',
    minAge: 12,
    available: (c) => fameOf(c) >= 20 && free(c),
    lockReason: locks(needFame(20)),
    run: (c) => {
      c.h.stat('happiness', 5);
      const g = gainFans(c, fameState(c.p), fameState(c.p).fans * 0.03);
      return sayWith(c, 'fame_meet', MEET_FANS, compact(c, g));
    },
  },
  {
    id: 'fame_quit',
    label: (c) => c.t('Retire from the spotlight', 'Spot ışıklarına veda et'),
    description: (c) => c.t('Leave fame behind', 'Şöhreti geride bırak'),
    group: 'Fame',
    minAge: 18,
    available: (c) => hasPath(c),
    lockReason: locks(needPath),
    run: (c) => {
      const f = fameState(c.p);
      // a title in the middle of a sentence is a common noun: "as an extra", "bir figüran olarak"
      const title = { en: aOrAn(fameTitle(f, 'en').toLowerCase()), tr: fameTitle(f, 'tr').toLocaleLowerCase('tr') };
      f.lastPath = f.path ?? undefined;
      f.path = null;
      c.h.flag('fame_quit');
      headerTitle(c);
      c.h.stat('happiness', 3);
      return sayWith(c, 'fame_quit', QUIT_LINES, title);
    },
  },
];

/**
 * Farewell lines for fame_quit, picked with `sayWith` (one rng call, no line back until most were seen).
 * `en` is the title with its article ("an extra"); every Turkish line says "bir <title> olarak".
 */
const QUIT_LINES: ((t: { en: string; tr: string }) => Pair)[] = [
  (t) => [`You retired from the spotlight as ${t.en}. Your fans will remember.`, `Spot ışıklarına bir ${t.tr} olarak veda ettin. Hayranların seni unutmayacak.`],
  (t) => [`You announced your farewell as ${t.en}. The comment section is still in tears.`, `Vedanı bir ${t.tr} olarak duyurdun. Yorumlar hâlâ gözyaşı içinde.`],
  (t) => [`You took one last bow as ${t.en} and walked off. Someone at the back shouted "one more!"`, `Son kez bir ${t.tr} olarak eğilip selam verdin ve çekildin. Arkalardan biri "Bir tane daha!" diye bağırdı.`],
  (t) => [`You switched off the spotlight for good, retiring as ${t.en}. Your phone finally stopped ringing.`, `Spot ışıklarını bir ${t.tr} olarak son kez kapattın. Telefonun nihayet sustu.`],
  (t) => [`You quit the fame business as ${t.en}. By Tuesday the paparazzi had moved on to someone younger.`, `Şöhret dünyasından bir ${t.tr} olarak çekildin. Paparazziler salıya kadar daha gencine geçmişti bile.`],
  (t) => [`You left the stage as ${t.en} and slept for fourteen hours straight.`, `Sahneyi bir ${t.tr} olarak bıraktın ve tam on dört saat uyudun.`],
  (t) => [`You said goodbye to the cameras as ${t.en} and bought a houseplant. It never asks for autographs.`, `Kameralara bir ${t.tr} olarak veda ettin ve bir saksı çiçeği aldın. O hiç imza istemiyor.`],
  (t) => [`You stepped out of the limelight as ${t.en}. Fan mail still arrives, addressed to "the legend."`, `Işıklardan bir ${t.tr} olarak çekildin. Hayran mektupları hâlâ geliyor, üstlerinde "Efsaneye" yazıyor.`],
  (t) => [`You announced your retirement as ${t.en}. Your manager cried more than you did.`, `Emekliliğini bir ${t.tr} olarak ilan ettin. Menajerin senden çok ağladı.`],
  (t) => [`You gave one final interview as ${t.en}, answered every question with "no comment" and went home.`, `Son röportajını bir ${t.tr} olarak verdin, her soruya "Yorum yok" dedin ve evine gittin.`],
];

// ------------------------------------------------------------------ yearly tick
/**
 * Fame shows as your title when you have no regular job, and only while it lasts (#122): after a farewell, or once the
 * public forgets, it goes. A pensioner keeps the job they retired from, not "Retired Icon".
 */
function headerTitle(c: Ctx) {
  const { p } = c;
  if (p.jobId) return;
  const f = peekFame(p);
  if (f?.path && fameLevel(f.fans) >= 20 && !p.retired) p.jobTitle = fameTitle(f, c.lang);
  else if (isFameTitle(p.jobTitle)) {
    const last = p.retired ? lastJobOf(p) : undefined;
    const job = last && allJobs(c.s.enabledPacks).find((j) => j.id === last.id);
    p.jobTitle = job ? titleFor(job, last.level, c.lang) : undefined;
  }
}

/** Yearly fan growth while living lavishly (on top of the 25 new fans). */
export const LAVISH_FANS = 0.02;
function onYear(c: Ctx) {
  const f = peekFame(c.p);
  if (!f || (!f.path && f.fans === 0)) return;
  // income
  if (f.path === 'music') {
    const streams = payingFans(f.fans) * 0.12 + f.albums.reduce((a, al) => a + al.sales * 30, 0);
    c.h.money(wage(c, streams * (f.label === 'major' ? 0.6 : 1)), 'creative');
    f.albums.forEach((al) => (al.sales = Math.round(al.sales * 0.6)));
  } else if (f.path === 'social' && f.fans >= 10000) {
    c.h.money(wage(c, payingFans(f.fans) * 0.2), 'creative');
  }
  // fans drift away when you stop working. The year has already turned when this runs, so work done last year
  // (lastActiveYear = year - 1) is not idleness (repair PR: every active year used to cost 10% of the fans)
  const idle = c.s.year - 1 - f.lastActiveYear;
  // a lavish lifestyle (economy.ts) keeps you in the pictures: some new fans, and half the drift when idle
  const lavish = lifestyleOf(c.p) === 'lavish' && !!f.path;
  if (idle >= 1) loseFans(f, Math.min(0.5, 0.06 + idle * 0.04) * (lavish ? 0.5 : 1));
  if (lavish) f.fans = Math.round(f.fans * (1 + LAVISH_FANS)) + 25;
  f.peakFame = Math.max(f.peakFame, fameLevel(f.fans));
  if (fameLevel(f.fans) >= 80) c.h.achieve('superstar');
}

// ------------------------------------------------------------------ dynasty
/** Fame trophies stay tracked in the family; a blessed (or simply famous) parent's name opens doors for the heir. */
function onInherit(prev: Player, next: Player, s: GameState): string | void {
  const f = peekFame(prev);
  if (!f) return;
  const alive = new Set(s.dynasty.heirlooms.map((h) => h.uid));
  const trophies = (f.trophyUids ?? []).filter((u) => alive.has(u));
  const blessed = f.torch === next.id;
  // a biography or a street with the name on it keeps a smaller star remembered too (events-late.ts flags)
  const remembered = f.peakFame >= 50 || 'fame_late_bio' in prev.flags || 'fame_late_street' in prev.flags;
  if (!trophies.length && !blessed && !remembered) return;
  const nf = fameState(next);
  nf.trophyUids = trophies;
  nf.lastActiveYear = s.year;
  if (!blessed && !remembered) return;
  nf.legacyOf = prev.firstName;
  nf.legacyId = prev.id;
  if (!blessed) return;
  const tr = s.lang === 'tr';
  const path = pathOrLast(f);
  nf.path = path;
  nf.fans = Math.round(Math.min(f.fans, 2_000_000) * 0.15) + 2000;
  nf.peakFame = fameLevel(nf.fans);
  const fans = compact(s, nf.fans);
  const what = { music: ['music', 'müzik'], social: ['social media', 'sosyal medya'], acting: ['acting', 'oyunculuk'] }[path];
  return tr
    ? `${prev.firstName} sana sahne adını ve ${what[1]} kariyerini emanet etti. ${fans} hayran seni bekliyor.`
    : `${prev.firstName} left you the stage name and a career in ${what[0]}. ${fans} fans are waiting for you.`;
}

export const famePack: ContentPack = {
  id: 'fame',
  title: 'Fame',
  description: 'Record deals, albums, tours, acting, awards and scandals. Picks up your free following and takes it all the way.',
  rating: 'all',
  entitlement: FAME_ENTITLEMENT,
  events: withFameRepeat([...events, ...moreFameEvents, ...fameLaterEvents, ...fameExtraEvents, ...fixedWeight(lateFameEvents, 15)]),
  activities: [...activities, ...moreFameActivities, ...fameLaterActivities],
  onYear: (c) => {
    onYear(c);
    headerTitle(c);
  },
  lateSchedule: fameLateSchedule,
  onInherit,
  lifeTiles: (s) => {
    const f = peekFame(s.player);
    // no fans and no recent work on a fame path: the tiles stay off (review 5 §3.15: "Fans 0 · Bedroom Musician"
    // on a police chief's dashboard for decades)
    if (!f || (f.fans < 1 && (!f.path || s.year - (f.lastActiveYear ?? 0) >= 2))) return [];
    const tr = s.lang === 'tr';
    return [
      { label: tr ? 'Hayran' : 'Fans', value: compact(s, f.fans) },
      { label: tr ? 'Şöhret' : 'Fame', value: `${fameLevel(f.fans)}` },
      { label: f.path ? (tr ? 'Durum' : 'Status') : tr ? 'Eskiden' : 'Former', value: f.path ? fameTitle(f, s.lang) : tr ? 'Emekli yıldız' : 'Retired star' },
    ];
  },
  goals: [
    { id: 'fame_star', label: 'Reach 60 Fame', labelTr: '60 Şöhrete ulaş', check: (s) => (peekFame(s.player)?.peakFame ?? 0) >= 60 },
    { id: 'fame_world_tour', label: 'Finish a world tour', labelTr: 'Bir dünya turnesini tamamla', check: (s) => s.player.achievements.includes('world_tour') },
    { id: 'fame_wax', label: 'Get your own wax figure', labelTr: 'Kendi balmumu heykeline kavuş', check: (s) => s.player.achievements.includes('wax') },
    ...fameLaterGoals,
  ],
  ribbons: [
    { id: 'superstar', name: 'Superstar', desc: 'Reached 80+ Fame.', nameTr: 'Süperstar', descTr: '80+ Şöhrete ulaştı.', test: (_r, p) => (peekFame(p)?.peakFame ?? 0) >= 80 },
    { id: 'showbiz_dynasty', name: 'Showbiz Dynasty', desc: 'Followed a famous parent into the spotlight and reached 50+ Fame.', nameTr: 'Şov Dünyası Hanedanı', descTr: 'Ünlü bir ebeveynin izinden gidip 50+ Şöhrete ulaştı.', test: (_r, p) => {
      const f = peekFame(p);
      return !!f?.legacyOf && f.peakFame >= 50;
    } },
    { id: 'world_tour', name: 'Around the World', desc: 'Finished a 50-city world tour.', nameTr: 'Devr-i Âlem', descTr: '50 şehirlik bir dünya turnesini tamamladı.', test: (_r, p) => p.achievements.includes('world_tour') },
    { id: 'controversial', name: 'Controversial', desc: 'Three or more public scandals.', nameTr: 'Olay Adam', descTr: 'Üç ya da daha fazla kamuoyu skandalı.', test: (_r, p) => (peekFame(p)?.scandals ?? 0) >= 3 },
    { id: 'one_hit', name: 'One-Hit Wonder', desc: 'Was famous once, then faded away.', nameTr: 'Tek Hit Harikası', descTr: 'Bir zamanlar ünlüydü, sonra unutuldu.', test: (_r, p) => {
      const f = peekFame(p);
      return !!f && f.peakFame >= 50 && fameLevel(f.fans) < 25;
    } },
  ],
};
