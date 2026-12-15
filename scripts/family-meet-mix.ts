// Measures the meeting mix (Doruk 2026-12-14, decision 1; trial weights in engine/family-memory.ts MEETING_MIX) on real
// play: N families per language, each founder answering every household request the same way (refuse, lend or gift, in
// turn), two generations. Counts (a) the roll of every old story that could meet in generation 2 (a living verified
// child, not kin, weight > 0), before and after fitting; (b) the meetings that actually happened, by kind.
// `npx vite-node scripts/family-meet-mix.ts [n=60] [tr|en|both]`
import './demo-library';
import { ageUp, canPassTorch, choose, continueAsChild, heirs, newGame, passTorch, torchHeirs } from '../src/engine/game';
import { MEETING_MIX, familyMemory, isKinHousehold, meetingKind, memoryCounterpart, type MeetingKind } from '../src/engine/family-memory';
import { HEIR_PICKS } from './family-memory-demo';
import type { GameState } from '../src/engine/types';

type K = MeetingKind | 'none';
export function measure(n: number, langs: ('tr' | 'en')[]) {
  const rolls: Record<string, number> = {};
  const fired: Record<string, number> = {};
  let families = 0;
  let withStory = 0;
  let withMeeting = 0;
  for (const lang of langs)
    for (let seed = 1; seed <= n; seed++) {
      const first = ['refuse', 'lend', 'gift'][seed % 3];
      let s: GameState = newGame(
        { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed },
        { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
      );
      families++;
      const seen = new Set<string>();
      let met = false;
      const answer = () => {
        let g = 0;
        while (s.pending && g++ < 8) {
          const ev = s.pending.eventId;
          const open = s.pending.choices.filter((c) => !c.disabled);
          let want: string | undefined;
          if (ev === 'base.hh_ask') want = first;
          else if (ev === 'base.hh_heir') want = HEIR_PICKS.find((id) => open.some((c) => c.id === id));
          if (ev === 'base.hh_memory' || ev === 'base.hh_meet') {
            const k = ev === 'base.hh_memory' ? 'business' : String(s.pending.vars.mk);
            fired[k] = (fired[k] ?? 0) + 1;
            met = true;
          }
          choose(s, ((want && open.find((c) => c.id === want)) || open[0]).id);
        }
      };
      const roll = () => {
        if (s.dynasty.generation < 2 || !s.households) return;
        for (const hh of s.households.list) {
          if (hh.archived || isKinHousehold(s, hh)) continue;
          const m = familyMemory(s, hh);
          if (!m.source || m.outcome === 'unknown' || m.outcome === 'lost' || m.weight <= 0) continue;
          const key = `${hh.id}:${m.source.y}`;
          if (seen.has(key)) continue;
          const kid = memoryCounterpart(s, hh, m.source);
          if (!kid) continue;
          seen.add(key);
          // the raw roll (unfitted) and the fitted kind
          const raw = rawRoll(s, hh.id, m.source.y);
          rolls[`raw:${raw}`] = (rolls[`raw:${raw}`] ?? 0) + 1;
          const k: K = meetingKind(s, hh, m, kid);
          rolls[`fit:${k}`] = (rolls[`fit:${k}`] ?? 0) + 1;
        }
      };
      for (let gen = 1; gen <= 2; gen++) {
        let guard = 0;
        while (!s.dead && !(canPassTorch(s) && s.year - s.player.birthYear >= 66) && guard++ < 120) {
          ageUp(s);
          roll();
          answer();
        }
        if (gen === 2) break;
        if (!s.dead) {
          const h = torchHeirs(s)[0];
          if (!h) break;
          passTorch(s, h.person.id);
        }
        const heirId = s.dead!.heirId ?? heirs(s)[0]?.id;
        if (!heirId) break;
        continueAsChild(s, heirId);
        answer();
      }
      if (seen.size) withStory++;
      if (met) withMeeting++;
    }
  return { families, withStory, withMeeting, rolls, fired };
}

import { stableSeed } from '../src/engine/rng';
function rawRoll(s: GameState, hhId: string, y: number): K {
  const total = Object.values(MEETING_MIX).reduce((a, x) => a + x, 0);
  let r = stableSeed(`${s.households?.salt ?? 0}:${hhId}:${y}:g${s.dynasty.generation}:mix`) % total;
  for (const [k, w] of Object.entries(MEETING_MIX) as [K, number][]) {
    if (r < w) return k;
    r -= w;
  }
  return 'none';
}

if (!process.env.VITEST) {
  const n = Number(process.argv[2] ?? 60);
  const which = process.argv[3] ?? 'both';
  const langs: ('tr' | 'en')[] = which === 'both' ? ['tr', 'en'] : [which as 'tr' | 'en'];
  const r = measure(n, langs);
  const pct = (x: number, t: number) => `${x} (${t ? Math.round((x * 1000) / t) / 10 : 0}%)`;
  const tot = (pre: string) => Object.entries(r.rolls).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => a + v, 0);
  console.log(`families ${r.families} · with a story that could meet in gen 2: ${pct(r.withStory, r.families)} · with a meeting: ${pct(r.withMeeting, r.families)}`);
  console.log(`target weights: ${JSON.stringify(MEETING_MIX)}`);
  for (const pre of ['raw:', 'fit:']) {
    const t = tot(pre);
    console.log(`${pre === 'raw:' ? 'roll (before fitting)' : 'roll (after fitting)'} over ${t} stories: ` + Object.keys(MEETING_MIX).map((k) => `${k} ${pct(r.rolls[pre + k] ?? 0, t)}`).join(' · '));
  }
  const ft = Object.values(r.fired).reduce((a, x) => a + x, 0);
  console.log(`meetings that happened (${ft}): ` + Object.keys(MEETING_MIX).filter((k) => k !== 'none').map((k) => `${k} ${pct(r.fired[k] ?? 0, ft)}`).join(' · '));
}
