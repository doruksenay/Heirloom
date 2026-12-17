/**
 * Character System V2: validates a 2D part manifest (heirloom.charparts) and its files before they go into the game.
 * Prints a pass/fail table; exits 1 when any rule fails. Rules: scripts/character/parts-validate-lib.ts.
 *
 * Run: npx vite-node scripts/character/validate-parts.ts <manifest.json> [options]
 *   --lock               create / update the lock file when every rule passes (adds new ids, never drops one)
 *   --lock-file <path>   lock file (default src/ui/character/catalog.lock.json)
 *   --max-file-kb <n>    budget per file (default 96)
 *   --max-total-kb <n>   budget for all files (default 12288)
 *   --allow-placeholder  placeholder parts count for slot coverage (lab manifests)
 *   --no-pixels          skip the Pillow pixel checks
 *   --strict             a skipped check fails
 *   --json               print the report as JSON
 */
import { formatReport, validateParts } from './parts-validate-lib';

const args = process.argv.slice(2).filter((a) => !a.endsWith('validate-parts.ts'));
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const valued = new Set(['--lock-file', '--max-file-kb', '--max-total-kb']);
const manifest = args.find((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
if (!manifest) {
  console.error('usage: npx vite-node scripts/character/validate-parts.ts <manifest.json> [--lock] [--lock-file p] [--max-file-kb n] [--max-total-kb n] [--allow-placeholder] [--no-pixels] [--strict] [--json]');
  process.exit(2);
}
const num = (v: string | undefined) => (v === undefined ? undefined : Number(v));
const report = validateParts(manifest, {
  writeLock: flag('--lock'),
  lockFile: value('--lock-file'),
  maxFileKb: num(value('--max-file-kb')),
  maxTotalKb: num(value('--max-total-kb')),
  allowPlaceholder: flag('--allow-placeholder'),
  noPixels: flag('--no-pixels'),
  strict: flag('--strict'),
});
console.log(flag('--json') ? JSON.stringify(report, null, 2) : formatReport(report));
process.exit(report.ok ? 0 : 1);
