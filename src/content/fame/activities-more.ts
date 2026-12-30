import type { ActivityDef, Ctx } from '../types';
import { wage } from '../base/util';
import { pickIndex, rotate, rotateWith, say, type Pair } from '../base/lines';
import { fameState, gainFans, isPath, loseFans, peekFame } from './state';
import { byPath, compact, fameOf, free, grandmaAlive, hasPath, motherAlive } from './util';
import { aliveKin } from '../base/kin';
import { because, locks, when } from '../locks';
import { needFame, needFans, needMusic, needPath, needSocial } from './util';

// Fame v0.7: six more things to do with your fame.

const PODCASTS = ['Unfiltered', 'Two Chairs, One Mic', 'Tea and Gossip', 'Backstage'];
const PODCASTS_TR = ['Filtresiz', 'İki Sandalye Bir Mikrofon', 'Çay ve Dedikodu', 'Kulis'];

/** Pick one of several [en, tr] lines with a single RNG call. */
const line = (c: Ctx, lines: [string, string][]) => {
  const i = c.rng.int(0, lines.length - 1);
  return c.t(lines[i][0], lines[i][1]);
};

interface Video { title: string; fans: string; tr: boolean; aunt: boolean }
/** Music video results by quality (#125: they were one line each). Picked without rng. */
const VIDEO: Record<'hit' | 'ok' | 'bad', ((v: Video) => Pair)[]> = {
  hit: [
    (v) => [`The video for "${v.title}" is one long take with a dance ${v.tr ? 'in a dolmuş' : 'on a city bus'}. Everyone is copying it. ${v.fans} new fans.`, `"${v.title}" klibini tek planda, ${v.tr ? 'dolmuşta' : 'şehir otobüsünde'} dans ederek çektin. Herkes taklit ediyor. ${v.fans} yeni hayran.`],
    (v) => [`You filmed "${v.title}" at sunrise on an empty beach, in one try. People use it as their wallpaper now. ${v.fans} new fans.`, `"${v.title}" klibini gün doğarken boş bir sahilde, tek seferde çektin. Millet artık duvar kâğıdı yapıyor. ${v.fans} yeni hayran.`],
    (v) => [`The video for "${v.title}" tells a whole love story in three minutes. The comments are one long sob. ${v.fans} new fans.`, `"${v.title}" klibi üç dakikada koca bir aşk hikâyesi anlatıyor. Yorumlarda herkes ağlıyor. ${v.fans} yeni hayran.`],
    (v) => [`Forty extras, one goat, no permit. The video for "${v.title}" was worth the running. ${v.fans} new fans.`, `Kırk figüran, bir keçi, sıfır izin. "${v.title}" klibi kaçmaya değdi. ${v.fans} yeni hayran.`],
  ],
  ok: [
    (v) => [`The video for "${v.title}" is decent. The comments are mostly about your jacket. ${v.fans} new fans.`, `"${v.title}" klibi fena olmadı. Yorumların çoğu ceketinle ilgili. ${v.fans} yeni hayran.`],
    (v) => [`You walk, you look back, it rains. The video for "${v.title}" does its job. ${v.fans} new fans.`, `Yürüyorsun, dönüp bakıyorsun, yağmur yağıyor. "${v.title}" klibi işini görüyor. ${v.fans} yeni hayran.`],
    (v) => [`The video for "${v.title}" has a lot of smoke. The director says it is a style. ${v.fans} new fans.`, `"${v.title}" klibinde bol bol duman var. Yönetmen bunun bir tarz olduğunu söylüyor. ${v.fans} yeni hayran.`],
    (v) => [`A stray dog walked into the video for "${v.title}" and stole it. You left it in. ${v.fans} new fans.`, `"${v.title}" klibine bir sokak köpeği girip rol çaldı. Kesmedin. ${v.fans} yeni hayran.`],
  ],
  bad: [
    (v) =>
      v.aunt
        ? [`You shot the video for "${v.title}" in your aunt's living room. It shows. ${v.fans} new fans anyway.`, `"${v.title}" klibini teyzenin oturma odasında çektin. Belli oluyor. Yine de ${v.fans} yeni hayran.`]
        : [`You shot the video for "${v.title}" in your own kitchen. It shows. ${v.fans} new fans anyway.`, `"${v.title}" klibini kendi mutfağında çektin. Belli oluyor. Yine de ${v.fans} yeni hayran.`],
    (v) => [`In the video for "${v.title}" your lips and the song disagree. ${v.fans} new fans anyway.`, `"${v.title}" klibinde dudakların başka, şarkı başka söylüyor. Yine de ${v.fans} yeni hayran.`],
    (v) => [`The cameraman's thumb is in half of the video for "${v.title}". ${v.fans} new fans anyway.`, `"${v.title}" klibinin yarısında kameramanın başparmağı görünüyor. Yine de ${v.fans} yeni hayran.`],
    (v) => [`The special effects in "${v.title}" were made on a phone, on low battery. ${v.fans} new fans anyway.`, `"${v.title}" klibinin efektleri telefonda, şarj yüzde ikideyken yapıldı. Yine de ${v.fans} yeni hayran.`],
  ],
};
const INFLUENCER_MUSIC: Pair[] = [
  ['An influencer started a dance challenge to your song. {n} new fans, and your knees hurt.', 'Bir fenomen şarkınla dans akımı başlattı. {n} yeni hayran; dizlerin de ağrıyor.'],
  ['An influencer lip-synced your song in a moving car. {n} new fans and one traffic fine.', 'Bir fenomen, giden arabada şarkına playback yaptı. {n} yeni hayran ve bir trafik cezası.'],
  ["You and an influencer covered each other's favourite songs. {n} new fans.", 'Bir fenomenle birbirinizin en sevdiği şarkıları söylediniz. {n} yeni hayran.'],
  ['You taught an influencer three chords on camera. They now own a guitar. {n} new fans.', 'Bir fenomene kamera karşısında üç akor öğrettin. Ertesi gün gitar aldı. {n} yeni hayran.'],
  ['An influencer cried to your song in a very good light. {n} new fans.', 'Bir fenomen, çok iyi bir ışıkta şarkına ağladı. {n} yeni hayran.'],
];
const INFLUENCER_ACTING: Pair[] = [
  ['You shot a sketch with an influencer. Your fake slap became a meme. {n} new fans.', 'Bir fenomenle skeç çektin. Sahte tokadın caps oldu. {n} yeni hayran.'],
  ['You and an influencer re-enacted a famous soap opera scene. {n} new fans.', 'Bir fenomenle ünlü bir dizi sahnesini yeniden canlandırdınız. {n} yeni hayran.'],
  ['An influencer filmed a "day on set" with you. {n} new fans and a lot of catering footage.', 'Bir fenomen seninle "setteki bir günüm" videosu çekti. {n} yeni hayran ve bolca yemek arası görüntüsü.'],
  ['You taught an influencer to cry on command. Now they cannot stop. {n} new fans.', 'Bir fenomene istediği an ağlamayı öğrettin. Şimdi susmuyor. {n} yeni hayran.'],
  ['An influencer read shopping lists and you acted them out. Milk was heartbreaking. {n} new fans.', 'Bir fenomen alışveriş listesi okudu, sen oynadın. Süt sahnesi yürek dağladı. {n} yeni hayran.'],
];
const INFLUENCER_MISS_MUSIC: Pair[] = [
  ['The influencer called you "the music guy" in every take. Nobody watched it.', 'Fenomen her çekimde sana "şu müzisyen" dedi. Kimse izlemedi.'],
  ['The influencer talked over your chorus to thank a sponsor. Nobody watched it.', 'Fenomen, sponsoruna teşekkür etmek için nakaratının üstüne konuştu. Kimse izlemedi.'],
  ['The influencer spelled your name wrong in the title. Your fans never found the video.', 'Fenomen başlıkta adını yanlış yazdı. Hayranların videoyu bulamadı.'],
  ['The sound was off for the whole video. For a song, that is a problem.', 'Video baştan sona sessiz çıktı. Şarkı videosu için ufak bir sorun.'],
];
const INFLUENCER_MISS_ACTING: Pair[] = [
  ['The influencer kept fixing their hair during your lines. Nobody watched it.', 'Fenomen sen replik söylerken durmadan saçını düzeltti. Kimse izlemedi.'],
  ['The influencer spelled your name wrong in the title. Your fans never found the video.', 'Fenomen başlıkta adını yanlış yazdı. Hayranların videoyu bulamadı.'],
  ['The influencer cut your big scene and kept the part where you trip. Forty people saw it.', 'Fenomen büyük sahneni kesti, tökezlediğin yeri bıraktı. Kırk kişi izledi.'],
  ['The sketch was eleven minutes long and the joke came in the twelfth.', 'Skeç on bir dakikaydı, espri on ikinci dakikadaydı.'],
];

export const moreFameActivities: ActivityDef[] = [
  {
    id: 'fame_video',
    label: (c) => c.t('Shoot a music video', 'Klip çek'),
    description: (c) => c.t('For your latest release. Your label pays, if you have one', 'Son şarkın için. Plak şirketin varsa masrafı o öder'),
    group: 'Fame',
    minAge: 14,
    available: (c) => isPath(c, 'music') && free(c) && fameState(c.p).songs.some((s) => s.released),
    lockReason: locks(needMusic, because('Release a song first', 'Önce bir şarkı yayımla')),
    run: (c) => {
      const f = fameState(c.p);
      const song = f.songs.filter((s) => s.released).reduce((a, b) => (b.year >= a.year ? b : a));
      const cost = f.label ? 0 : wage(c, Math.min(40000, 1500 + f.fans * 0.004));
      c.h.money(-cost);
      const q = Math.max(1, Math.min(100, Math.round(song.quality * 0.6 + c.rng.int(0, 40))));
      const g = gainFans(c, f, f.fans * 0.06 * (q / 60) + q * 60);
      const paid = cost ? c.t(` It cost ${c.h.fmt(cost)}.`, ` Masrafı ${c.h.fmt(cost)} tuttu.`) : '';
      const tier = q >= 75 ? 'hit' : q >= 45 ? 'ok' : 'bad';
      const v = { title: song.title, fans: compact(c, g), tr: c.p.countryId === 'tr', aunt: !!aliveKin(c, 'aunt') };
      return rotateWith(c, `fame_video.${tier}`, VIDEO[tier], v, c.s.year) + paid;
    },
  },
  {
    id: 'fame_podcast',
    label: (c) => (peekFame(c.p)?.podcast ? c.t('Record a podcast episode', 'Podcast bölümü kaydet') : c.t('Start a podcast', 'Podcast başlat')),
    description: (c) => c.t('Talk for an hour. Sponsors come at 50K fans', 'Bir saat konuş. Sponsorlar 50 bin hayranda gelir'),
    group: 'Fame',
    minAge: 16,
    available: (c) => hasPath(c) && free(c),
    lockReason: locks(needPath),
    run: (c) => {
      const f = fameState(c.p);
      if (!f.podcast) {
        const n = c.rng.int(0, PODCASTS.length - 1);
        f.podcastName = n;
        f.podcast = 1;
        const g = gainFans(c, f, f.fans * 0.02 + 300);
        return c.t(
          `You started a podcast called "${PODCASTS[n]}". Episode one was forty minutes about your new microphone. ${compact(c, g)} new fans.`,
          `"${PODCASTS_TR[n]}" adında bir podcast başlattın. İlk bölüm kırk dakika boyunca yeni mikrofonunu anlattı. ${compact(c, g)} yeni hayran.`,
        );
      }
      f.podcast++;
      if (c.rng.chance(0.08)) {
        f.scandals++;
        const lost = loseFans(f, 0.04);
        return c.t(
          `You said something on episode ${f.podcast} that you would very much like to unsay. ${compact(c, lost)} fans left.`,
          `${f.podcast}. bölümde keşke hiç söylemeseydim dediğin bir laf ettin. ${compact(c, lost)} hayran gitti.`,
        );
      }
      const g = gainFans(c, f, f.fans * 0.02 + 300);
      const pay = f.fans >= 50000 ? wage(c, Math.min(30000, f.fans * 0.005)) : 0;
      c.h.money(pay);
      const what = say(c, 'fame_podcast', [
        ['Your guest was two hours late and blamed the traffic.', 'Konuğun iki saat geç kaldı ve trafiği suçladı.'],
        ['You interviewed your own dentist. Surprisingly gripping.', 'Kendi diş hekiminle röportaj yaptın. Şaşırtıcı derecede sürükleyiciydi.'],
        ['A listener sent a voice note that made you cry on air. Your best episode yet.', 'Bir dinleyicinin sesli mesajı seni yayında ağlattı. Şimdiye kadarki en iyi bölümün.'],
        ['You and your guest laughed so hard that most of the episode is just wheezing. People loved it.', 'Konuğunla o kadar güldünüz ki bölümün çoğu hırıltıdan ibaret. İnsanlar bayıldı.'],
        ['You recorded inside a wardrobe for better sound. It worked. You may live there now.', 'Daha iyi ses için gardıropta kayıt yaptın. İşe yaradı. Artık orada yaşayabilirsin.'],
        ['You argued with a guest about ketchup on pizza for a whole episode.', 'Bir konukla bütün bölüm boyunca pizzaya ketçap konur mu diye tartıştın.'],
        // a grandmother only if there is one; otherwise the oldest listener calls in (same slot, same RNG)
        grandmaAlive(c)
          ? ['Your grandmother called in and stole the show.', 'Ninen yayına bağlandı ve bütün ilgiyi üstüne çekti.']
          : ['Your oldest listener, a lady of ninety-one, called in and stole the show.', 'En yaşlı dinleyicin, doksan bir yaşında bir teyze, yayına bağlandı ve bütün ilgiyi üstüne çekti.'],
        ['You recorded a whole episode with the microphone switched off.', 'Bütün bir bölümü mikrofon kapalıyken kaydettin.'],
      ]);
      return pay
        ? c.t(`${what} ${compact(c, g)} new fans and ${c.h.fmt(pay)} from sponsors.`, `${what} ${compact(c, g)} yeni hayran; sponsorlardan da ${c.h.fmt(pay)} geldi.`)
        : c.t(`${what} ${compact(c, g)} new fans.`, `${what} ${compact(c, g)} yeni hayran.`);
    },
  },
  {
    id: 'fame_live',
    label: (c) => c.t('Go live', 'Canlı yayın aç'),
    description: (c) => c.t('Chat with followers. They send gifts', 'Takipçilerinle sohbet et. Hediye gönderirler'),
    group: 'Fame',
    minAge: 13,
    available: (c) => isPath(c, 'social') && free(c),
    lockReason: locks(needSocial),
    run: (c) => {
      const f = fameState(c.p);
      const home = c.p.countryId === 'tr';
      const what = say(c, 'fame_live', [
        home
          ? ['You answered questions for two hours. Someone asked for your simit recipe.', 'İki saat soru cevapladın. Biri simit tarifini sordu.']
          : ['You answered questions for two hours. Someone asked for your pancake recipe.', 'İki saat soru cevapladın. Biri krep tarifini sordu.'],
        ['You played a video game live and lost to a twelve-year-old.', 'Canlı yayında oyun oynadın ve on iki yaşında bir çocuğa yenildin.'],
        home
          ? ['You cooked menemen live. The onion debate lasted longer than the cooking.', 'Canlı yayında menemen yaptın. Soğan tartışması pişirmekten uzun sürdü.']
          : ['You cooked pasta live. The debate about breaking spaghetti lasted longer than the cooking.', 'Canlı yayında makarna yaptın. Spagettiyi kırmak caiz mi tartışması pişirmekten uzun sürdü.'],
        ['You fell asleep live for ten minutes. It is your most-watched stream ever.', 'Canlı yayında on dakika uyuyakaldın. Şimdiye kadarki en çok izlenen yayının oldu.'],
        ['Your cat walked across the keyboard live and ended the stream. The clip went everywhere.', 'Canlı yayında kedin klavyenin üstünden geçip yayını kapattı. O an her yere yayıldı.'],
        ['You read your comments out loud in funny voices. The comments got much nicer, oddly.', 'Yorumları komik seslerle yüksek sesle okudun. Yorumlar tuhaf bir şekilde çok daha nazikleşti.'],
        grandmaAlive(c)
          ? ['You did a live Q&A with your grandmother. She answered every question. You answered none.', 'Ninenle canlı soru-cevap yaptın. Bütün soruları o cevapladı. Sen hiçbirini.']
          : motherAlive(c)
            ? ['You did a live Q&A with your mother. She answered every question, including three about your childhood nobody asked.', 'Annenle canlı soru-cevap yaptın. Bütün soruları o cevapladı; çocukluğunla ilgili kimsenin sormadığı üç soruyu da.']
            : ["You did a live Q&A with the corner shopkeeper. He answered every question. You answered none.", 'Mahallenin bakkalıyla canlı soru-cevap yaptın. Bütün soruları o cevapladı. Sen hiçbirini.'],
        ['You tried to learn a song live with the chat as your teacher. Two thousand teachers, zero agreement.', 'Sohbet kısmını öğretmen yapıp canlı yayında şarkı öğrenmeye çalıştın. İki bin öğretmen, sıfır uzlaşma.'],
      ]);
      const gifts = wage(c, Math.min(20000, 20 + f.fans * 0.004));
      c.h.money(gifts);
      const g = gainFans(c, f, f.fans * 0.03 + 200);
      return c.t(`${what} Viewers sent ${c.h.fmt(gifts)} in gifts and ${compact(c, g)} new followers came.`, `${what} İzleyiciler ${c.h.fmt(gifts)} değerinde hediye gönderdi, ${compact(c, g)} yeni takipçi geldi.`);
    },
  },
  {
    id: 'fame_influencer',
    label: (c) => c.t('Team up with an influencer', 'Bir fenomenle ortak video çek'),
    description: (c) => c.t('Reach their followers. Needs 2K fans', 'Onun takipçilerine ulaş. 2 bin hayran gerekir'),
    group: 'Fame',
    minAge: 13,
    available: (c) => (isPath(c, 'music') || isPath(c, 'acting')) && free(c) && fameState(c.p).fans >= 2000,
    lockReason: locks(when((c) => !isPath(c, 'music') && !isPath(c, 'acting'), 'Needs a music or acting career', 'Müzik ya da oyunculuk kariyeri gerekir'), needFans(2000)),
    run: (c) => {
      const f = fameState(c.p);
      const music = f.path === 'music';
      if (c.rng.chance(0.8)) {
        // one rng call, as before
        const lines = music ? INFLUENCER_MUSIC : INFLUENCER_ACTING;
        const [en, tr] = lines[pickIndex(c, `fame_influencer.${music ? 'music' : 'acting'}`, lines.length)];
        const n = compact(c, gainFans(c, f, f.fans * 0.1 + 1000));
        return c.t(en.replace('{n}', n), tr.replace('{n}', n));
      }
      c.h.stat('happiness', -2);
      return rotate(c, `fame_influencer.miss.${music ? 'music' : 'acting'}`, music ? INFLUENCER_MISS_MUSIC : INFLUENCER_MISS_ACTING, c.s.year);
    },
  },
  {
    id: 'fame_charity',
    label: (c) => c.t('Do charity work', 'Hayır işi yap'),
    description: (c) => c.t('+Happiness, a few fans', '+Mutluluk, birkaç hayran'),
    group: 'Fame',
    minAge: 12,
    available: (c) => hasPath(c) && free(c) && fameOf(c) >= 15,
    lockReason: locks(needPath, needFame(15)),
    run: (c) => {
      const f = fameState(c.p);
      c.h.stat('happiness', 5);
      const what = line(c, [
        ["You read stories at a children's hospital and did all the voices.", 'Bir çocuk hastanesinde masal okudun, bütün karakterleri seslendirdin.'],
        [`You auctioned your ${byPath(c, ['stage outfit', 'first ring light', 'costume'], ['', '', ''])} for an animal shelter. A dentist bought it.`, `${byPath(c, ['', '', ''], ['Sahne kıyafetini', 'İlk halka ışığını', 'Kostümünü'])} bir hayvan barınağı için açık artırmaya çıkardın. Bir diş hekimi aldı.`],
        ['You planted trees with a school class. A ten-year-old corrected your technique.', 'Bir okul sınıfıyla ağaç diktin. On yaşında bir çocuk tekniğini düzeltti.'],
        ['You served soup at a community kitchen. Nobody recognised you, which was nice.', 'Bir aşevinde çorba dağıttın. Kimse seni tanımadı; bu da hoşuna gitti.'],
      ]);
      const g = gainFans(c, f, f.fans * 0.02 + 300);
      return c.t(`${what} ${compact(c, g)} new fans.`, `${what} ${compact(c, g)} yeni hayran.`);
    },
  },
  {
    id: 'fame_stylist',
    label: (c) => c.t('Hire a stylist', 'Stilist tut'),
    description: (c) => c.t('+Looks, costs money', '+Görünüş, para ister'),
    group: 'Fame',
    minAge: 15,
    available: (c) => hasPath(c) && free(c),
    lockReason: locks(needPath),
    run: (c) => {
      const cost = wage(c, 2000);
      c.h.money(-cost);
      c.h.stat('looks', c.rng.int(2, 4));
      const what = say(c, 'fame_stylist', [
        ['Your stylist burned your favourite cargo shorts. In a ceremony.', 'Stilistin en sevdiğin kargo şortunu yaktı. Törenle.'],
        ['Your stylist put you in a hat. You are now a hat person. There is no going back.', 'Stilistin sana bir şapka giydirdi. Artık şapkasız sokağa çıkamıyorsun. Dönüşü yok.'],
        ['Your stylist threw out everything you own with a logo on it. Your wardrobe is three socks.', 'Stilistin logolu ne varsa attı. Gardırobunda üç çorap kaldı.'],
        ['Your stylist made you practice walking. Apparently you have been doing it wrong for years.', 'Stilistin sana yürüme alıştırması yaptırdı. Meğer yıllardır yanlış yürüyormuşsun.'],
        ['Your stylist chose a colour palette for you called "autumn dusk". You are autumn dusk now.', 'Stilistin sana "sonbahar alacakaranlığı" adında bir renk paleti seçti. Artık sen de bir sonbahar alacakaranlığısın.'],
        ['Your stylist sent you down a red carpet in shoes you cannot walk in. You stood very still and looked mysterious.', 'Stilistin seni içinde yürüyemediğin ayakkabılarla kırmızı halıya gönderdi. Kıpırdamadan durup gizemli göründün.'],
        ['Your stylist called your haircut "brave". It was not a compliment.', 'Stilistin saç kesimine "cesur" dedi. İltifat değildi.'],
        motherAlive(c)
          ? ['You got a whole new look. Your own mother walked past you in the street.', 'Baştan aşağı yeni bir tarzın oldu. Öz annen sokakta yanından geçip gitti.']
          : ['You got a whole new look. Your oldest friend walked straight past you in the street.', 'Baştan aşağı yeni bir tarzın oldu. En eski arkadaşın sokakta yanından geçip gitti.'],
      ]);
      return c.t(`${what} It cost ${c.h.fmt(cost)}.`, `${what} Masrafı ${c.h.fmt(cost)} tuttu.`);
    },
  },
];
