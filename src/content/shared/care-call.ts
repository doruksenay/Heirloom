import type { Ctx } from '../types';
import type { Pair } from '../base/lines';

// The Care pack's part of "Call your parents" (playtest round 6, #47: the Family tab listed the same call twice).

/** The pack's youngest caller, as its own activity had it. */
const CARE_CALL_AGE = 16;
/** What the pack adds to the call: its own activity's numbers, on top of the base game's. */
export const CARE_CALL_GAIN = { happiness: 2, closeness: 2 };

/** The Care pack is on and the player is old enough for its calls. */
export const careCall = (c: Ctx): boolean => c.age >= CARE_CALL_AGE && c.s.enabledPacks.includes('care');

export const CARE_CALL: Pair[] = [
  ['You rang and heard about the neighbour’s hip, the price of eggs and a dream with a goat in it. It was lovely.', 'Aradın; komşunun kalçasını, yumurta fiyatını ve içinde keçi olan bir rüyayı dinledin. Çok güzeldi.'],
  ['A long call. The best part was the pause before “Well. Look after yourself.”', 'Uzun bir görüşme. En güzel kısmı “Neyse. Kendine iyi bak” öncesindeki duraklamaydı.'],
  ['You asked what they had for lunch and got an answer that went back to 1964.', 'Öğle yemeğinde ne yediklerini sordun ve 1964’e kadar uzanan bir cevap aldın.'],
  ['You rang during their programme. They talked over it, which was the programme’s fault.', 'Programlarının tam ortasında aradın. Programın üstüne konuştular; suç programdaydı.'],
  ['They answered on the ninth ring, breathless, and had been in the garden the whole time.', 'Dokuzuncu çalışta nefes nefese açtılar; bütün vakit bahçedeymişler.'],
  ['A short call. They said “Eat something” four times and “I love you” once, in the same tone.', 'Kısa bir görüşme. Dört kez “Bir şey ye”, bir kez “Seni seviyorum” dediler; ikisini de aynı sesle.'],
  ['You called to ask a recipe. You came away with the recipe and a verdict on your haircut.', 'Bir tarifi sormak için aradın. Tarifle birlikte saç modeline dair bir hüküm de aldın.'],
  ['They told you about a wedding you had not been invited to, in forensic detail.', 'Davet edilmediğin bir düğünü adli tıp titizliğiyle anlattılar.'],
  ['The line crackled, and neither of you minded. It was mostly the sound of someone being there.', 'Hat çıtırdadı ve ikiniz de takmadınız. Çoğu, birinin orada olmasının sesiydi.'],
  ['You asked how they slept. Forty minutes later you knew about the whole street’s night.', 'Nasıl uyuduklarını sordun. Kırk dakika sonra bütün sokağın gecesini öğrenmiştin.'],
  ['They put the phone down by accident and you listened to their kitchen for a minute. It was lovely.', 'Telefonu yanlışlıkla bıraktılar ve bir dakika mutfaklarını dinledin. Çok güzeldi.'],
];
