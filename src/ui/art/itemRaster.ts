/**
 * Painted "Soft Heritage" item art (raster WebP), keyed by heirloom / furniture id.
 * `<id>.webp` = inventory picture (192px square, object fits 84%, centred, transparent).
 * `<id>-oda.webp` = room picture (trimmed to the object; floor pieces anchor bottom-centre, hanging pieces top-centre).
 * An id with no file keeps its hand-drawn SVG, so items can be repainted one by one.
 */
const FILES = import.meta.glob('./items/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const INV: Record<string, string> = {};
const ROOM: Record<string, string> = {};
for (const [path, url] of Object.entries(FILES)) {
  const name = path.slice('./items/'.length, -'.webp'.length);
  if (name.endsWith('-oda')) ROOM[name.slice(0, -'-oda'.length)] = url;
  else INV[name] = url;
}

export const itemPicture = (id: string): string | undefined => INV[id];
export const roomPicture = (id: string): string | undefined => ROOM[id];
