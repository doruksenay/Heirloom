import type { Ctx } from '../types';
import type { GameState } from '../../engine/types';
import { compact as compactN, fameLevel, peekFame } from './state';
import { type Lock, when } from '../locks';

export const fameOf = (c: Ctx) => fameLevel(peekFame(c.p)?.fans ?? 0);
export const hasPath = (c: Ctx) => !!peekFame(c.p)?.path;
export const free = (c: Ctx) => c.p.jailYears === 0;
// why a fame activity is locked (content/locks.ts)
const onPath = (c: Ctx, path: string) => peekFame(c.p)?.path === path;
export const needPath = when((c) => !hasPath(c), 'Take a road to fame first', 'Önce şöhret yoluna gir');
export const needMusic = when((c) => !onPath(c, 'music'), 'Needs a music career', 'Müzik kariyeri gerekir');
export const needSocial = when((c) => !onPath(c, 'social'), 'Needs a social media career', 'Sosyal medya kariyeri gerekir');
export const needActing = when((c) => !onPath(c, 'acting'), 'Needs an acting career', 'Oyunculuk kariyeri gerekir');
export const needFans =
  (n: number): Lock =>
  (c) => (peekFame(c.p)?.fans ?? 0) < n && c.t(`Needs ${n.toLocaleString('en-US')} followers`, `${n.toLocaleString('tr-TR')} takipçi gerekir`);
export const needFame =
  (n: number): Lock =>
  (c) => fameOf(c) < n && c.t(`Needs Fame ${n} (now ${Math.round(fameOf(c))})`, `Şöhret ${n} gerekir (şu an ${Math.round(fameOf(c))})`);

/** Fan counts in the story language: 12.3K / 12,3 B. */
export const compact = (c: Ctx | GameState, n: number) => compactN(n, c.lang ?? 'en');

// The family-on-air helpers moved to the shared layer (content/shared/family-on-air.ts): the Campus pack uses them too.
export { motherAlive, grandmaAlive } from '../shared/family-on-air';
