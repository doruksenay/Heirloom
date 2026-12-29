// Diagnostic for memory-freq: why an eligible life gets no old story back (counts per life, gens 2+).
import { ageUp, canPassTorch, choose, continueAsChild, heirs, newGame, passTorch, setLifestyle, torchHeirs } from '../../src/engine/game';
import { makeCtx, ageOf } from '../../src/engine/context';
import { allJobs } from '../../src/content/registry';
import { EDUCATION_RANK } from '../../src/engine/careers';
import { createRng } from '../../src/engine/rng';
import { isKinHousehold, livingMembers, returnedThisLife, familyCooled, resurfaces, kindCooled } from '../../src/engine/households';
import { familyMemory, memoryRoot, memoryCounterpart, handoverYear, meetingKind, memoryMeeting } from '../../src/engine/family-memory';
import type { GameState } from '../../src/engine/types';
const N = Number(process.env.N ?? 20);
const JOBS = ['teacher', 'nurse', 'barista', 'mechanic', 'doctor', 'police', 'engineer', 'retail', 'chef', 'farmer'];
const tally: Record<string, number> = {};
const inc = (k: string) => (tally[k] = (tally[k] ?? 0) + 1);
for (let idx = 0; idx < N; idx++) {
  const seed = 7_000_003 * (idx + 1) + 11;
  const s: GameState = newGame({ firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } });
  const bot = createRng(seed ^ 0x5bd1e995);
  const job = JOBS[idx % JOBS.length];
  for (let g = 1; g <= 10; g++) {
    setLifestyle(s, 'normal');
    const best: Set<string> = new Set();
    const handAt = 60 + bot.int(0, 6);
    let guard = 0;
    while (!s.dead && guard++ < 130) {
      const a = ageOf(s, s.player);
      if (a >= 22 && a < 60 && !s.player.jobId && !s.player.retired && !s.player.school) {
        const def = allJobs(s.enabledPacks).find((j) => j.id === job)!;
        if (EDUCATION_RANK[s.player.education] < EDUCATION_RANK[def.education]) s.player.education = def.education;
        makeCtx(s).h.setJob(job);
      }
      if (g > 1 && s.households && a >= 25 && a <= 70) {
        for (const hh of s.households.list) {
          if (hh.archived || isKinHousehold(s, hh)) continue;
          const r = memoryRoot(s, hh);
          if (r === undefined) continue;
          best.add('a_story');
          if (hh.far) { best.add('b_far'); continue; }
          const m = familyMemory(s, hh);
          if (!m.source || m.outcome === 'unknown' || m.outcome === 'lost') { best.add('c_outcome_' + m.outcome); continue; }
          if (m.weight <= 0) { best.add('d_weight0'); continue; }
          const kid = memoryCounterpart(s, hh, m.source);
          if (!kid) {
            best.add('e_nokid');
            const w = m.source.withId;
            const q = w ? (s.people[w] ?? s.households!.people[w]) : undefined;
            const grown = livingMembers(s, hh).filter((x) => ageOf(s, x) >= 18 && x.id !== s.player.id);
            best.add(!w ? 'e1_nowith' : !q ? 'e2_gone_record' : q.deathYear !== undefined || hh.gone[w] !== undefined ? 'e3_dead' : !hh.memberIds.includes(w) ? 'e4_notmember' : 'e5_age_' + Math.floor(ageOf(s, q) / 10) * 10);
            best.add('e6_grown_members_' + Math.min(grown.length, 3));
            const kidsOf = (id: string) => grown.filter((x) => hh.parentsOf[x.id]?.includes(id));
            const ch = kidsOf(w!);
            const gch = ch.length ? [] : livingMembers(s, hh).filter((x) => (hh.parentsOf[x.id] ?? []).some((pp) => hh.parentsOf[pp]?.includes(w!)) && ageOf(s, x) >= 22);
            best.add(ch.length ? 'e8_child_age_' + Math.floor(Math.min(...ch.map((x) => ageOf(s, x))) / 10) * 10 : gch.length ? 'e8_grandchild_age_' + Math.floor(Math.min(...gch.map((x) => ageOf(s, x))) / 10) * 10 : 'e8_none_of_line');
            best.add('e7_' + m.source.kind + '_ago' + (s.dynasty.generation - m.source.gen));
            continue;
          }
          best.add('f_kid'); if (hh.claim?.state==='open' && hh.claim.lenderId===s.player.id) best.add('f2_openclaim_mine');
          if (familyCooled(s, hh.id, s.dynasty.generation)) { best.add('g_famcool'); continue; }
          if (!resurfaces(s, hh.id, m.source.y, s.dynasty.generation, 'meet', familyMemory(s, hh, kid.id).weight)) { best.add('h_rollfail'); continue; }
          best.add('i_pass_roll');
          const kk = meetingKind(s, hh, familyMemory(s, hh, kid.id), kid);
          if (kindCooled(s, kk, s.dynasty.generation)) { best.add('j_kindcool'); continue; }
          if ((s.partnerships ?? []).some((p) => p.hhId === hh.id) || hh.decisions.some((d) => d.kind.startsWith('pt'))) { best.add('k_shop'); continue; }
          best.add('l_candidate');
        }
        if (returnedThisLife(s)) best.add('z_returned');
        if (memoryMeeting(s)) best.add('m_meeting_now');
      }
      if (g < 10 && a >= handAt && canPassTorch(s)) { passTorch(s, torchHeirs(s)[0].person.id); break; }
      ageUp(s);
      let k = 0;
      while (s.pending && k++ < 12) { const o = s.pending.choices.filter((c) => !c.disabled); if (!o.length) { s.pending = null; break; } choose(s, bot.pick(o).id); }
    }
    if (g > 1) { inc('lives'); for (const b of best) inc(b); }
    if (g === 10 || !s.dead) break;
    const h = s.dead.heirId ?? heirs(s)[0]?.id; if (!h) break;
    continueAsChild(s, h);
    let k = 0;
    while (s.pending && k++ < 12) { const o = s.pending.choices.filter((c) => !c.disabled); if (!o.length) { s.pending = null; break; } choose(s, bot.pick(o).id); }
  }
}
console.log(tally);
