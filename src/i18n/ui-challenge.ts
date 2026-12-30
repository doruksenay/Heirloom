// Interface strings for the Dynasty Challenge (engine/challenge.ts), Turkish.
export const TR_CHALLENGE: Record<string, string> = {
  'Dynasty Challenge': 'Hanedan Mücadelesi',
  'Ten generations, starting with nothing. Every life scores points.': 'Sıfırdan başlayan on kuşak. Her hayat puan kazandırır.',
  'Points: 10 a year lived, 1 for each {per} left (up to 2,000), 80 a child, 40 a grandchild, 150 a life goal, 50 an heirloom, and 300 for a life that starts under {climb} and ends over it. Amounts are in US dollars or their local equivalent. The founder gets no help from home after 18. Only a full run of ten lives sets a best.':
    'Puanlar: yaşanan her yıl 10, bırakılan her {per} için 1 (en fazla 2.000), çocuk başına 80, torun başına 40, hayat hedefi başına 150, yadigâr başına 50 ve {climb} altında bir servetle başlayan hayat bu eşiğin üstünde biterse 300. Tutarlar ABD doları ya da yerel karşılığıdır. Kurucu 18 yaşından sonra aileden yardım almaz. Rekoru yalnızca on hayatı tamamlanan bir koşu kırar.',
  'Start the challenge': 'Mücadeleye başla',
  'Best: {n} points': 'En iyi: {n} puan',
  'Challenge': 'Mücadele',
  '+{score} points · total {total} · generation {g}/{max}': '+{score} puan · toplam {total} · kuşak {g}/{max}',
  'This life': 'Bu hayat',
  '+{score} points · generation {g}/{max}': '+{score} puan · kuşak {g}/{max}',
  'Challenge complete: {total} points': 'Mücadele tamamlandı: {total} puan',
  'The line ended early: {total} points': 'Soy erken bitti: {total} puan',
  'New best!': 'Yeni rekor!',
  // playtest round 3: the header wrapped to two lines at 390px
  '{name} · Gen {n}/{max} · ~{score} pts': '{name} · Kuşak {n}/{max} · ~{score} puan',
  'The line ended early: {total} points (only a full run sets a best)': 'Soy erken bitti: {total} puan (rekoru yalnızca tamamlanan koşu kırar)',
  Points: 'Puanlar',
  // playtest round 3 (Y7 of that report): "yıllar 820" read as 820 years
  'years {n}': 'yaşam {n} puan',
  'money {n}': 'servet {n} puan',
  'children {n}': 'çocuklar {n} puan',
  'grandchildren {n}': 'torunlar {n} puan',
  'goals {n}': 'hedefler {n} puan',
  'heirlooms {n}': 'yadigârlar {n} puan',
  // playtest round 6 (#51): the 300 points are for the money a life ends with, round 7: only a life that starts under it
  'over the wealth threshold {n}': 'servet eşiğini aşma {n} puan',
};
