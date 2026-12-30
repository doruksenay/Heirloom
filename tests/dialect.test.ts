import { describe, expect, it } from 'vitest';
import { dialectOf, localizeEn } from '../src/i18n/dialect';
import { interactionsFor } from '../src/engine/interactions';
import { allRibbons, ribbonDesc, ribbonName } from '../src/engine/ribbons';
import { homeTitle } from '../src/content/base/activities-home';
import { newGame } from '../src/engine/game';
import { inDialect, setUiCountry, setUiLang, T, TR } from '../src/i18n/ui';

describe('English dialects', () => {
  it('picks the dialect from the country of the life', () => {
    expect(dialectOf('us')).toBe('us');
    expect(dialectOf('uk')).toBe('uk');
    expect(dialectOf('ca')).toBe('ca');
    expect(dialectOf('de')).toBe('us');
    expect(dialectOf('tr')).toBe('us');
  });

  it('writes American in the US', () => {
    const t = (s: string) => localizeEn(s, 'us');
    expect(t('Your favourite neighbour apologised.')).toBe('Your favorite neighbor apologized.');
    expect(t('Mum cried, Mummy laughed. MUM!')).toBe('Mom cried, Mommy laughed. MOM!');
    expect(t('A grey moustache and a cheque for the licence.')).toBe('A gray mustache and a check for the license.');
    expect(t('You were travelling to the centre of town.')).toBe('You were traveling to the center of town.');
    expect(t('He labelled the biscuits and ate the crisps with the pram.')).toBe('He labeled the cookies and ate the chips with the stroller.');
    expect(t('You started primary school. The head teacher waved.')).toBe('You started elementary school. The principal waved.');
    expect(t('Best holiday ever. You went on holiday together.')).toBe('Best vacation ever. You went on vacation together.');
    expect(t('A flat tyre.')).toBe('A flat tire.');
    expect(t('A flat two streets away. You bought the flat with a mortgage. Your small flat. They build flats.')).toBe(
      'An apartment two streets away. You bought the apartment with a mortgage. Your small apartment. They build apartments.',
    );
    expect(t('The joke fell flat. The shirt was ironed flat.')).toBe('The joke fell flat. The shirt was ironed flat.');
    expect(t('One torch and a box of candles. You queued up. The queue went round the block.')).toBe(
      'One flashlight and a box of candles. You lined up. The line went round the block.',
    );
    expect(t('You practised the piano and recognised the organisation.')).toBe('You practiced the piano and recognized the organization.');
    expect(t('Buy a flat outright. A €138,000 flat in The Hague. You showed the same flat 41 times. Each flat is small. A recognisable face by torchlight.')).toBe(
      'Buy an apartment outright. A €138,000 apartment in The Hague. You showed the same apartment 41 times. Each apartment is small. A recognizable face by flashlight.',
    );
    expect(t('Barbaros Primary School. She sighed in B flat. The bay was flat as glass.')).toBe('Barbaros Elementary School. She sighed in B flat. The bay was flat as glass.');
    expect(t('Your mobile phone rang. The car boot was full.')).toBe('Your cell phone rang. The trunk was full.');
  });

  it('writes Canadian in Canada: American words and -ize, but -our, -re and grey stay', () => {
    const t = (s: string) => localizeEn(s, 'ca');
    expect(t('Your favourite neighbour apologised at the centre.')).toBe('Your favourite neighbour apologized at the centre.');
    expect(t('Mum bought a grey jumper. The holiday cottage is a flat.')).toBe('Mom bought a grey sweater. The cottage is an apartment.');
    expect(t('You practised. The cheque cleared.')).toBe('You practised. The cheque cleared.');
  });

  it('writes British in the UK', () => {
    const t = (s: string) => localizeEn(s, 'uk');
    expect(t('Your favorite neighbor apologized to mom.')).toBe('Your favourite neighbour apologised to mum.');
    expect(t('A gray sidewalk by the elementary school. Candy for the vacation.')).toBe('A grey pavement by the primary school. Sweets for the holiday.');
    expect(t('You rang the colourful flat.')).toBe('You rang the colourful flat.');
  });

  it('leaves words that only look British alone, in every dialect', () => {
    const same = 'You were surprised. A promise, a tour, four hours, your noise, a raise, the exercise, flour, pour, a tortoise, advised, otherwise, sunrise, the Grayson family, a tire that you tire of.';
    for (const c of ['us', 'ca', 'uk', 'de']) expect(localizeEn(same, c)).toBe(same);
  });

  it('is idempotent and keeps Turkish names and punctuation intact', () => {
    const samples = [
      'Your favourite neighbour Gül apologised, “Mum!” she said. ₺1,283,440 for a flat in Zonguldak.',
      'A flat tyre, a flat two streets away, and a grey day on holiday.',
      'The queue for the cinema, the car park and the crisps.',
    ];
    for (const c of ['us', 'ca', 'uk']) {
      for (const s of samples) {
        const once = localizeEn(s, c);
        expect(localizeEn(once, c)).toBe(once);
      }
    }
    expect(localizeEn('Gül paid ₺1,283,440 for a flat in Zonguldak.', 'us')).toBe('Gül paid ₺1,283,440 for an apartment in Zonguldak.');
  });
});

describe('torch idiom', () => {
  it('keeps "passed the torch" but still converts the lamp', () => {
    for (const c of ['us', 'ca', 'uk']) expect(localizeEn('At 66, you passed the torch to Asya. Carry the torch.', c)).toBe('At 66, you passed the torch to Asya. Carry the torch.');
    expect(localizeEn('One torch in the drawer.', 'us')).toBe('One flashlight in the drawer.');
  });
});

describe('flat-pack', () => {
  it('stays flat-pack in every dialect', () => {
    for (const c of ['us', 'ca', 'uk']) expect(localizeEn('You bought a flat-pack wardrobe and the flat pack was heavy.', c)).toBe('You bought a flat-pack wardrobe and the flat pack was heavy.');
  });
});

describe('playtest round 8: words the dialects had missed (102, 103)', () => {
  const at = (country: string) => (s: string) => localizeEn(s, country);

  it('American: schedule, two weeks, in the hospital', () => {
    const t = at('us');
    expect(t('Accept the rota')).toBe('Accept the schedule');
    expect(t('A rota went up on the fridge. Draw up a rota together.')).toBe('A schedule went up on the fridge. Draw up a schedule together.');
    expect(t('She spent a week in hospital. An old friend is in hospital.')).toBe('She spent a week in the hospital. An old friend is in the hospital.');
    expect(t('Go to hospital')).toBe('Go to the hospital');
    expect(t('A fortnight later. In a fortnight. The first fortnight. A miserable fortnight.')).toBe('Two weeks later. In two weeks. The first two weeks. A miserable two weeks.');
    expect(t('A doctor in A&E sighed.')).toBe('A doctor in the ER sighed.');
    // the building, not the stay
    expect(t('You live in hospital corridors, on food from hospital staff, in the hospital.')).toBe('You live in hospital corridors, on food from hospital staff, in the hospital.');
  });

  it('British: petrol only at the pump, A&E, biscuits', () => {
    const t = at('uk');
    expect(t('Go (£176 for gas and snacks). Ask for gas money. The gas station coffee. A gas-station burrito.')).toBe('Go (£176 for petrol and snacks). Ask for petrol money. The petrol station coffee. A petrol-station burrito.');
    const same = 'The gas bill dropped. The gas alarm went off. You left the gas on. They turned off the gas. You ran out of gas; your hands felt like bricks.';
    expect(t(same)).toBe(same);
    expect(t('Six hours later in the ER, you ate the cookies. Go to the emergency room.')).toBe('Six hours later in A&E, you ate the biscuits. Go to A&E.');
    expect(t('Her answer, the error, a fortune cookie. Your cat Cookie sleeps.')).toBe('Her answer, the error, a fortune cookie. Your cat Cookie sleeps.');
    expect(at('us')('Your dog Biscuit ate the biscuits.')).toBe('Your dog Biscuit ate the cookies.');
  });

  it('British: whoever shares the ward or the dorm room is a roommate, the flat a flatmate', () => {
    expect(at('uk')('A few nights in hospital. Your roommate Archie talks in their sleep.')).toBe('A few nights in hospital. Your roommate Archie talks in their sleep.');
    expect(at('uk')('Your flatmate cooked.')).toBe('Your flatmate cooked.');
    expect(at('us')('Your flatmate cooked.')).toBe('Your roommate cooked.');
  });

  it('Canadian: the Canadian spelling back from an American one', () => {
    const t = at('ca');
    expect(t('Your favorite neighbor traveled to the center for gray jewelry of every color.')).toBe('Your favourite neighbour travelled to the centre for grey jewellery of every colour.');
    expect(t('Ask for gas money. You ate the cookies.')).toBe('Ask for gas money. You ate the cookies.');
  });

  it('stays the same when it is run twice', () => {
    const lines = ['A fortnight in hospital, then A&E, the ER and the emergency room.', 'Gas money, a gas-station, petrol, cookies and a rota.', 'Color, colour, traveled, travelled, center, gray.'];
    for (const c of ['us', 'ca', 'uk']) for (const l of lines) expect(localizeEn(at(c)(l), c)).toBe(at(c)(l));
  });

  it('labels: interactions, the home title, ribbons and interface strings', () => {
    const game = (countryId: string, city: string) =>
      newGame({ firstName: 'Ann', lastName: 'Stone', gender: 'female', countryId, city, seed: 1, scenario: 'family_loan' }, { version: 1, entitlements: [], settings: { lang: 'en', language: 'en' }, ribbons: [], tips: [] } as never);
    const labels = (countryId: string, city: string) => {
      const s = game(countryId, city);
      return s.player.relations.flatMap((r) => interactionsFor(s, r.personId).map((o) => o.label));
    };
    expect(labels('us', 'Boston')).toEqual(expect.arrayContaining(['Apologize', 'Go on vacation together']));
    expect(labels('uk', 'Leeds')).toEqual(expect.arrayContaining(['Apologise', 'Go on holiday together']));
    expect(homeTitle('flat', 'Boston', 'en', 'us')).toBe('Your apartment in Boston');
    expect(homeTitle('flat', 'Leeds', 'en', 'uk')).toBe('Your flat in Leeds');
    setUiLang('en');
    setUiCountry('us');
    try {
      const text = allRibbons().flatMap((r) => [inDialect(ribbonName(r, 'en')), inDialect(ribbonDesc(r, 'en'))]).join(' ');
      expect(text).toMatch(/neighborhood/);
      expect(text).not.toMatch(/neighbour|kilometre|favour|colour/);
      expect(T('Your own flat (a family gift)')).toBe('Your own apartment (a family gift)');
      expect(T('Instalment: up to {amount} a year, when the shop can pay', { amount: '$1' })).toBe('Installment: up to $1 a year, when the shop can pay');
      // no {placeholder} of any label is reworded
      for (const k of Object.keys(TR)) expect(T(k).match(/\{\w+\}/g), k).toEqual(k.match(/\{\w+\}/g));
      setUiCountry('uk');
      expect(T('Your own flat (a family gift)')).toBe('Your own flat (a family gift)');
      setUiLang('tr');
      expect(inDialect('colour')).toBe('colour');
    } finally {
      setUiCountry(undefined);
      setUiLang('en');
    }
  });
});
