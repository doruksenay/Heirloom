// Pack-lab baseline families hashed WITHOUT face fields, for a tree given as argv[2]. Proof used for Character System V2
// bug 1: main with the portrait salt taken at newGame end gives the same 16 hashes as this branch (faces aside).
// Run: npx vite-node scripts/character/baseline-faceless.ts /path/to/tree
const root = process.argv[2];
await import(root + '/src/content/registry');
const mod = await import(root + '/tests/packs/_baseline.ts');
const { createHash } = await import('node:crypto');
const FACE = new Set(['portrait', 'portraitRecent', 'look', 'presentation', 'skin', 'character']);
const orig = JSON.stringify;
(JSON as any).stringify = (v: any, r?: any, sp?: any) => (r === undefined ? orig(v, (k, x) => (FACE.has(k) ? undefined : x), sp) : orig(v, r, sp));
console.log(mod.playBaseline().map((l: any) => l.hash).join(' '));
