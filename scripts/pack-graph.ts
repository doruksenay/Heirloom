// Pack lab (Faz 0): checks a build's module graph against the pack manifest (src/content/pack-status.ts).
// vite.config.ts (packChannel) writes every module id of a channel build to .pack-graph/<mode>.json. This script fails
// when a module of a paid pack the channel does not ship is in that graph (imported from anywhere, even if tree-shaking
// later dropped its code), or when lab-only code (src/content/<pack>/lab/) is in a non-lab build.
// Usage: npx vite-node scripts/pack-graph.ts <mode> [--expect]
//   mode      production | web | staging | lab
//   --expect  also fail unless every pack the channel ships is in the graph (proves the check can see pack modules)
import { readFileSync } from 'node:fs';
import { MODE_CHANNEL, PAID_PACKS, shippedPacks } from '../src/content/pack-status';

const mode = process.argv[2];
const expectAll = process.argv.includes('--expect');
const channel = MODE_CHANNEL[mode ?? ''];
if (!channel) {
  console.error(`pack-graph: unknown mode "${mode}" (use ${Object.keys(MODE_CHANNEL).join(', ')}).`);
  process.exit(1);
}
let graph: { mode: string; channel: string; modules: string[] };
try {
  graph = JSON.parse(readFileSync(`.pack-graph/${mode}.json`, 'utf8'));
} catch {
  console.error(`pack-graph: .pack-graph/${mode}.json is missing; build with "vite build --mode ${mode}" first.`);
  process.exit(1);
}
if (graph.channel !== channel) {
  console.error(`pack-graph: .pack-graph/${mode}.json was written for channel ${graph.channel}, expected ${channel}.`);
  process.exit(1);
}
if (!graph.modules.includes('\0heirloom-paid-packs')) {
  console.error(`pack-graph: the generated paid pack list is not in the ${mode} build; packChannel() did not run.`);
  process.exit(1);
}

const ships = new Set(shippedPacks(channel).map((p) => p.folder));
const folderOf = (id: string) => /^src\/content\/([^/]+)\//.exec(id)?.[1];
const paidFolders = new Set(PAID_PACKS.map((p) => p.folder));
const problems: string[] = [];
for (const id of graph.modules) {
  const folder = folderOf(id);
  if (!folder || !paidFolders.has(folder)) continue;
  if (!ships.has(folder)) problems.push(`${id}: pack "${folder}" is not shipped in the ${channel} channel`);
  else if (channel !== 'lab' && id.startsWith(`src/content/${folder}/lab/`)) problems.push(`${id}: lab code in the ${channel} channel`);
}
if (expectAll) {
  for (const folder of ships) {
    if (!graph.modules.includes(`src/content/${folder}/index.ts`)) problems.push(`src/content/${folder}/index.ts: shipped pack is missing from the graph`);
  }
}
if (problems.length) {
  console.error(`pack-graph: ${problems.length} problem(s) in the ${mode} build:\n  ${problems.slice(0, 40).join('\n  ')}`);
  process.exit(1);
}
const paidModules = graph.modules.filter((id) => paidFolders.has(folderOf(id) ?? '')).length;
console.log(`pack-graph: ${mode} (${channel}) ok: ${graph.modules.length} modules, ${paidModules} from ${ships.size} shipped pack(s).`);
