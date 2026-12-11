import type { ActivityDef, ChoiceDef, Ctx, EventDef } from "../types";
import type { Player, StatKey } from "../../engine/types";
import { affords, earnOrPay, payFor, wage } from "./util";
import { rotate, say, type Pair } from "./lines";
import { inTr } from "./events-flavour";
import { SCHOOL_GROUP, grades, inSchool, nudgeGrades } from "./young-kit";

// School life (content plan batch 10, free): popularity, finding your crowd, a school team, cheating, and what
// grades and popularity open up. Grades already live in young-kit (c.p.ext.young.grades); this adds popularity
// 0–100, a crowd and a team in c.p.ext.schoolLife. Popularity drifts a little toward the middle every year.

export type Crowd =
  | "sporty"
  | "brainy"
  | "arty"
  | "popular"
  | "rebels"
  | "gamers";
export type Team =
  | "basketball"
  | "volleyball"
  | "swimming"
  | "athletics"
  | "handball";

interface SchoolLife {
  pop: number;
  crowd?: Crowd;
  team?: Team;
  /** Times caught cheating. */
  caught?: number;
}

export const CROWDS: Record<
  Crowd,
  { name: Pair; join: Pair; stat: StatKey; pop: number; grades: number }
> = {
  sporty: {
    name: ["the sporty ones", "sporcular"],
    stat: "health",
    pop: 6,
    grades: -1,
    join: [
      "You now eat lunch with the sporty ones: loud, hungry and always slightly out of breath.",
      "Artık öğle yemeğini sporcularla yiyorsun: gürültülü, aç ve hep biraz nefes nefese.",
    ],
  },
  brainy: {
    name: ["the clever ones", "inekler"],
    stat: "smarts",
    pop: -2,
    grades: 4,
    join: [
      "You found the clever ones. Lunch is now an argument about whether a hot dog is a sandwich, with sources.",
      "İnekleri buldun. Öğle arası artık sosisli sandviçin sandviç sayılıp sayılmadığı üzerine kaynaklı bir tartışma.",
    ],
  },
  arty: {
    name: ["the arty ones", "sanatçı takımı"],
    stat: "happiness",
    pop: 1,
    grades: 0,
    join: [
      "The arty ones adopted you. You now own black clothes and opinions about fonts.",
      "Sanatçı takımı seni sahiplendi. Artık siyah kıyafetlerin ve yazı tipleri hakkında fikirlerin var.",
    ],
  },
  popular: {
    name: ["the popular crowd", "popüler grup"],
    stat: "looks",
    pop: 12,
    grades: -2,
    join: [
      "You made it into the popular crowd. It is exhausting, and everyone watches where you sit.",
      "Popüler gruba girdin. Çok yorucu ve herkes nereye oturduğuna bakıyor.",
    ],
  },
  rebels: {
    name: ["the rebels", "asiler"],
    stat: "happiness",
    pop: 4,
    grades: -4,
    join: [
      "You fell in with the rebels behind the sports hall. Teachers now say your name in a particular tone.",
      "Spor salonunun arkasındaki asilere katıldın. Öğretmenler artık adını belli bir tonla söylüyor.",
    ],
  },
  gamers: {
    name: ["the gamers", "oyuncular"],
    stat: "smarts",
    pop: -1,
    grades: 0,
    join: [
      "The gamers let you in. Break time is now strategy, and you have a nickname you cannot repeat at home.",
      "Oyuncular seni aralarına aldı. Teneffüsler artık strateji ve evde söyleyemeyeceğin bir lakabın var.",
    ],
  },
};
export const CROWD_IDS = Object.keys(CROWDS) as Crowd[];

export const TEAMS: Record<Team, Pair> = {
  basketball: ["basketball", "basketbol"],
  volleyball: ["volleyball", "voleybol"],
  swimming: ["swimming", "yüzme"],
  athletics: ["athletics", "atletizm"],
  handball: ["handball", "hentbol"],
};
export const TEAM_IDS = Object.keys(TEAMS) as Team[];

export const schoolLife = (p: Player) =>
  p.ext?.schoolLife as SchoolLife | undefined;
function sl(c: Ctx): SchoolLife {
  const ext = (c.p.ext ??= {});
  if (!ext.schoolLife || typeof ext.schoolLife !== "object")
    ext.schoolLife = { pop: 45 } satisfies SchoolLife;
  return ext.schoolLife as SchoolLife;
}
export const popularity = (c: Ctx) => schoolLife(c.p)?.pop ?? 45;
export function nudgePop(c: Ctx, d: number) {
  const s = sl(c);
  s.pop = Math.max(0, Math.min(100, Math.round(s.pop + d)));
}
const crowd = (c: Ctx) => schoolLife(c.p)?.crowd;
const team = (c: Ctx) => schoolLife(c.p)?.team;
const out = (c: Ctx) => c.p.jailYears === 0;
const teamName = (c: Ctx) => {
  const t = team(c);
  return t ? c.t(...TEAMS[t]) : c.t("the team", "takım");
};
/** A letter for the grades, for the activity list. */
export const letter = (g: number) =>
  g >= 90
    ? "A"
    : g >= 80
    ? "B+"
    : g >= 70
    ? "B"
    : g >= 60
    ? "C+"
    : g >= 50
    ? "C"
    : g >= 40
    ? "D"
    : "F";

/** Yearly, no rng: popularity drifts a tenth of the way back toward 50; leaving school leaves the team. */
export function schoolLifeOnYear(c: Ctx): void {
  const s = schoolLife(c.p);
  if (!s) return;
  if (!inSchool(c)) {
    delete s.team;
    return;
  }
  s.pop = Math.round(s.pop + (50 - s.pop) * 0.1);
}

// ------------------------------------------------------------------ events

type Res = {
  stats?: Partial<Record<StatKey, number>>;
  pop?: number;
  grades?: number;
  usd?: number;
  result: Pair;
};
type Opt = {
  id: string;
  label: Pair;
  usd?: number;
  roll?: { p: (c: Ctx) => number; win: Res; lose: Res };
} & Partial<Res>;

function apply(c: Ctx, r: Partial<Res>): void {
  for (const [k, d] of Object.entries(r.stats ?? {}) as [StatKey, number][])
    c.h.stat(k, d);
  if (r.pop) nudgePop(c, r.pop);
  if (r.grades) nudgeGrades(c, r.grades);
  // a pupil's school costs are the parents' (playtest round 2, P1); money a pupil earns stays theirs
  if (r.usd && r.usd < 0) payFor(c, wage(c, -r.usd));
  else if (r.usd) c.h.money(earnOrPay(c, r.usd));
}
const fill = (c: Ctx, s: string) => s.replace(/\{team\}/g, teamName(c));

/** Weight of a random school-life event (see schoolEvent). */
export const SCHOOL_WEIGHT = 600;

function schoolEvent(e: {
  id: string;
  ages: [number, number];
  when: (c: Ctx) => boolean;
  once?: boolean;
  cooldown?: number;
  title: Pair;
  text: Pair;
  options: Opt[];
}): EventDef {
  return {
    id: `base.sl_${e.id}`,
    category: "school",
    minAge: e.ages[0],
    maxAge: e.ages[1],
    once: e.once,
    cooldown: e.cooldown ?? 4,
    // playtest round 2 (P1): at 45 these sat at the weight floor of a pool of thousands and almost never fired (2 in 40
    // hand-played school years); SCHOOL_WEIGHT gives a pupil about one school-life moment every year or two
    weight: (c) => (out(c) && inSchool(c) && e.when(c) ? SCHOOL_WEIGHT : 0),
    title: (c) => fill(c, c.t(...e.title)),
    text: (c) => fill(c, c.t(...e.text)),
    choices: e.options.map(
      (o): ChoiceDef => ({
        id: o.id,
        label: (c) => fill(c, c.t(...o.label)),
        requires:
          o.usd && o.usd < 0 ? (c) => affords(c, wage(c, -o.usd!)) : undefined,
        requiresLabel: o.usd && o.usd < 0 ? "Not enough money" : undefined,
        resolve: (c) => {
          apply(c, o);
          if (o.roll) {
            const r = c.rng.chance(Math.max(0.05, Math.min(0.92, o.roll.p(c))))
              ? o.roll.win
              : o.roll.lose;
            apply(c, r);
            return fill(c, c.t(...r.result));
          }
          return fill(c, c.t(...(o.result ?? ["", ""])));
        },
      })
    ),
  };
}

const fit = (c: Ctx) => (c.p.stats.health + c.p.stats.looks / 2) / 150;

const EVENTS: EventDef[] = [
  schoolEvent({
    id: "big_match",
    ages: [10, 17],
    when: (c) => !!team(c),
    cooldown: 3,
    title: [
      "The final of the schools {team} cup.",
      "Okullar arası {team} kupasının finali.",
    ],
    text: [
      "The whole school is in the stands. Last minute, and it is down to you.",
      "Bütün okul tribünde. Son dakika ve iş sana kaldı.",
    ],
    options: [
      {
        id: "go",
        label: ["Go for it", "Riske gir"],
        roll: {
          p: (c) => 0.25 + fit(c) * 0.5,
          win: {
            pop: 12,
            stats: { happiness: 8 },
            result: [
              "You did it. They carried you off on their shoulders and the head teacher said your name in assembly.",
              "Başardın. Seni omuzlarda taşıdılar ve müdür törende adını söyledi.",
            ],
          },
          lose: {
            pop: -4,
            stats: { happiness: -4 },
            result: [
              "You missed. The silence was the loudest sound you have ever heard. Your team said it was fine. It was not, for a week.",
              "Kaçırdın. Sessizlik duyduğun en yüksek sesti. Takımın önemli değil dedi. Bir hafta boyunca önemliydi.",
            ],
          },
        },
      },
      {
        id: "pass",
        label: [
          "Pass to someone better placed",
          "Daha iyi konumdaki birine pas ver",
        ],
        roll: {
          p: () => 0.5,
          win: {
            pop: 6,
            stats: { happiness: 5 },
            result: [
              "Your pass, their goal, the cup is yours. The coach called it the smartest play of the season.",
              "Senin pasın, onun golü ve kupa sizin. Koç bunu sezonun en akıllıca hamlesi olarak andı.",
            ],
          },
          lose: {
            stats: { happiness: -2 },
            result: [
              "They missed. Nobody blamed you, which was somehow worse.",
              "O kaçırdı. Kimse seni suçlamadı; bu nedense daha kötüydü.",
            ],
          },
        },
      },
    ],
  }),
  schoolEvent({
    id: "captain",
    ages: [13, 17],
    once: true,
    when: (c) => !!team(c) && popularity(c) >= 55,
    title: [
      "The coach wants you as captain.",
      "Koç seni kaptan yapmak istiyor.",
    ],
    text: [
      "An armband, a speech before every match, and the blame for everything.",
      "Bir pazubant, her maçtan önce bir konuşma ve her şeyin suçu.",
    ],
    options: [
      {
        id: "yes",
        label: ["Accept", "Kabul et"],
        pop: 8,
        stats: { happiness: 5 },
        result: [
          "Captain. Your first team talk was short and mostly shouting. They loved it.",
          "Kaptansın. İlk takım konuşman kısaydı ve çoğu bağırmaktı. Bayıldılar.",
        ],
      },
      {
        id: "no",
        label: ["Let someone else lead", "Başkası liderlik etsin"],
        result: [
          "You turned it down. You just want to play.",
          "Reddettin. Sen sadece oynamak istiyorsun.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "injury",
    ages: [11, 17],
    when: (c) => !!team(c) || crowd(c) === "sporty",
    title: ["You hurt yourself at training.", "Antrenmanda sakatlandın."],
    text: [
      "A bad landing and an ankle the size of a grapefruit.",
      "Kötü bir düşüş ve greyfurt büyüklüğünde bir ayak bileği.",
    ],
    options: [
      {
        id: "rest",
        label: ["Rest properly", "Doğru düzgün dinlen"],
        stats: { health: -2 },
        pop: -2,
        result: [
          "Six weeks on the bench, watching. You came back slower and smarter about it.",
          "Altı hafta yedek kulübesinde izledin. Daha yavaş ama daha akıllıca döndün.",
        ],
      },
      {
        id: "play",
        label: ["Strap it up and play on", "Sar ve oynamaya devam et"],
        roll: {
          p: () => 0.45,
          win: {
            pop: 4,
            result: [
              "It held. You played the season on one good ankle and a lot of tape.",
              "Dayandı. Sezonu tek sağlam bilek ve bir sürü bantla oynadın.",
            ],
          },
          lose: {
            stats: { health: -6, happiness: -4 },
            result: [
              'It did not hold. The doctor used the word "stupid", professionally.',
              'Dayanmadı. Doktor "akılsızca" kelimesini kullandı; mesleki olarak.',
            ],
          },
        },
      },
    ],
  }),
  schoolEvent({
    id: "quiz_team",
    ages: [11, 17],
    when: (c) => crowd(c) === "brainy" || grades(c) >= 75,
    title: [
      "The school quiz team needs one more.",
      "Okulun bilgi yarışması takımına bir kişi lazım.",
    ],
    text: [
      "Regional finals next month. The others know everything except sports.",
      "Bölge finali gelecek ay. Diğerleri spor hariç her şeyi biliyor.",
    ],
    options: [
      {
        id: "join",
        label: ["Join and cover sports", "Katıl ve sporu sen üstlen"],
        roll: {
          p: (c) => 0.2 + c.p.stats.smarts / 140,
          win: {
            grades: 3,
            pop: 3,
            stats: { smarts: 3, happiness: 6 },
            result: [
              "You won on the last question, which was, of course, about football. There is a trophy with your name on it in a glass case.",
              "Son soruda kazandınız; soru tabii ki futbolla ilgiliydi. Cam bir dolapta üzerinde adının yazdığı bir kupa var.",
            ],
          },
          lose: {
            stats: { smarts: 2, happiness: 1 },
            result: [
              "Third place, and a long argument on the bus home about the capital of Australia.",
              "Üçüncülük ve dönüş otobüsünde Avustralya'nın başkenti üzerine uzun bir tartışma.",
            ],
          },
        },
      },
      {
        id: "no",
        label: ["Say no", "Hayır de"],
        result: [
          "You said no. You watched the final and shouted the answers at the screen.",
          "Hayır dedin. Finali izledin ve cevapları ekrana bağırdın.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "musical",
    ages: [11, 17],
    once: true,
    when: (c) => crowd(c) === "arty" || popularity(c) >= 60,
    title: ["Auditions for the school musical.", "Okul müzikalinin seçmeleri."],
    text: [
      "A big part, a song you have to sing alone, and the whole school watching.",
      "Büyük bir rol, tek başına söylemen gereken bir şarkı ve bütün okul izliyor.",
    ],
    options: [
      {
        id: "audition",
        label: ["Audition for the lead", "Başrol için seçmelere gir"],
        roll: {
          p: (c) => 0.3 + c.p.stats.looks / 250 + popularity(c) / 400,
          win: {
            pop: 10,
            stats: { happiness: 8, looks: 1 },
            result: [
              "You got the lead. On the last night, the whole hall stood up. You will remember that sound forever.",
              "Başrolü aldın. Son gece bütün salon ayağa kalktı. O sesi hep hatırlayacaksın.",
            ],
          },
          lose: {
            pop: 2,
            stats: { happiness: 2 },
            result: [
              "You got the chorus. You sang loudest in it, and someone in the front row noticed.",
              "Koroya düştün. Korodaki en yüksek ses sendin ve ön sıradaki biri bunu fark etti.",
            ],
          },
        },
      },
      {
        id: "crew",
        label: ["Join the backstage crew", "Sahne arkası ekibine katıl"],
        stats: { happiness: 3 },
        result: [
          "You ran the lights. Nobody saw you, and nothing would have worked without you.",
          "Işıkları sen yönettin. Kimse seni görmedi ama sensiz hiçbir şey olmazdı.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "exclusive_party",
    ages: [13, 17],
    when: (c) => crowd(c) === "popular" || popularity(c) >= 70,
    title: [
      "An invite to the party everyone is talking about.",
      "Herkesin konuştuğu partiye davet.",
    ],
    text: [
      "There is a catch: your oldest friend is not invited, and you are not supposed to bring them.",
      "Bir şartı var: en eski arkadaşın davetli değil ve onu getirmemen gerekiyor.",
    ],
    options: [
      {
        id: "go",
        label: ["Go without them", "Onsuz git"],
        pop: 8,
        stats: { happiness: 2 },
        result: [
          "The party was fine. Your friend saw the photos. Things were quiet between you for a long time.",
          "Parti fena değildi. Arkadaşın fotoğrafları gördü. Aranız uzun süre sessiz kaldı.",
        ],
      },
      {
        id: "bring",
        label: ["Bring them anyway", "Yine de onu getir"],
        roll: {
          p: () => 0.5,
          win: {
            pop: 4,
            stats: { happiness: 6 },
            result: [
              "Nobody minded. Your friend was the funniest person there. You were proud of yourself.",
              "Kimse umursamadı. Arkadaşın oradaki en komik insandı. Kendinle gurur duydun.",
            ],
          },
          lose: {
            pop: -6,
            stats: { happiness: 3 },
            result: [
              "You were both asked to leave. You went for chips instead and laughed until your sides hurt.",
              "İkinizden de gitmeniz istendi. Onun yerine patates kızartması yemeye gittiniz ve karnınız ağrıyana kadar güldünüz.",
            ],
          },
        },
      },
      {
        id: "no",
        label: ["Stay with your friend", "Arkadaşınla kal"],
        pop: -3,
        stats: { happiness: 3 },
        result: [
          "You stayed in with your friend and a terrible film. Some invitations are a test you pass by not going.",
          "Arkadaşın ve berbat bir filmle evde kaldın. Bazı davetler, gitmeyerek geçtiğin sınavlardır.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "rebel_dare",
    ages: [12, 17],
    when: (c) => crowd(c) === "rebels",
    title: [
      "The rebels have a plan for tonight.",
      "Asilerin bu gece için bir planı var.",
    ],
    text: [
      "It involves the school roof, a ladder and a very large banner.",
      "İçinde okulun çatısı, bir merdiven ve çok büyük bir pankart var.",
    ],
    options: [
      {
        id: "in",
        label: ["You are in", "Varım"],
        roll: {
          p: () => 0.55,
          win: {
            pop: 10,
            stats: { happiness: 6 },
            result: [
              "In the morning the banner was the first thing everyone saw. Nobody ever found out who. You smile every time you pass that roof.",
              "Sabah pankart herkesin ilk gördüğü şeydi. Kimin yaptığı hiç anlaşılmadı. O çatının önünden her geçişinde gülümsüyorsun.",
            ],
          },
          lose: {
            pop: 3,
            grades: -4,
            stats: { happiness: -4 },
            result: [
              "A torch, a caretaker and a long morning in the head teacher's office. Your parents were called. Twice.",
              "Bir el feneri, bir hademe ve müdürün odasında uzun bir sabah. Ailen arandı. İki kez.",
            ],
          },
        },
      },
      {
        id: "out",
        label: ["Not this one", "Bu sefer yokum"],
        pop: -2,
        result: [
          "You stayed home. They called you boring. They also did not get caught, which was annoying.",
          "Evde kaldın. Sana sıkıcı dediler. Üstelik yakalanmadılar da; bu sinir bozucuydu.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "gamers_lan",
    ages: [11, 17],
    when: (c) => crowd(c) === "gamers",
    title: [
      "An all-night game marathon at a friend's house.",
      "Bir arkadaşın evinde sabaha kadar oyun maratonu.",
    ],
    text: [
      'Six computers, crisps and a parent who said "until ten" and went to bed at nine.',
      'Altı bilgisayar, cips ve "saat ona kadar" deyip dokuzda yatan bir veli.',
    ],
    options: [
      {
        id: "go",
        label: ["Go", "Git"],
        grades: -2,
        stats: { happiness: 6, health: -1 },
        result: [
          "You won the tournament at four in the morning and slept through the next day. Worth it.",
          "Sabahın dördünde turnuvayı kazandın ve ertesi günü uyuyarak geçirdin. Değdi.",
        ],
      },
      {
        id: "no",
        label: ["Exams next week", "Haftaya sınav var"],
        grades: 2,
        result: [
          "You studied instead. They sent you clips all night. You watched every one.",
          "Onun yerine ders çalıştın. Bütün gece sana videolar gönderdiler. Hepsini izledin.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "council",
    ages: [13, 17],
    once: true,
    when: (c) => popularity(c) >= 55,
    title: [
      "People want you to run for school president.",
      "İnsanlar okul başkanlığına aday olmanı istiyor.",
    ],
    text: [
      "Posters, a speech in the hall, and a rival with better posters.",
      "Afişler, salonda bir konuşma ve daha güzel afişleri olan bir rakip.",
    ],
    options: [
      {
        id: "run",
        label: ["Run", "Aday ol"],
        roll: {
          p: (c) => popularity(c) / 110,
          win: {
            pop: 8,
            grades: 1,
            stats: { happiness: 7 },
            result: [
              "You won. Your one real promise was a better vending machine. You delivered. They still talk about it.",
              "Kazandın. Tek gerçek vaadin daha iyi bir otomattı. Sözünü tuttun. Hâlâ konuşuluyor.",
            ],
          },
          lose: {
            pop: -2,
            stats: { happiness: -3 },
            result: [
              "You lost by eleven votes. You congratulated the winner, then went home and lay on the floor.",
              "On bir oyla kaybettin. Kazananı tebrik ettin, sonra eve gidip yere uzandın.",
            ],
          },
        },
      },
      {
        id: "no",
        label: ["Back someone else", "Başka birini destekle"],
        pop: 2,
        result: [
          "You ran your friend's campaign instead. They won. You are the power behind the throne.",
          "Onun yerine arkadaşının kampanyasını yürüttün. Kazandı. Tahtın arkasındaki güç sensin.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "pop_quiz",
    ages: [10, 17],
    cooldown: 3,
    when: () => true,
    title: ["A surprise test, first thing.", "İlk derste sürpriz sınav."],
    text: [
      "The teacher smiles and hands out the papers. Nobody else is smiling.",
      "Öğretmen gülümseyerek kâğıtları dağıtıyor. Başka gülümseyen yok.",
    ],
    options: [
      {
        id: "do",
        label: ["Do your best", "Elinden geleni yap"],
        roll: {
          p: (c) => grades(c) / 100,
          win: {
            grades: 3,
            stats: { happiness: 2 },
            result: [
              "Full marks. You pretended not to care and looked at the paper all the way home.",
              "Tam not. Umursamıyormuş gibi yaptın ve eve kadar kâğıda baktın.",
            ],
          },
          lose: {
            grades: -3,
            stats: { happiness: -2 },
            result: [
              "You knew it last night. This morning, it was gone. The mark was not good.",
              "Dün gece biliyordun. Bu sabah uçup gitmişti. Not iyi değildi.",
            ],
          },
        },
      },
      {
        id: "peek",
        label: ["Peek at your neighbour", "Yanındakinin kâğıdına bak"],
        roll: {
          p: () => 0.6,
          win: {
            grades: 2,
            result: [
              "You copied two answers. Both were wrong. Your neighbour was also guessing.",
              "İki cevabı kopyaladın. İkisi de yanlıştı. Yanındaki de tahmin ediyormuş.",
            ],
          },
          lose: {
            grades: -6,
            pop: -2,
            stats: { happiness: -4 },
            result: [
              "The teacher took your paper without a word and wrote a zero in red. The word got round.",
              "Öğretmen tek kelime etmeden kâğıdını aldı ve kırmızıyla sıfır yazdı. Herkes duydu.",
            ],
          },
        },
      },
    ],
  }),
  schoolEvent({
    id: "group_chat",
    ages: [12, 17],
    when: () => true,
    title: [
      "A screenshot from the class group chat is going round.",
      "Sınıf grubundan bir ekran görüntüsü dolaşıyor.",
    ],
    text: [
      "It is something you wrote about someone, months ago, without thinking.",
      "Aylar önce, düşünmeden biri hakkında yazdığın bir şey.",
    ],
    options: [
      {
        id: "sorry",
        label: ["Apologise to them, face to face", "Yüz yüze özür dile"],
        pop: 1,
        stats: { happiness: 1 },
        result: [
          "It was the hardest conversation of your year. They accepted, slowly. You think before you type now.",
          "Yılın en zor konuşmasıydı. Yavaş yavaş kabul etti. Artık yazmadan önce düşünüyorsun.",
        ],
      },
      {
        id: "deny",
        label: ["Say it was edited", "Düzenlenmiş olduğunu söyle"],
        roll: {
          p: () => 0.35,
          win: {
            pop: -1,
            result: [
              "People half believed you. Half was enough, mostly.",
              "İnsanlar sana yarı yarıya inandı. Yarısı çoğunlukla yetti.",
            ],
          },
          lose: {
            pop: -8,
            stats: { happiness: -4 },
            result: [
              "Someone had the original. Now it was two things you had done.",
              "Birinde aslı vardı. Artık yaptığın iki şey oldu.",
            ],
          },
        },
      },
    ],
  }),
  schoolEvent({
    id: "bad_report",
    ages: [8, 17],
    cooldown: 3,
    when: (c) => grades(c) < 40 && !inTr(c),
    title: ["Your report is in, and it is bad.", "Karnen geldi ve kötü."],
    text: [
      'Red ink, a note asking your parents to come in, and the word "potential" used against you.',
      'Kırmızı mürekkep, ailenin okula çağrıldığı bir not ve sana karşı kullanılan "potansiyel" kelimesi.',
    ],
    options: [
      {
        id: "show",
        label: ["Show your parents", "Ailene göster"],
        grades: 4,
        stats: { happiness: -3 },
        result: [
          "A long talk at the kitchen table, a new homework rule and, at the end, a hug you did not expect.",
          "Mutfak masasında uzun bir konuşma, yeni bir ödev kuralı ve sonunda beklemediğin bir sarılma.",
        ],
      },
      {
        id: "hide",
        label: ["Hide it", "Sakla"],
        roll: {
          p: () => 0.4,
          win: {
            stats: { happiness: 1 },
            result: [
              "Nobody asked. You got away with it, and felt worse every week until the next one.",
              "Kimse sormadı. Yanına kâr kaldı ve bir sonrakine kadar her hafta daha kötü hissettin.",
            ],
          },
          lose: {
            stats: { happiness: -6 },
            result: [
              "The school phoned. The report was found under your mattress. That was a very long evening.",
              "Okul aradı. Karne yatağının altında bulundu. Çok uzun bir akşamdı.",
            ],
          },
        },
      },
    ],
  }),
  schoolEvent({
    id: "honours",
    ages: [8, 17],
    cooldown: 3,
    when: (c) => grades(c) >= 85 && !inTr(c),
    title: ["Top of the class this year.", "Bu yıl sınıf birincisisin."],
    text: [
      "A certificate, your name read out in assembly, and a teacher who looks very pleased indeed.",
      "Bir belge, törende okunan adın ve kendinden çok memnun görünen bir öğretmen.",
    ],
    options: [
      {
        id: "proud",
        label: ["Enjoy it", "Tadını çıkar"],
        pop: 2,
        stats: { happiness: 5, smarts: 1 },
        result: [
          "The certificate went on the fridge. Your grandmother rang to say she had heard.",
          "Belge buzdolabına asıldı. Büyükannen duyduğunu söylemek için aradı.",
        ],
      },
      {
        id: "shrug",
        label: ["Play it cool", "Umursamaz görün"],
        pop: 3,
        stats: { happiness: 3 },
        result: [
          "You shrugged in assembly and grinned all the way home.",
          "Törende omuz silktin ve eve kadar sırıttın.",
        ],
      },
    ],
  }),
  schoolEvent({
    id: "lonely",
    ages: [10, 17],
    cooldown: 5,
    when: (c) => popularity(c) <= 25,
    title: ["Lunch on your own again.", "Yine tek başına öğle yemeği."],
    text: [
      "The table by the window is always empty, and lately so is the seat next to you.",
      "Pencere kenarındaki masa hep boş, son zamanlarda yanındaki sandalye de.",
    ],
    options: [
      {
        id: "sit",
        label: ["Sit down at a full table", "Dolu bir masaya otur"],
        roll: {
          p: () => 0.55,
          win: {
            pop: 10,
            stats: { happiness: 6 },
            result: [
              "They made room. One of them is still your friend, years later.",
              "Yer açtılar. İçlerinden biri, yıllar sonra bile, hâlâ arkadaşın.",
            ],
          },
          lose: {
            pop: -2,
            stats: { happiness: -4 },
            result: [
              "They looked at each other and went quiet. You finished your lunch fast.",
              "Birbirlerine bakıp sustular. Yemeğini hızlıca bitirdin.",
            ],
          },
        },
      },
      {
        id: "library",
        label: ["Eat in the library", "Kütüphanede ye"],
        stats: { smarts: 2, happiness: 1 },
        result: [
          "The librarian pretends not to see your sandwich. You are halfway through the shelves now.",
          "Kütüphaneci sandviçini görmezden geliyor. Rafların yarısını bitirdin bile.",
        ],
      },
      {
        id: "tell",
        label: ["Tell someone at home", "Evde birine anlat"],
        stats: { happiness: 3 },
        result: [
          "You told them. They did not fix it, but they listened all evening, and that helped more than you expected.",
          "Anlattın. Düzeltemediler ama bütün akşam dinlediler ve bu beklediğinden çok iyi geldi.",
        ],
      },
    ],
  }),
];

// ------------------------------------------------------------------ activity events

const POP_CLOTHES: Pair[] = [
  ['New trainers on Monday. Three people asked where you got them. You said "around", mysteriously.', 'Pazartesi yeni spor ayakkabılar. Üç kişi nereden aldığını sordu. Gizemli bir şekilde "oradan buradan" dedin.'],
  ['A new jacket and a new walk to go with it. It mostly worked.', 'Yeni bir ceket ve ona uygun yeni bir yürüyüş. Çoğunlukla işe yaradı.'],
  ['A new bag with the right logo. Someone you had never spoken to said hello in the corridor.', 'Doğru logolu yeni bir çanta. Hiç konuşmadığın biri koridorda sana merhaba dedi.'],
  ['You bought the hoodie everyone wears. Now you look like everyone, which was the point.', 'Herkesin giydiği kapüşonluyu aldın. Artık herkes gibi görünüyorsun; amaç da buydu.'],
  ['New shoes, and you walked very carefully all week so they would not crease.', 'Yeni ayakkabılar; buruşmasın diye bütün hafta çok dikkatli yürüdün.'],
  ['A whole new outfit. By Wednesday two other people had the same one. You are a trendsetter, apparently.', 'Baştan aşağı yeni kıyafetler. Çarşambaya kadar iki kişi daha aynısını almıştı. Demek ki moda sen başlatıyorsun.'],
  ['New glasses frames that you chose yourself. A girl in your class said they suited you. You remember exactly which day.', 'Kendi seçtiğin yeni gözlük çerçeveleri. Sınıfından bir kız sana yakıştığını söyledi. Hangi gün olduğunu çok iyi hatırlıyorsun.'],
  ['The cool jacket was a size too big. You wore it anyway and said it was meant to look like that.', 'Havalı ceket bir beden büyüktü. Yine de giydin ve öyle olması gerektiğini söyledin.'],
];
const POP_FUNNY: Pair[] = [
  ['One perfect joke at the perfect moment. Even the teacher laughed, then gave you extra homework.', 'Tam zamanında kusursuz bir şaka. Öğretmen bile güldü, sonra sana fazladan ödev verdi.'],
  ['You did an impression of the head teacher at lunch. Half the school has seen the video now.', 'Öğle arasında müdürün taklidini yaptın. Okulun yarısı videoyu izledi bile.'],
  ['A drawing on the board before class started. The whole room was laughing when the teacher walked in.', 'Ders başlamadan tahtaya bir çizim. Öğretmen girdiğinde bütün sınıf gülüyordu.'],
  ['Your answer to a serious question was so funny the teacher had to leave the room for a moment.', 'Ciddi bir soruya verdiğin cevap o kadar komikti ki öğretmen bir an sınıftan çıkmak zorunda kaldı.'],
  ['You kept a running joke going for a whole week. By Friday people were finishing it for you.', 'Bütün hafta aynı şakayı sürdürdün. Cumaya kadar insanlar şakayı senin yerine bitiriyordu.'],
];
const POP_FLOP: Pair[] = [
  ['The joke landed on the floor and lay there. A detention followed it.', 'Şaka yere düştü ve orada kaldı. Ardından bir ceza geldi.'],
  ['You made a joke about the wrong teacher in front of the right one. Detention.', 'Yanlış öğretmen hakkında doğru öğretmenin önünde şaka yaptın. Ceza.'],
  ['Silence, one cough, and a note in your report. Comedy is hard.', 'Sessizlik, bir öksürük ve karnende bir not. Komedi zor iş.'],
  ['The class laughed, but at you, not with you. You know the difference now.', 'Sınıf güldü ama seninle değil, sana. Artık farkı biliyorsun.'],
  ['You laughed at your own joke before the end. Nobody else did. A detention to think it over.', 'Şakanın sonunu getirmeden kendin güldün. Başka kimse gülmedi. Üstüne düşünmen için bir ceza.'],
];
const POP_HELP: Pair[] = [
  ['You became the person people text the night before a deadline. It is a kind of popularity.', 'Son teslimden önceki gece insanların mesaj attığı kişi oldun. Bu da bir tür popülerlik.'],
  ['You explained fractions three times to three different people. Your own marks went up too.', 'Kesirleri üç farklı kişiye üç kere anlattın. Senin notların da yükseldi.'],
  ['A study group formed around your kitchen table. Your parents were delighted and slightly confused.', 'Mutfak masanızın etrafında bir çalışma grubu oluştu. Ailen çok sevindi ve biraz şaşırdı.'],
  ['Someone you helped passed a test they were sure to fail. They told everyone it was thanks to you.', 'Yardım ettiğin biri kalacağından emin olduğu bir sınavı geçti. Herkese senin sayende olduğunu anlattı.'],
  ['You lent your notes and got them back with doodles and a thank-you in the margin.', 'Notlarını ödünç verdin; kenarında karalamalar ve bir teşekkürle geri geldi.'],
];

const POPULAR: EventDef = {
  id: "base.sl_popular",
  category: "school",
  scheduled: true,
  title: (c) => c.t("How to be more popular?", "Nasıl daha popüler olunur?"),
  text: (c) =>
    c.t(
      `Popularity: ${popularity(c)}/100. Everyone has a theory.`,
      `Popülerlik: ${popularity(c)}/100. Herkesin bir teorisi var.`
    ),
  choices: [
    {
      id: "clothes",
      label: (c) =>
        c.t(
          `New clothes everyone wants (${c.h.fmt(wage(c, 150))})`,
          `Herkesin istediği yeni kıyafetler (${c.h.fmt(wage(c, 150))})`
        ),
      requires: (c) => affords(c, wage(c, 150)),
      requiresLabel: "Not enough money",
      resolve: (c) => {
        payFor(c, wage(c, 150));
        nudgePop(c, c.rng.int(3, 8));
        c.h.stat("looks", 2);
        return say(c, "sl_pop.clothes", POP_CLOTHES);
      },
    },
    {
      id: "funny",
      label: (c) => c.t("Be the funny one in class", "Sınıfın komiği ol"),
      resolve: (c) => {
        if (c.rng.chance(0.6)) {
          nudgePop(c, 7);
          nudgeGrades(c, -2);
          c.h.stat("happiness", 3);
          return rotate(c, "sl_pop.funny", POP_FUNNY, c.s.year);
        }
        nudgePop(c, -3);
        nudgeGrades(c, -2);
        return rotate(c, "sl_pop.flop", POP_FLOP, c.s.year);
      },
    },
    {
      id: "help",
      label: (c) =>
        c.t(
          "Help people with their homework",
          "Ödevlerinde insanlara yardım et"
        ),
      resolve: (c) => {
        nudgePop(c, grades(c) >= 60 ? 5 : 1);
        nudgeGrades(c, 2);
        return rotate(c, "sl_pop.help", POP_HELP, c.s.year);
      },
    },
    {
      id: "party",
      label: (c) =>
        c.age < 13
          ? c.t(
              "Throw the best sleepover ever",
              "Gelmiş geçmiş en iyi pijama partisini ver"
            )
          : c.t(
              "Throw a party while your parents are away",
              "Ailen yokken parti ver"
            ),
      resolve: (c) => {
        if (c.age < 13) {
          const ok = c.rng.chance(0.7);
          nudgePop(c, ok ? 8 : 2);
          c.h.stat("happiness", ok ? 5 : 1);
          return ok
            ? c.t(
                "Pillow forts, a scary film nobody watched to the end and pancakes at dawn. Everyone is still talking about it.",
                "Yastıktan kaleler, kimsenin sonuna kadar izleyemediği bir korku filmi ve şafakta krep. Herkes hâlâ bundan bahsediyor."
              )
            : c.t(
                "Two guests went home crying at ten. The rest had a lovely time, quietly.",
                "İki misafir saat onda ağlayarak eve gitti. Geri kalanlar sessiz sedasız çok eğlendi."
              );
        }
        if (c.rng.chance(0.5)) {
          nudgePop(c, 14);
          c.h.stat("happiness", 6);
          return c.t(
            "A legendary night. The house survived. Mostly. Nobody will ever know about the lamp.",
            "Efsanevi bir gece. Ev hayatta kaldı. Çoğunlukla. Abajuru kimse asla öğrenmeyecek."
          );
        }
        nudgePop(c, 6);
        c.h.stat("happiness", -4);
        c.h
          .relatives(["mother", "father"])
          .forEach((r) => c.h.closeness(r.person.id, -5));
        return c.t(
          "Your parents came home early. The look on their faces is now a family legend, and so is the grounding.",
          "Ailen erken döndü. Yüzlerindeki ifade artık bir aile efsanesi; ev hapsi de öyle."
        );
      },
    },
  ],
};

const CROWD: EventDef = {
  id: "base.sl_crowd",
  category: "school",
  scheduled: true,
  title: (c) =>
    c.t("Every school has its tables.", "Her okulun masaları vardır."),
  setup: (c) => {
    const pool = CROWD_IDS.filter((k) => k !== "rebels" || c.age >= 12);
    for (let i = 0; i < 3; i++)
      c.vars[`c${i}`] = pool.splice(c.rng.int(0, pool.length - 1), 1)[0];
  },
  text: (c) =>
    c.t(
      "Three tables have a free seat today. Where do you sit?",
      "Bugün üç masada boş yer var. Nereye oturursun?"
    ),
  choices: [
    ...[0, 1, 2].map(
      (i): ChoiceDef => ({
        id: `c${i}`,
        label: (c) => {
          const n = c.t(
            ...CROWDS[(c.vars[`c${i}`] as Crowd) ?? CROWD_IDS[i]].name
          );
          return (
            n.charAt(0).toLocaleUpperCase(c.lang === "tr" ? "tr" : "en") +
            n.slice(1)
          );
        },
        resolve: (c) => {
          const k = (c.vars[`c${i}`] as Crowd) ?? CROWD_IDS[i];
          const d = CROWDS[k];
          const need =
            k === "popular"
              ? popularity(c) / 100 + c.p.stats.looks / 300
              : 0.85;
          if (!c.rng.chance(Math.min(0.92, need))) {
            nudgePop(c, -3);
            c.h.stat("happiness", -3);
            return c.t(
              "They did not make room. You ate standing up and pretended to read your phone.",
              "Yer açmadılar. Ayakta yedin ve telefonunu okuyormuş gibi yaptın."
            );
          }
          sl(c).crowd = k;
          nudgePop(c, d.pop);
          nudgeGrades(c, d.grades);
          c.h.stat(d.stat, 2);
          return c.t(...d.join);
        },
      })
    ),
    {
      id: "none",
      label: (c) => c.t("Stay a free agent", "Hiçbir gruba bağlanma"),
      resolve: (c) => (
        c.h.stat("happiness", 1),
        c.t(
          "You float between tables. Everyone half knows you, and you like it that way.",
          "Masalar arasında dolaşıyorsun. Herkes seni biraz tanıyor ve sen bundan memnunsun."
        )
      ),
    },
  ],
};

const TRYOUT: EventDef = {
  id: "base.sl_tryout",
  category: "school",
  scheduled: true,
  title: (c) =>
    c.t("Try-outs for the school teams.", "Okul takımları için seçmeler."),
  setup: (c) => {
    const pool = TEAM_IDS.slice();
    for (let i = 0; i < 3; i++)
      c.vars[`t${i}`] = pool.splice(c.rng.int(0, pool.length - 1), 1)[0];
  },
  text: (c) =>
    c.t(
      "A whistle, a clipboard and a coach who has seen it all.",
      "Bir düdük, bir not panosu ve her şeyi görmüş bir koç."
    ),
  choices: [
    ...[0, 1, 2].map(
      (i): ChoiceDef => ({
        id: `t${i}`,
        label: (c) => {
          const n = c.t(...TEAMS[(c.vars[`t${i}`] as Team) ?? TEAM_IDS[i]]);
          return (
            n.charAt(0).toLocaleUpperCase(c.lang === "tr" ? "tr" : "en") +
            n.slice(1)
          );
        },
        resolve: (c) => {
          const t = (c.vars[`t${i}`] as Team) ?? TEAM_IDS[i];
          const name = c.t(...TEAMS[t]);
          if (c.rng.chance(Math.min(0.9, 0.2 + fit(c) * 0.7))) {
            sl(c).team = t;
            nudgePop(c, 6);
            c.h.stat("health", 3);
            c.h.stat("happiness", 4);
            return c.t(
              `You made the ${name} team. Your name is on the list on the gym door, and you checked it four times.`,
              `${name.charAt(0).toLocaleUpperCase("tr")}${name.slice(
                1
              )} takımına girdin. Adın spor salonunun kapısındaki listede ve dört kere kontrol ettin.`
            );
          }
          c.h.stat("happiness", -3);
          return c.t(
            `You did not make the ${name} team. The coach said "next year" and seemed to mean it.`,
            `${name.charAt(0).toLocaleUpperCase("tr")}${name.slice(
              1
            )} takımına giremedin. Koç "seneye" dedi ve ciddi gibiydi.`
          );
        },
      })
    ),
    {
      id: "no",
      label: (c) => c.t("Changed your mind", "Vazgeçtin"),
      resolve: (c) =>
        c.t(
          "You watched the try-outs from the stands and felt relieved, then slightly sorry.",
          "Seçmeleri tribünden izledin; önce rahatladın, sonra biraz pişman oldun."
        ),
    },
  ],
};

// ------------------------------------------------------------------ activities

const CHEAT_OK: Pair[] = [
  [
    "Answers on the inside of a water bottle label. It worked, and you felt clever for one day and strange for a week.",
    "Cevaplar su şişesinin etiketinin içinde. İşe yaradı; bir gün kendini zeki, bir hafta tuhaf hissettin.",
  ],
  [
    "You sat behind the cleverest kid in class and had very good eyesight. Nobody noticed.",
    "Sınıfın en çalışkanının arkasına oturdun ve gözlerin çok iyi gördü. Kimse fark etmedi.",
  ],
  ['You wrote the formulas on your arm under your sleeve. They smudged, but just enough survived.', 'Formülleri kolunun içine, kolluğun altına yazdın. Bulaştılar ama yeterince kaldı.'],
  ['A friend coughed once for A and twice for B. It worked, and you both had sore throats by the end.', 'Bir arkadaşın A için bir, B için iki kere öksürdü. İşe yaradı; sonunda ikinizin de boğazı ağrıyordu.'],
  ['The answers were on a tiny note inside your pencil case. You never needed half of them. You used them anyway.', 'Cevaplar kalem kutundaki minicik bir kâğıttaydı. Yarısına hiç ihtiyacın yoktu. Yine de kullandın.'],
  ['You saw the teacher\'s answer sheet on the desk for three seconds. Three seconds were enough.', 'Öğretmenin cevap kâğıdını masada üç saniye gördün. Üç saniye yetti.'],
  ['You asked to go to the toilet and checked your phone there. You came back looking very calm.', 'Tuvalete gitmek için izin istedin ve orada telefonuna baktın. Çok sakin bir yüzle geri döndün.'],
  ['A whole group shared answers through a chain of passed rulers. Nobody was caught. The marks were suspiciously similar.', 'Bütün bir grup, elden ele geçen cetvellerle cevapları paylaştı. Kimse yakalanmadı. Notlar şüphe uyandıracak kadar benzerdi.'],
  ['You cheated on the one question you really did know, out of nerves. Then you felt silly.', 'Heyecandan, aslında bildiğin tek soruda kopya çektin. Sonra kendini aptal gibi hissettin.'],
  ['It worked, and you got a better mark than your friend who had studied all weekend. You did not tell anyone why.', 'İşe yaradı ve bütün hafta sonu çalışan arkadaşından daha iyi not aldın. Kimseye nedenini söylemedin.'],
];

export const schoolLifeActivities: ActivityDef[] = [
  {
    id: "sl_popular",
    label: (c) => c.t("Work on your popularity", "Popülerliğin için uğraş"),
    description: (c) =>
      c.t(
        `Popularity ${popularity(c)}/100 · grades ${letter(grades(c))}`,
        `Popülerlik ${popularity(c)}/100 · notlar ${letter(grades(c))}`
      ),
    group: SCHOOL_GROUP,
    minAge: 10,
    maxAge: 17,
    jailOk: false,
    available: inSchool,
    hideWhenUnavailable: true,
    run: () => ({ event: "base.sl_popular" }),
  },
  {
    id: "sl_crowd",
    label: (c) => c.t("Find your crowd", "Grubunu bul"),
    description: (c) =>
      c.t(
        "Sporty, clever, arty, popular, rebels, gamers",
        "Sporcular, inekler, sanatçılar, popülerler, asiler, oyuncular"
      ),
    group: SCHOOL_GROUP,
    minAge: 11,
    maxAge: 17,
    jailOk: false,
    available: (c) => inSchool(c) && !crowd(c),
    hideWhenUnavailable: true,
    run: () => ({ event: "base.sl_crowd" }),
  },
  {
    id: "sl_tryout",
    label: (c) =>
      c.t("Try out for a school team", "Okul takımı seçmelerine katıl"),
    description: (c) =>
      c.t(
        "Basketball, volleyball, swimming, athletics, handball",
        "Basketbol, voleybol, yüzme, atletizm, hentbol"
      ),
    group: SCHOOL_GROUP,
    minAge: 10,
    maxAge: 17,
    jailOk: false,
    available: (c) => inSchool(c) && !team(c),
    hideWhenUnavailable: true,
    run: () => ({ event: "base.sl_tryout" }),
  },
  {
    id: "sl_train",
    label: (c) => c.t("Train with your team", "Takımınla antrenman yap"),
    description: (c) => c.t("+Health, +Popularity", "+Sağlık, +Popülerlik"),
    group: SCHOOL_GROUP,
    minAge: 10,
    maxAge: 17,
    jailOk: false,
    available: (c) => inSchool(c) && !!team(c),
    hideWhenUnavailable: true,
    run: (c) => {
      c.h.stat("health", 3);
      nudgePop(c, 2);
      nudgeGrades(c, -1);
      return say(c, "sl_train", [
        [
          'Laps, drills and a coach who only says "again". You slept like a stone every night.',
          'Turlar, alıştırmalar ve sadece "bir daha" diyen bir koç. Her gece taş gibi uyudun.',
        ],
        [
          "Training in the rain, mud to the knees. Somehow the best afternoon of the week.",
          "Yağmurda antrenman, dizlere kadar çamur. Nasılsa haftanın en güzel öğleden sonrası.",
        ],
        [
          "You stayed after training to practise alone. The coach noticed and said nothing, which from the coach is a speech.",
          "Antrenmandan sonra tek başına çalışmak için kaldın. Koç fark etti ve bir şey demedi; koçtan bu bir nutuk sayılır.",
        ],
      ]);
    },
  },
  {
    id: "sl_cheat",
    label: (c) => c.t("Cheat on a test", "Sınavda kopya çek"),
    description: (c) =>
      c.t(
        "Better grades, if you are not caught",
        "Yakalanmazsan daha iyi notlar"
      ),
    group: SCHOOL_GROUP,
    minAge: 10,
    maxAge: 17,
    jailOk: false,
    available: inSchool,
    hideWhenUnavailable: true,
    run: (c) => {
      const s = sl(c);
      if (c.rng.chance(0.3 + (s.caught ?? 0) * 0.15)) {
        s.caught = (s.caught ?? 0) + 1;
        nudgeGrades(c, -8);
        nudgePop(c, -3);
        c.h.stat("happiness", -5);
        c.h
          .relatives(["mother", "father"])
          .forEach((r) => c.h.closeness(r.person.id, -3));
        return s.caught > 1
          ? rotate(c, 'sl.cheat.again', CHEAT_AGAIN, c.s.year)
          : rotate(c, 'sl.cheat.caught', CHEAT_CAUGHT, c.s.year);
      }
      nudgeGrades(c, 5);
      return say(c, "sl_cheat", CHEAT_OK);
    },
  },
];

/** The activity events, wired with the young-life content (events-young-more.ts). */
export const schoolLifeScheduled: EventDef[] = [POPULAR, CROWD, TRYOUT];
/** The random school events can come back (a match every season), so they live with the teen events (events-teen.ts). */
/**
 * Playtest round 2: a pupil who never opens the School tab never found a crowd or a team, so most school-life events
 * (which need one) could not fire. Once, early in secondary school, the crowd and the try-outs now come to you.
 */
const CROWD_FIRST: EventDef = {
  ...CROWD,
  id: "base.sl_crowd_first",
  scheduled: undefined,
  once: true,
  minAge: 11,
  maxAge: 14,
  weight: (c) => (out(c) && inSchool(c) && !crowd(c) ? 3000 : 0),
};
const TRYOUT_FIRST: EventDef = {
  ...TRYOUT,
  id: "base.sl_tryout_first",
  scheduled: undefined,
  once: true,
  minAge: 12,
  maxAge: 16,
  weight: (c) => (out(c) && inSchool(c) && !team(c) && !!crowd(c) ? 1500 : 0),
};

export const schoolLifeRandom: EventDef[] = [...EVENTS, CROWD_FIRST, TRYOUT_FIRST];
export const schoolLifeEvents: EventDef[] = [...schoolLifeScheduled, ...schoolLifeRandom];

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const CHEAT_AGAIN: Pair[] = [
  ['Caught again. This time it was a meeting with your parents, the head teacher and a very quiet car ride home.', 'Yine yakalandın. Bu sefer ailen ve müdürle bir toplantı ve çok sessiz bir eve dönüş yolculuğu.'],
  ['Caught again. The teacher did not even look surprised, which somehow hurt more.', 'Yine yakalandın. Öğretmen şaşırmış bile görünmedi; bu nedense daha çok acıttı.'],
  ['Caught again, and this time it went on your record. Your parents read it out loud at dinner.', 'Yine yakalandın ve bu sefer siciline işlendi. Ailen akşam yemeğinde yüksek sesle okudu.'],
  ['Caught again. A week of detention, and a teacher who now watches you specifically.', 'Yine yakalandın. Bir hafta ceza ve artık özellikle seni izleyen bir öğretmen.'],
  ['Caught again. You had to retake the test in an empty room with the head teacher. You did better on your own.', 'Yine yakalandın. Sınava boş bir sınıfta müdürle birlikte yeniden girmek zorunda kaldın. Kendi başına daha iyi yaptın.'],
];

const CHEAT_CAUGHT: Pair[] = [
  ['The teacher held up your note in front of the whole class. A zero, a detention, and a call home.', 'Öğretmen notunu bütün sınıfın önünde havaya kaldırdı. Sıfır, ceza ve eve bir telefon.'],
  ['The teacher took your paper and slowly tore it in half. A zero and a call home.', 'Öğretmen kâğıdını aldı ve yavaşça ikiye yırttı. Sıfır ve eve bir telefon.'],
  ['Your phone lit up in your lap at exactly the wrong moment. A zero, and your phone in the head teacher\'s drawer for a week.', 'Telefonun tam yanlış anda kucağında yandı. Sıfır, bir de telefonun bir hafta müdürün çekmecesinde.'],
  ['The answers on your hand had smudged into a blue cloud. The teacher saw the cloud. A zero.', 'Elindeki cevaplar mavi bir buluta dönmüştü. Öğretmen bulutu gördü. Sıfır.'],
  ['Your desk mate whispered the answer too loudly. You both got a zero and a long talk after class.', 'Sıra arkadaşın cevabı fazla yüksek sesle fısıldadı. İkiniz de sıfır aldınız ve dersten sonra uzun bir konuşma.'],
];
