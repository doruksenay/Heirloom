import type { Ctx, EventDef } from '../types';
import { registerHeirlooms } from '../../engine/heirlooms';
import { aliveKin } from '../base/kin';
import { inTR } from './common';

// The bağlama (a long-necked Turkish lute): the Türkiye pack's own heirloom. It is registered here, so only a
// game with this pack loaded can ever hand one out; once a family has it, it passes down like any other
// heirloom and hangs on the living-room wall (ui/scene/Salon.tsx).

registerHeirlooms([{ id: 'baglama', icon: 'music', effect: '+Happiness every year', effectTr: 'Her yıl +Mutluluk' }]);

const NAME = (c: Ctx) => c.t("Grandpa's bağlama", 'Dedenin bağlaması');

/** ContentPack.onYear part: the bağlama lifts the house a little every year, wherever the family lives now. */
export function baglamaOnYear(c: Ctx): void {
  if (c.h.hasHeirloom('baglama')) c.h.stat('happiness', 1);
}

export const baglamaEvents: EventDef[] = [
  {
    id: 'tr.baglama',
    category: 'childhood',
    minAge: 9,
    maxAge: 17,
    once: true,
    repeat: 'once_per_dynasty',
    weight: 40,
    when: (c) => inTR(c) && aliveKin(c, 'grandparent', 'male') && !c.h.hasHeirloom('baglama'),
    title: (c) => c.t('Grandpa takes his bağlama (a Turkish lute) down from the wall.', 'Deden duvardaki bağlamayı indiriyor.'),
    text: (c) =>
      c.t(
        'He tunes it by ear, plays a folk song (türkü) from his village, and holds it out to you. "My father carved this neck. Now it is yours."',
        'Kulaktan akort ediyor, köyünün bir türküsünü çalıyor ve bağlamayı sana uzatıyor: "Sapını babam oydu. Artık senin."',
      ),
    choices: [
      {
        id: 'learn',
        label: (c) => c.t('Ask him to teach you', 'Çalmayı öğretmesini iste'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('smarts', 1);
          c.h.addHeirloom('baglama', NAME(c), c.t('He taught you three songs on it, one finger at a time.', 'Üç türküyü parmak parmak, bu sazla öğretti sana.'));
          return c.t(
            'Every Sunday he moved your fingers along the frets. By winter you could play one türkü badly and he cried anyway.',
            'Her pazar parmaklarını perdelerde gezdirdi. Kışa kadar bir türküyü kötü de olsa çalabiliyordun; o yine de ağladı.',
          );
        },
        tone: 'good',
      },
      {
        id: 'wall',
        label: (c) => c.t('Hang it back on the wall, at your place', 'Kendi evinde duvara as'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.addHeirloom('baglama', NAME(c), c.t('It hung on his wall for fifty years before it hung on yours.', 'Senin duvarına asılmadan önce elli yıl onun duvarında asılı durdu.'));
          return c.t(
            'You hung it on the nail above the sofa, exactly as he did. Nobody plays it. Everybody looks at it.',
            'Kanepenin üstündeki çiviye, tıpkı onun gibi astın. Kimse çalmıyor, herkes bakıyor.',
          );
        },
      },
      {
        id: 'guitar',
        label: (c) => c.t('Say you would rather have a guitar', 'Gitarı tercih ettiğini söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t(
            'He laughed, hung the bağlama back on his own wall, and said it would wait for whoever wanted it.',
            'Güldü, bağlamayı kendi duvarına geri astı. "İsteyen olursa bekliyor" dedi.',
          );
        },
      },
    ],
  },
  {
    id: 'tr.baglama_gathering',
    category: 'family',
    minAge: 25,
    once: true,
    weight: 20,
    when: (c) => inTR(c) && c.h.hasHeirloom('baglama'),
    title: (c) => c.t('At a family dinner someone points at the bağlama on the wall.', 'Bir aile yemeğinde biri duvardaki bağlamayı gösteriyor.'),
    text: (c) => c.t('"Come on, play something." The whole table goes quiet and waits.', '"Hadi bir şey çal." Bütün sofra susup bekliyor.'),
    choices: [
      {
        id: 'play',
        label: (c) => c.t('Play a türkü', 'Bir türkü çal'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t(
            'You missed half the notes. By the second verse the whole table was singing and nobody noticed.',
            'Notaların yarısını kaçırdın. İkinci kıtada bütün sofra söylüyordu, kimse fark etmedi.',
          );
        },
        tone: 'good',
      },
      {
        id: 'pass',
        label: (c) => c.t('Hand it to the youngest at the table', 'Sofradaki en küçüğe uzat'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t(
            'The child plucked one string, very seriously, and bowed. It got the biggest applause of the night.',
            'Çocuk ciddi ciddi tek bir tele dokundu ve eğilip selam verdi. Gecenin en büyük alkışını o aldı.',
          );
        },
      },
    ],
  },
];
