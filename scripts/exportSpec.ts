// Writes the room measurements used by the app to scripts/blender/spec.json,
// so the Blender build uses exactly the same numbers (floor plan + chart).
import { writeFileSync } from 'node:fs';
import { BALLROOM_DEPTH, CLEAR_HEIGHT, FULL_HEIGHT, SECTIONS, VENUES } from '../src/data/venues';
import { RISER, STAGE } from '../src/layout/layout';

const spec = {
  units: 'ft',
  depth: BALLROOM_DEPTH,
  clearHeight: CLEAR_HEIGHT,
  fullHeight: FULL_HEIGHT,
  trayTop: 16,
  rugInset: 4,
  inlay: [
    { from: 0.05, to: 0.4, color: '#c9971f' },
    { from: 0.4, to: 0.9, color: '#e9e5dc' },
    { from: 0.9, to: 1.2, color: '#c9971f' },
  ],
  stage: STAGE,
  riser: RISER,
  sections: SECTIONS,
  venues: VENUES.filter((v) => v.has3d).map((v) => ({ id: v.id, name: v.name, sections: v.sections })),
};
writeFileSync('scripts/blender/spec.json', JSON.stringify(spec, null, 2));
console.log('wrote scripts/blender/spec.json');
