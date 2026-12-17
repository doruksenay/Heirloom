// Character lab (DEV ONLY): `npx vite` then open /charlab/index.html. Never a build entry (vite builds the root
// index.html only), and tests/character-parts.test.ts checks the game's import graph never reaches this builder.
// Every picture here is an ENGINEERING PLACEHOLDER (src/ui/character/placeholder): it proves layering, anchoring,
// tinting, aging and pin stability, not a style.
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { agingOf, lookAt } from '../src/engine/character/aging';
import { founderDna } from '../src/engine/character/dna';
import type { CharacterV2 } from '../src/engine/character/schema';
import { loadManifest, type LoadedManifest } from '../src/ui/character/manifest';
import { pinParts, resolveDetailed } from '../src/ui/character/resolve';
import { renderCharacter, renderPlan } from '../src/ui/character/render';
import { placeholderManifest, placeholderUrl } from '../src/ui/character/placeholder';
import { labFamily, type LabPerson } from './family';

const PH = { allowPlaceholder: true };
const M1 = loadManifest(placeholderManifest());
const M2 = loadManifest(placeholderManifest({ withCatalog2: true }));
const NEW_PARTS = M2.parts.filter((p) => p.catalog === 2).map((p) => p.id);
const STRIP = [0, 1, 3, 8, 13, 17, 25, 40, 55, 70, 85];

const t0 = performance.now();
const FAMILY = labFamily();
const PLAY_MS = Math.round(performance.now() - t0);

// faces seen before catalog 2: every person pinned at their age on catalog 1 (the strip person only up to their age,
// so the strip's later ages are NEW choices made after catalog 2 arrived: the ceiling must keep them the same)
for (const p of FAMILY.people) pinParts(p.character, lookAt(p.character, p.age), M1, PH);
// the youngest adult-ish person, so the strip has ages past theirs (new choices after catalog 2)
const STRIP_PERSON = FAMILY.people.find((p) => p.role === 'child') ?? FAMILY.people.find((p) => p.role === 'player')!;
for (const a of STRIP) if (a <= STRIP_PERSON.age) pinParts(STRIP_PERSON.character, lookAt(STRIP_PERSON.character, a), M1, PH);

/** A character created after catalog 2 (no pins): may get the new parts. The first of a few seeds that does. */
const NEWBORN: CharacterV2 = (() => {
  const base = FAMILY.people[FAMILY.people.length - 1].character;
  for (let i = 0; i < 400; i++) {
    const seed = `charlab-new-${i}`;
    const dna = founderDna(seed, base.gender, 'us');
    const c: CharacterV2 = { ...structuredClone(base), visualSeed: seed, dna, aging: agingOf(dna, base.gender, seed), lineage: { birth: [{ kind: 'unknown' }, { kind: 'unknown' }], origin: 'founder' }, parts: {} };
    const at = lookAt(c, 30);
    if (Object.values(resolveDetailed(c, at, M2, PH)).some((r) => r?.part?.catalog === 2)) return c;
  }
  return { ...structuredClone(base), visualSeed: 'charlab-new-0', parts: {} };
})();

const planKey = (c: CharacterV2, age: number, m: LoadedManifest) => JSON.stringify(renderPlan(c, lookAt(c, age), m, PH));

async function pixels(c: CharacterV2, age: number, m: LoadedManifest): Promise<Uint8ClampedArray> {
  const cv = new OffscreenCanvas(1, 1);
  await renderCharacter(cv, renderPlan(c, lookAt(c, age), m, PH), { urlOf: placeholderUrl });
  return cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
}
async function pixelDiff(c: CharacterV2, age: number): Promise<number> {
  const [a, b] = await Promise.all([pixels(c, age, M1), pixels(c, age, M2)]);
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++;
  return n;
}

function Face({ c, age, m, size = 150 }: { c: CharacterV2; age: number; m: LoadedManifest; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) void renderCharacter(ref.current, renderPlan(c, lookAt(c, age), m, PH), { urlOf: placeholderUrl });
  }, [c, age, m]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

function Diff({ c, age, on }: { c: CharacterV2; age: number; on: boolean }) {
  const same = useMemo(() => planKey(c, age, M1) === planKey(c, age, M2), [c, age]);
  const [px, setPx] = useState<number | null>(null);
  useEffect(() => {
    setPx(null);
    if (on) void pixelDiff(c, age).then(setPx);
  }, [c, age, on]);
  if (!on) return null;
  return (
    <span class={`badge ${same && px === 0 ? 'ok' : px === null && same ? 'wait' : 'bad'}`}>
      {same ? 'plan identical' : 'PLAN CHANGED'} · {px === null ? 'pixels…' : `${px} px differ`}
    </span>
  );
}

const nameOf = (id: string) => FAMILY.people.find((x) => x.id === id)?.name.split(' ')[0] ?? `${id} (not in tree)`;
const ROLE: Record<LabPerson['role'], string> = { founder: 'founder', step: 'STEP PARENT', player: 'player (heir)', sibling: 'sibling', child: 'birth child', adopted: 'ADOPTED' };

function Card({ p, m, on }: { p: LabPerson; m: LoadedManifest; on: boolean }) {
  const l = p.character.lineage;
  const birth = l.birth.map((b) => (b.kind === 'known' ? nameOf(b.personId) : '?')).join(' + ');
  return (
    <div class={`card role-${p.role}`}>
      <Face c={p.character} age={p.age} m={m} />
      <b>{p.name}</b>
      <span>
        {ROLE[p.role]} · {p.age}
        {p.dead ? ' †' : ''}
      </span>
      <span class="small">
        dna from: {birth} ({l.origin})
      </span>
      {l.raisedBy?.length ? <span class="small">raised by: {l.raisedBy.map((r) => `${nameOf(r.personId)} (${r.role})`).join(', ')}</span> : null}
      <Diff c={p.character} age={p.age} on={on} />
    </div>
  );
}

function Lab() {
  const [on, setOn] = useState(new URLSearchParams(location.search).get('cat') === '2');
  const m = on ? M2 : M1;
  const rows = [0, 1, 2].map((g) => FAMILY.people.filter((p) => p.gen === g));
  const strip = STRIP_PERSON.character;
  return (
    <div>
      <h1>charlab · Character System V2 builder</h1>
      <p class="warn">ENGINEERING PLACEHOLDERS: grey geometry that proves layering, anchors, tints and aging. Not an art direction.</p>
      <p>
        Real save: seed {FAMILY.seed}, played in {PLAY_MS} ms (newGame → bot life → heir handover → heir's life with adoption). {FAMILY.missing.length ? `Not found by the seed search: ${FAMILY.missing.join(', ')}.` : ''}
      </p>
      <label class="toggle">
        <input type="checkbox" checked={on} onChange={(e) => setOn((e.target as HTMLInputElement).checked)} /> catalog +1 (manifest catalog {on ? 2 : 1}; adds {NEW_PARTS.join(', ')})
      </label>

      <h2>(a) family tree</h2>
      {rows.map((r, i) => (
        <div class="row">
          <span class="gen">{['founders', 'children', 'grandchildren'][i]}</span>
          {r.map((p) => (
            <Card p={p} m={m} on={on} />
          ))}
        </div>
      ))}

      <h2>
        (b) aging strip · {STRIP_PERSON.name} (pinned up to age {STRIP_PERSON.age}; later ages are new choices under the catalog ceiling)
      </h2>
      <div class="row strip">
        {STRIP.map((a) => (
          <div class="card">
            <Face c={strip} age={a} m={m} size={110} />
            <b>{a}</b>
            <span class="small">{a <= STRIP_PERSON.age ? 'pinned' : 'new choice'}</span>
            <Diff c={strip} age={a} on={on} />
          </div>
        ))}
      </div>

      <h2>(c) a character created after catalog {on ? 2 : 1}</h2>
      <p>No pins yet, so the ceiling is the manifest's catalog: with catalog +1 on it can get a new part (existing faces above cannot).</p>
      <div class="row">
        <div class="card">
          <Face c={NEWBORN} age={30} m={m} />
          <span class="small">
            {Object.values(resolveDetailed(NEWBORN, lookAt(NEWBORN, 30), m, PH))
              .filter((r) => r?.part?.catalog === 2)
              .map((r) => r!.pin.part)
              .join(', ') || 'catalog 1 parts only'}
          </span>
        </div>
      </div>
    </div>
  );
}

render(<Lab />, document.getElementById('lab')!);
