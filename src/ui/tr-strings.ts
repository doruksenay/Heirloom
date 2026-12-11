// Turkish interface strings added in round 4 (Life screen, store, heir cards, job listing, avatars).
// Merged into TR in src/i18n/ui.ts, so T() and the i18n test see them like any other entry.
export const TR_UI4: Record<string, string> = {
  // life screen
  'Show stats': 'İstatistikleri göster',
  Rewind: 'Geri al',

  // heir cards
  Niece: 'Yeğen',
  Nephew: 'Yeğen',
  'Little one': 'Henüz küçük',
  'In school': 'Okulda',
  'No job yet': 'Henüz işi yok',
  'In your will': 'Vasiyette adı var',
  '{n} kid': '{n} çocuk',
  '{n} kids': '{n} çocuk',
  '{n} heirloom': '{n} yadigâr',
  '{n} heirlooms': '{n} yadigâr',

  // job board
  'Job listings': 'İş ilanları',
  Later: 'Sonra',
  Fields: 'Alanlar',
  All: 'Hepsi',
  'Nothing here you can apply for yet.': 'Burada henüz başvurabileceğin bir ilan yok.',
  "Hide jobs you can't get yet": 'Henüz giremediğin işleri gizle',
  "{n} job you can't get yet": 'Henüz giremediğin {n} iş',
  "{n} jobs you can't get yet": 'Henüz giremediğin {n} iş',
  'Part-time': 'Yarı zamanlı',
  Freelance: 'Serbest',
  'up to {title}': 'en üstte {title}',
  'Apply for {title}, {pay} a year': '{title} ilanına başvur, yıllık {pay}',
  '{n} opening you can apply for. Salaries are per year.': 'Başvurabileceğin {n} ilan var. Maaşlar yıllık.',
  '{n} openings you can apply for. Salaries are per year.': 'Başvurabileceğin {n} ilan var. Maaşlar yıllık.',
  'Good odds': 'Şansın yüksek',
  'Fair odds': 'Şansın orta',
  'Long shot': 'Zor ihtimal',

  // occupational training for living family and friends
  'Occupational training': 'Mesleki eğitim',
  'Training completed in {year}': 'Eğitim {year} yılında tamamlandı',
  'Training since {year} · {progress}/{required} steps': '{year} yılından beri eğitimde · {progress}/{required} aşama',
  'Training since {year} · {progress} of {required} steps': '{year} yılından beri eğitimde · {required} aşamanın {progress} aşaması tamamlandı',
  'Training completed in {year}; hired as {job}.': 'Eğitim {year} yılında tamamlandı; {job} olarak işe başladı.',
  'Training completed in {year}; promoted to {job}.': 'Eğitim {year} yılında tamamlandı; {job} olarak terfi etti.',
  'Training completed in {year}; earned a qualification.': 'Eğitim {year} yılında tamamlandı; mesleki yeterlilik kazandı.',
  'Training completed in {year}; found a job.': 'Eğitim {year} yılında tamamlandı; iş buldu.',
  'Training completed in {year}; got a promotion.': 'Eğitim {year} yılında tamamlandı; terfi etti.',
  'Training progress for {name}': '{name} için eğitim ilerlemesi',
  'Practice together': 'Birlikte pratik yap',
  'You prepared together.': 'Birlikte hazırlandınız.',
  'Practiced with support from someone close.': 'Bir yakınıyla pratik yaptı.',

  // settings
  'For {name} in this life. Each heir finds their own way.': 'Bu hayatta {name} için geçerli. Her varis kendi yolunu bulur.',

  // store
  'The whole life is free: jobs, love, family, street crime, a first taste of fame and Türkiye. Packs add depth on top.':
    'Hayatın tamamı ücretsiz: işler, aşk, aile, sokak suçları, şöhrete ilk adım ve Türkiye. Paketler bunun üstüne derinlik katar.',
  'Save {n}%': '%{n} tasarruf',
  'What you get': 'Neler var',
  'Included for everyone': 'Herkese dahil',
  'Included with Heirloom+': 'Heirloom+ ile geldi',
  'Also included in Heirloom+': 'Heirloom+ içinde de var',
  'Instead of {p} one by one': 'Tek tek alsan {p}',
  // heir cards: the home's value and the cash on top of it
  Cash: 'Nakit',
  '+{amount} cash': '+{amount} nakit',
  Buy: 'Satın al',
  // round 5 (consistency): heir card labels, family tab kinship, mortgage, activities
  'Home {amount}': 'Ev {amount}',
  '{amount} cash': '{amount} nakit',
  Mortgage: 'Konut kredisi',
  '{n} year to go': '{n} yıl kaldı',
  '{n} years to go': '{n} yıl kaldı',
  'Paid off': 'Ödenen',
  'Left to pay': 'Kalan borç',
  'Yearly payment': 'Yıllık taksit',
  'Bonus: a short ad gives you 2 more activities this year.': 'Bonus: kısa bir reklam izlersen bu yıl 2 aktivite hakkı daha kazanırsın.',
  Watch: 'İzle',

  // two-tab guard (platform/tab-lock.ts)
  'Heirloom is open in another tab': 'Heirloom başka bir sekmede açık',
  'To keep your family safe, only one tab saves at a time. This tab has paused.': 'Aileni korumak için aynı anda yalnızca bir sekme kayıt yapar. Bu sekme durakladı.',
  'Continue in this tab': 'Bu sekmede devam et',
};
