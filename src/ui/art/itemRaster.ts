/**
 * Painted "Soft Heritage" item art (raster WebP), keyed by heirloom / furniture id.
 * `<id>.webp` = inventory picture (192px square, object fits 84%, centred, transparent).
 * Rooms use their own scene pictures (ui/scene/assets, Inventory asset != Scene asset).
 * An id with no file keeps its hand-drawn SVG, so items can be repainted one by one.
 */
const FILES = import.meta.glob('./items/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const INV: Record<string, string> = {};
for (const [path, url] of Object.entries(FILES)) INV[path.slice('./items/'.length, -'.webp'.length)] = url;

export const itemPicture = (id: string): string | undefined => INV[id];
