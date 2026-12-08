import type { ActivityDef, ContentPack, Ctx } from '../types';
import { say, type Pair } from '../base/lines';
import { wage } from '../base/util';
import { dietYear, healthEvents } from './events';
import { careUsd, conds, hasAny, hasKind, healthOf, healthSchedule, healthTiles, healthYear, shiftCond } from './state';
import { condDef } from './conditions';

/**
 * Body & Mind (free, always on). Conditions that stay with a life until they are treated or outgrown: 10 that pass,
 * 12 that are managed for good, 4 of the mind. A new one is felt one year and named the next (the diagnosis, which all but wins that year's random draw), the
 * Treatment activity opens care for the worst one, and a severe one can end in the emergency room. Care costs a
 * co-payment in countries with public healthcare and the full bill in the US. See conditions.ts for the data.
 */

const MARTIAL: Pair[] = [
  ['You learned to fall properly. It is the most useful thing you have ever learned.', 'Düzgün düşmeyi öğrendin. Şimdiye kadar öğrendiğin en işe yarar şey bu.'],
  ['Your instructor said your stance was "promising". You will remember this forever.', 'Hocan duruşunun "umut verici" olduğunu söyledi. Bunu sonsuza dek hatırlayacaksın.'],
  ['You sparred with someone half your size and lost with dignity.', 'Senin yarı boyundaki biriyle antrenman maçı yaptın ve onurunla kaybettin.'],
  ['A new belt colour. You wore it home on the bus.', 'Yeni bir kuşak rengi. Otobüste eve onunla döndün.'],
  ['You kicked a pad so hard the whole class went quiet.', 'Bir mindere öyle bir tekme attın ki bütün sınıf sustu.'],
  ['Forty push-ups, a lot of shouting, and a strange kind of calm afterwards.', 'Kırk şınav, bolca bağırış ve ardından tuhaf bir sükûnet.'],
  ['You practised a kata in the kitchen and broke nothing. Growth.', 'Mutfakta kata çalıştın ve hiçbir şey kırmadın. Gelişme bu.'],
  ['Your instructor bowed to you first. You bowed back far too low.', 'Hocan önce sana selam verdi. Sen de fazlasıyla eğilerek karşılık verdin.'],
];

const YOGA: Pair[] = [
  ['You held a pose called "tree" and wobbled like one in a storm.', '"Ağaç" denen bir duruşu tuttun ve fırtınadaki bir ağaç gibi sallandın.'],
  ['The last ten minutes were lying down. Best ten minutes of the week.', 'Son on dakika yerde uzanmaktı. Haftanın en iyi on dakikası.'],
  ['You touched your toes for the first time since school.', 'Okuldan beri ilk kez ayak parmaklarına dokundun.'],
  ['Someone fell asleep in the final pose and snored gently. Nobody minded.', 'Biri son duruşta uyuyakaldı ve hafifçe horladı. Kimse aldırmadı.'],
  ['You breathed in, breathed out, and for an hour nothing was urgent.', 'Nefes aldın, nefes verdin ve bir saat boyunca hiçbir şey acil değildi.'],
  ['Your back said thank you, quietly, the next morning.', 'Ertesi sabah belin sessizce teşekkür etti.'],
  ['You did yoga in the park. A dog joined in and was better at it.', 'Parkta yoga yaptın. Bir köpek de katıldı ve senden iyiydi.'],
  ['The teacher said "listen to your body". Your body said "lunch".', 'Hoca "bedenini dinle" dedi. Bedenin "öğle yemeği" dedi.'],
];

const CHECKUP_CLEAR: Pair[] = [
  ['A full check-up: blood, heart, eyes, the lot. All clear.', 'Kapsamlı bir check-up: kan, kalp, göz, hepsi. Her şey temiz.'],
  ['The doctor said "very good" four times. You counted.', 'Doktor dört kez "çok iyi" dedi. Saydın.'],
  ['You ran on a treadmill with wires on your chest. Your heart is boringly healthy.', 'Göğsünde kablolarla koşu bandında koştun. Kalbin sıkıcı derecede sağlıklı.'],
  ['Everything normal, except your vitamin D. Go outside, the doctor said.', 'Her şey normal, D vitamini hariç. Biraz dışarı çık, dedi doktor.'],
];

const activities: ActivityDef[] = [
  {
    id: 'hl_treat',
    label: (c) => c.t('Treatment', 'Tedavi'),
    description: (c) => c.t('Get care for what ails you', 'Rahatsızlığın için tedavi ol'),
    group: 'Mind & Body',
    minAge: 4,
    jailOk: true,
    available: (c) => hasAny(c.p),
    run: () => ({ event: 'hl.treat' }),
  },
  {
    id: 'hl_checkup',
    jailOk: false,
    label: (c) => c.t('Full check-up', 'Kapsamlı check-up'),
    description: (c) => c.t('Catch things early', 'Erkenden yakala'),
    group: 'Mind & Body',
    minAge: 30,
    available: (c) => c.p.money >= wage(c, careUsd(c, 250)),
    run: (c) => {
      c.h.money(-wage(c, careUsd(c, 250)));
      const h = healthOf(c.p);
      h.checkup = c.s.year;
      const list = conds(c.p).filter((x) => condDef(x.id)?.kind === 'chronic');
      if (list.length) {
        for (const x of list) x.managed = true;
        return c.t('The check-up was thorough. Your doctor fine-tuned your treatment.', 'Check-up çok kapsamlıydı. Doktorun tedavine ince ayar yaptı.');
      }
      c.h.stat('happiness', 2);
      return say(c, 'hl_checkup', CHECKUP_CLEAR);
    },
  },
  {
    id: 'hl_diet',
    jailOk: false,
    label: (c) => c.t('Diet', 'Diyet'),
    description: (c) => c.t('Change how you eat', 'Beslenmeni değiştir'),
    group: 'Mind & Body',
    minAge: 14,
    run: () => ({ event: 'hl.diet' }),
  },
  {
    id: 'hl_martial',
    jailOk: false,
    label: (c) => c.t('Martial arts', 'Dövüş sanatları'),
    description: (c) => c.t('Kicks, falls and discipline', 'Tekme, düşüş ve disiplin'),
    group: 'Mind & Body',
    minAge: 6,
    maxAge: 70,
    run: (c) => {
      // one draw: a rare twisted ankle, otherwise a good class
      if (c.rng.chance(0.06) && !conds(c.p).some((x) => x.id === 'sprained_ankle') && conds(c.p).length < 3) {
        healthOf(c.p).conds.push({ id: 'sprained_ankle', level: 1, since: c.s.year });
        return c.t('You landed a jump badly. Your ankle swelled up like a lemon.', 'Bir sıçrayıştan kötü düştün. Ayak bileğin limon gibi şişti.');
      }
      c.h.stat('health', 2);
      c.h.stat('looks', 1);
      c.h.stat('happiness', 1);
      return say(c, 'hl_martial', MARTIAL);
    },
  },
  {
    id: 'hl_yoga',
    label: (c) => c.t('Yoga', 'Yoga'),
    description: (c) => c.t('Stretch, breathe, slow down', 'Esne, nefes al, yavaşla'),
    group: 'Mind & Body',
    minAge: 12,
    jailOk: true,
    run: (c) => {
      c.h.stat('happiness', 2);
      c.h.stat('health', 1);
      // the mind sometimes eases a little (one draw, only when there is something to ease)
      if (hasKind(c.p, 'mind') && c.rng.chance(0.2)) {
        const x = conds(c.p).find((k) => condDef(k.id)?.kind === 'mind')!;
        shiftCond(c.p, x.id, -1, c.s.year);
        return c.t('Something unclenched during the last pose, and it stayed unclenched.', 'Son duruşta içinde bir şey gevşedi ve öyle kaldı.');
      }
      return say(c, 'hl_yoga', YOGA);
    },
  },
];

export const healthPack: ContentPack = {
  id: 'health',
  title: 'Body & Mind',
  description: 'Conditions that stay with you until they are treated, care by country, the emergency room, diets and classes.',
  rating: 'all',
  entitlement: null,
  events: healthEvents,
  activities,
  onYear: (c: Ctx) => {
    healthYear(c);
    dietYear(c);
  },
  schedule: healthSchedule,
  lifeTiles: healthTiles,
};
