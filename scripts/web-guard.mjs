#!/usr/bin/env node
// Public web alpha: the paid packs' content must not be in the files a browser downloads.
// Usage:
//   node scripts/web-guard.mjs dist-web            fails if any paid-pack id is in the build (the web build)
//   node scripts/web-guard.mjs dist --expect       fails unless the ids ARE there (proves the check can see them)
// The event, choice, job and activity ids come from the paid pack folders (src/content/paid-packs.ts lists the packs); ids that also appear in free
// code are skipped, since those are allowed to ship.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PAID = ['fame', 'boss', 'campus', 'lineage', 'property', 'care', 'homestead', 'abroad', 'eras', 'crime'];
const dir = process.argv[2] ?? 'dist-web';
const expect = process.argv.includes('--expect');

const files = (d, re) =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? files(p, re) : re.test(n) ? [p] : [];
  });

const ID = /\bid:\s*['"]([A-Za-z0-9_.:-]{4,})['"]/g;
const idsIn = (path) => [...readFileSync(path, 'utf8').matchAll(ID)].map((m) => m[1]);

const paidFiles = PAID.flatMap((p) => files(join('src/content', p), /\.tsx?$/));
const freeText = files('src', /\.tsx?$/)
  .filter((f) => !PAID.some((p) => f.startsWith(join('src/content', p) + '/')))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');
// plain words ('section', 'campus') also turn up as tag names and other strings, so only compound ids count
const ids = [...new Set(paidFiles.flatMap(idsIn))]
  .filter((id) => !/^[a-z]+$/.test(id))
  .filter((id) => !freeText.includes(`'${id}'`) && !freeText.includes(`"${id}"`));
if (ids.length < 200) {
  console.error(`web-guard: only ${ids.length} paid ids found; the scan of src/content is broken.`);
  process.exit(1);
}

const built = files(dir, /\.(js|mjs|html|json)$/).map((f) => readFileSync(f, 'utf8')).join('\n');
const quoted = (id) => built.includes(`"${id}"`) || built.includes(`'${id}'`) || built.includes(`\`${id}\``);
const found = ids.filter(quoted);

if (expect) {
  const share = found.length / ids.length;
  if (share < 0.8) {
    console.error(`web-guard --expect: only ${found.length}/${ids.length} paid ids in ${dir}; the check could not see them.`);
    process.exit(1);
  }
  console.log(`web-guard --expect: ${found.length}/${ids.length} paid ids found in ${dir} (the check works).`);
} else {
  if (found.length) {
    console.error(`web-guard: ${found.length}/${ids.length} paid-pack ids are in ${dir}, e.g. ${found.slice(0, 8).join(', ')}`);
    process.exit(1);
  }
  console.log(`web-guard: none of ${ids.length} paid-pack ids are in ${dir}.`);
}
