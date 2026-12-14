import type { Ctx, EventDef } from '../types';
import { addVariedPerformance } from '../../engine/context';
import { recordCareerEvidence } from '../../engine/career-paths';
import type { CareerActionId } from '../../engine/types';

type Line = [en: string, tr: string];
const line = (en: string, tr: string) => (c: Ctx) => c.t(en, tr);

const DATA = 'base.job_engineer_customer_data';
const RELEASE = 'base.job_engineer_release';
const REVIEW = 'base.job_engineer_privacy_review';

function atWork(c: Ctx): boolean {
  return !c.s.daily && !c.s.dead && c.p.jobId === 'engineer' && !c.p.retired && !c.p.jailYears && c.p.jobYears >= 1
    && [DATA, RELEASE, REVIEW].every((id) => c.p.eventLastAge[id] !== c.age);
}

function outcome(c: Ctx, flag: string, chance: number, good: Line, bad: Line, evidence?: CareerActionId): string {
  c.h.flag(flag);
  const succeeded = c.rng.chance(chance);
  addVariedPerformance(c.s, succeeded ? 6 : -5);
  if (succeeded && evidence) recordCareerEvidence(c.s, evidence);
  return c.t(...(succeeded ? good : bad));
}

export function softwareReviewDue(c: Ctx): string | null {
  const filed = c.p.flags.work_data_complaint;
  return !c.s.daily && !c.s.dead && !c.p.jailYears && filed !== undefined && filed < c.s.year
    && !c.h.has('work_data_review_closed') && c.p.eventLastAge[REVIEW] === undefined ? REVIEW : null;
}

function closeReview(c: Ctx, choice: string, chance: number, good: Line, bad: Line): string {
  c.h.flag('work_data_review_closed');
  c.h.flag('work_data_review_' + choice);
  const settled = c.rng.chance(chance);
  c.h.flag(settled ? 'work_data_review_accepted' : 'work_data_review_censure');
  if (c.p.jobId === 'engineer' && !c.p.retired) addVariedPerformance(c.s, settled ? 6 : -12);
  c.h.stat('happiness', settled ? 3 : -4);
  return c.t(...(settled ? good : bad));
}

export const softwareDecisions: EventDef[] = [
  {
    id: DATA, category: 'work', once: true, when: atWork, weight: 1800,
    title: line('“Send me the customer list before the meeting.”', '“Toplantıdan önce müşteri listesini bana gönder.”'),
    text: (c) => c.p.countryId === 'tr'
      ? c.t('Your boss asks for customers’ names and phone numbers. The request says nothing about who will see them or why. The colleague who usually handles KVKK questions is at lunch. The meeting starts in ten minutes.',
        'Patronun müşteri adlarını ve telefon numaralarını istiyor. Listeyi kimin hangi amaçla kullanacağı belli değil. KVKK konularına bakan arkadaşın öğle arasında. Toplantıya on dakika var.')
      : c.t('Your boss asks for customers’ names and phone numbers. The request says nothing about who will see them or why. The colleague who handles privacy questions is at lunch. The meeting starts in ten minutes.',
        'Patronun müşteri adlarını ve telefon numaralarını istiyor. Listeyi kimin hangi amaçla kullanacağı belli değil. Gizlilik konularına bakan arkadaşın öğle arasında. Toplantıya on dakika var.'),
    choices: [
      {
        id: 'raw', label: line('Send the list as requested', 'İstenen listeyi gönder'),
        resolve: (c) => {
          c.h.flag('work_data_raw');
          if (c.rng.chance(0.4)) {
            addVariedPerformance(c.s, 6);
            return c.t('The meeting was about calling back customers who had asked for help. The support lead already had approval and thanked you for getting the callbacks moving.',
              'Toplantı, yardım isteyen müşterilere geri dönüş yapmak içinmiş. Destek sorumlusu onayı daha önce almış. Aramalar vaktinde başlayınca sana teşekkür etti.');
          }
          addVariedPerformance(c.s, -5);
          c.h.flag('work_data_complaint');
          return c.t('The list ended up in a sales presentation. A customer saw their number on the screen and filed a complaint. The privacy lead asked you to keep your account of what happened for the review.',
            'Liste bir satış sunumuna girdi. Telefon numarasını ekranda gören bir müşteri yazılı şikâyette bulundu. Gizlilik sorumlusu incelemede dinlenmek üzere gördüklerini not etmeni istedi.');
        },
      },
      {
        id: 'clarify', label: line('Ask who needs it and why. Offer totals without names.', 'Kimin ne için istediğini sor. İsimsiz toplamları öner.'),
        resolve: (c) => outcome(c, 'work_data_clarify', 0.72,
          ['They wanted to know how many customers were still waiting. Three numbers answered the question. The support lead kept your summary for the weekly meeting.',
            'Asıl soru kaç müşterinin hâlâ beklediğiymiş. Üç sayı yetti. Destek sorumlusu haftalık toplantıda da senin özetini kullanmaya başladı.'],
          ['The support lead needed to call specific people back. By the time the request and approval reached you, the call window had closed. You took the rescheduling shift.',
            'Destek sorumlusunun belirli müşterileri araması gerekiyormuş. Talep ve onay sana ulaşana kadar arama saati geçti. Yeni randevuları ayarlama işi sana kaldı.'], 'design'),
      },
      {
        id: 'decline', label: line('Decline and ask the privacy lead to review it', 'Listeyi vermeyi reddet, talebi gizlilik sorumlusuna ilet'),
        resolve: (c) => outcome(c, 'work_data_decline', 0.6,
          ['The privacy lead found an outside guest on the meeting invite. Your boss withdrew the request and asked you to review the next presentation together.',
            'Gizlilik sorumlusu toplantıya şirket dışından birinin çağrıldığını fark etti. Patronun talebi geri çekti, bir sonraki sunumu birlikte gözden geçirmeyi istedi.'],
          ['The service team found its signed approval after the meeting. You had held up a routine callback. Your manager asked you to sit with the team and learn their process.',
            'Hizmet ekibi toplantıdan sonra imzalı onayı buldu. Olağan bir geri arama işi gecikmişti. Yöneticin ekibin yanında bir gün geçirip işleyişi öğrenmeni istedi.']),
      },
    ],
  },
  {
    id: RELEASE, category: 'work', once: true, when: atWork, weight: 1800,
    title: line('One invoice appears twice in the demo', 'Provada bir fatura iki kez göründü'),
    text: line('An hour before delivery, a teammate shows you the invoice. Nobody has managed to make it happen again. The customer has already booked training for Monday. Your team needs a decision.',
      'Teslime bir saat kala ekipten biri çift görünen faturayı gösteriyor. Sorunu ikinci kez gören olmadı. Müşteri pazartesi eğitimi için salonu tutmuş bile. Ekip senden karar bekliyor.'),
    choices: [
      {
        id: 'ship', label: line('Keep the delivery date and tell the client what you saw', 'Gördüğünüzü müşteriye anlatıp zamanında teslim et'),
        resolve: (c) => outcome(c, 'work_release_ship', 0.45,
          ['The duplicate belonged to the demo data. The real invoices balanced on Monday. The client mentioned your early heads-up in the acceptance note.',
            'Çift kayıt prova verisindeymiş. Pazartesi gerçek faturaların toplamı tuttu. Müşteri teslim tutanağına önceden haber verdiğini de yazdı.'],
          ['The first live batch showed duplicates. The client had been warned, but their accountant still had to check every invoice. Your team spent Monday beside her.',
            'İlk gerçek faturalar arasında çift kayıtlar çıktı. Müşteriyi uyarmıştın ama muhasebecinin yine de her faturayı tek tek kontrol etmesi gerekti. Pazartesiyi ona yardım ederek geçirdiniz.']),
      },
      {
        id: 'pilot', label: line('Offer a trial with one billing team', 'Önce tek bir faturalama ekibiyle denemeyi öner'),
        resolve: (c) => outcome(c, 'work_release_pilot', c.h.has('work_data_clarify') ? 0.76 : 0.62,
          ['One clerk spotted the pattern before lunch. You corrected the invoices before any went out. The client asked for the same trial on their next release.',
            'Bir muhasebe görevlisi öğleden önce hangi faturaların çift göründüğünü fark etti. Faturalar gönderilmeden düzeltildi. Müşteri sonraki teslimde de böyle bir deneme istedi.'],
          ['The trial team only handled local sales. The duplicate turned up in export invoices the next day. You had to explain why those clerks had been left out.',
            'Denemeye katılan ekip yalnızca yurt içi satışlara bakıyordu. Ertesi gün ihracat faturaları çift çıktı. O faturaları kesenleri neden denemeye katmadığını açıklaman gerekti.'], 'deliver'),
      },
      {
        id: 'delay', label: line('Postpone the release and reserve time to investigate', 'Teslimi ertele, ekibe inceleme için zaman ayır'),
        resolve: (c) => outcome(c, 'work_release_delay', 0.65,
          ['Two days later a teammate found the second invoice. You credited her in the delivery note. The client accepted the later date when they saw what she had caught.',
            'İki gün sonra ekip arkadaşın ikinci faturanın kaynağını buldu. Teslim notuna onun adını yazdın. Müşteri neyi yakaladığını görünce gecikmeyi kabul etti.'],
          ['It was a display error confined to the demo. The client had already paid to rebook the training room. Your next estimate had to go through a second reviewer.',
            'Hata yalnızca prova ekranındaymış. Müşteri eğitim salonunu yeniden tutmak için para harcamıştı. Bir sonraki teslim tahminin ikinci bir incelemeden geçti.']),
      },
    ],
  },
  {
    id: REVIEW, category: 'work', scheduled: true,
    when: (c) => softwareReviewDue(c) !== null,
    title: line('The customer wants an answer', 'Müşteri bir cevap bekliyor'),
    text: line('The customer whose number appeared in the sales slides has put a question in writing: “Who saw it?” The review team has the guest list and your original note. They ask who will speak to the customer.',
      'Telefon numarası satış sunumunda görünen müşteri yazılı olarak soruyor: “Numaramı kimler gördü?” İnceleme ekibinde katılımcı listesi ve o gün tuttuğun not var. Müşteriyle kimin konuşacağını soruyorlar.'),
    choices: [
      {
        id: 'take_responsibility', label: line('Meet the customer and explain your part', 'Müşteriyle görüş, kendi payını anlat'),
        resolve: (c) => closeReview(c, 'take_responsibility', 0.72,
          ['You named the people in the room and explained what you had sent. The customer accepted the written correction. The review closed with your account on file.',
            'Odada kimlerin bulunduğunu ve ne gönderdiğini anlattın. Müşteri yazılı düzeltmeyi kabul etti. Verdiğin ifadeyle inceleme kapandı.'],
          ['You explained your part. The guest list could not account for a forwarded copy. The customer kept their objection on record, and the review closed with a formal criticism of your handling of the list.',
            'Kendi payını anlattın. İletilen bir kopyanın kime gittiği katılımcı listesinden anlaşılamadı. Müşterinin itirazı kayda geçti. İnceleme, listeyi paylaşma biçimine yönelik yazılı bir eleştiriyle kapandı.']),
      },
      {
        id: 'manager_reply', label: line('Give your account to the manager and let them reply', 'İfadeni yöneticiye ver, müşteriye onun yanıt vermesini iste'),
        resolve: (c) => closeReview(c, 'manager_reply', 0.5,
          ['The manager signed the reply, acknowledged asking for the file and attached your account. The customer accepted it. Both statements stayed in the closed case.',
            'Yönetici listeyi kendisinin istediğini yazdı. İfadeni ekleyip cevabı imzaladı. Müşteri cevabı kabul etti. İki ifade de kapanan dosyada kaldı.'],
          ['The manager sent a one-line reply. The customer asked again. The reviewer eventually sent a full answer and recorded that your team had left the customer waiting twice.',
            'Yönetici tek satırlık bir yanıt verdi. Müşteri sorusunu yeniden sordu. Sonunda açıklamayı inceleme sorumlusu gönderdi. Dosyaya, ekibin müşteriyi iki kez beklettiği yazıldı.']),
      },
    ],
  },
];
