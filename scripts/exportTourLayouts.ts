// Writes the seating layouts the 360° tours are rendered from:
// scripts/blender/layouts/<venue>-<style>-<guests>.json, one per guest tier
// (steps of 25 up to the chart capacity), plus an index the app reads to pick
// the tour for a guest count: src/data/tourIndex.json.
//
//   npx vite-node scripts/exportTourLayouts.ts [venue ...]
import { mkdirSync, writeFileSync } from 'node:fs';
import { SeatingStyle, VENUES } from '../src/data/venues';
import { buildLayout } from '../src/layout/layout';

const STYLES: SeatingStyle[] = ['theatre', 'classroom', 'cluster', 'ushape', 'boardroom', 'reception'];
const venues = process.argv.slice(2).length ? process.argv.slice(2) : ['br1'];

export function tiers(cap: number): number[] {
  const out: number[] = [];
  for (let n = 25; n < cap; n += 25) out.push(n);
  out.push(cap);
  return out;
}

mkdirSync('scripts/blender/layouts', { recursive: true });
const index: Record<string, Record<string, number[]>> = {};
for (const id of venues) {
  const v = VENUES.find((x) => x.id === id)!;
  index[id] = {};
  for (const style of STYLES) {
    const ts = tiers(v.capacity[style]);
    index[id][style] = ts;
    for (const n of ts) {
      const L = buildLayout(v, style, n);
      if (L.placed !== n) throw new Error(`${id} ${style} ${n}: placed ${L.placed}`);
      const out = { venue: id, style, guests: n, width: L.width, depth: L.depth, chairs: L.chairs, tables: L.tables, standing: L.standing, stage: L.stage, aisles: L.aisles };
      writeFileSync(`scripts/blender/layouts/${id}-${style}-${n}.json`, JSON.stringify(out));
    }
  }
}
writeFileSync('src/data/tourIndex.json', JSON.stringify(index, null, 2));
console.log(JSON.stringify(index));
