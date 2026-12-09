/**
 * Scene pictures (WebP, sized to the largest size they are shown at), made by scripts/scene/export_game.py from the
 * masters in itemlab/scene/. Only URLs are imported here: a picture is downloaded when a room that shows it is drawn.
 */
const FILES = import.meta.glob('./assets/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URL: Record<string, string> = {};
for (const [path, url] of Object.entries(FILES)) URL[path.slice('./assets/'.length, -'.webp'.length)] = url;

/** `bed_platform-sahne-master.png`, `yatak-bos.webp` or `sofa_basic` -> its URL ('' if missing) */
export function sceneUrl(name: string): string {
  let n = name.replace(/\.(png|webp)$/, '');
  if (n.endsWith('-master')) n = n.slice(0, -'-master'.length);
  return URL[n] ?? '';
}
