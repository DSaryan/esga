// Writes the seating layouts for the guest tiers the app shows (PHOTO_TIERS in
// src/data/photos.ts) to scripts/blender/layouts/, for the themed 360° tours
// rendered by scripts/render_all_tours.sh. Existing files are overwritten with
// the same content, so this is safe to re-run.
//
//   npx vite-node scripts/exportPhotoTierLayouts.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { PHOTO_TIERS } from '../src/data/photos';
import type { SeatingStyle } from '../src/data/venues';
import { VENUES } from '../src/data/venues';
import { buildLayout } from '../src/layout/layout';

mkdirSync('scripts/blender/layouts', { recursive: true });
const v = VENUES.find((x) => x.id === 'br1')!;
for (const [style, tiers] of Object.entries(PHOTO_TIERS) as [SeatingStyle, number[]][]) {
  for (const n of tiers) {
    const L = buildLayout(v, style, n);
    if (L.placed !== n) throw new Error(`${style} ${n}: placed ${L.placed}`);
    const out = { venue: 'br1', style, guests: n, width: L.width, depth: L.depth, chairs: L.chairs, tables: L.tables, standing: L.standing, stage: L.stage, aisles: L.aisles };
    writeFileSync(`scripts/blender/layouts/br1-${style}-${n}.json`, JSON.stringify(out));
    console.log('wrote', `br1-${style}-${n}`);
  }
}
