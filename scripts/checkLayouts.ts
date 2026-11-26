// Verifies every venue x style layout against the ITC capacity chart:
//   - seats placed === chart number
//   - every chair inside the room, clear of the stage
//   - no two chairs overlapping, no chair inside a table
import { STYLE_ORDER, VENUES } from '../src/data/venues';
import { buildLayout, STAGE } from '../src/layout/layout';

let failed = 0;
const rows: string[] = [];

// Guest counts to try: full chart capacity plus a sweep of smaller groups.
function counts(cap: number): (number | undefined)[] {
  const out: (number | undefined)[] = [undefined];
  const step = cap <= 120 ? 1 : 7;
  for (let n = 2; n < cap; n += step) out.push(n);
  out.push(cap, cap + 50); // above capacity must clamp to the chart number
  return out;
}

let checked = 0;
for (const v of VENUES.filter((v) => v.has3d)) {
  for (const s of STYLE_ORDER) {
   for (const guests of counts(v.capacity[s])) {
    const L = buildLayout(v, s, guests);
    checked++;
    const expected = guests === undefined ? v.capacity[s] : Math.max(2, Math.min(v.capacity[s], guests));
    const errs: string[] = [...L.warnings.map((w) => `warn: ${w}`)];
    if (L.placed !== expected) errs.push(`placed ${L.placed} != expected ${expected}`);
    if (L.placed > v.capacity[s]) errs.push(`placed ${L.placed} exceeds chart ${v.capacity[s]}`);
    const hw = L.width / 2 - 0.8;
    const hd = L.depth / 2 - 0.8;
    const stageBack = -L.depth / 2;
    const stageFrontZ = -L.depth / 2 + STAGE.wallGap + STAGE.d;
    const pts = s === 'reception' ? L.standing : L.chairs;
    pts.forEach((c, i) => {
      if (Math.abs(c.x) > hw || Math.abs(c.z) > hd) errs.push(`#${i} outside room (${c.x.toFixed(1)}, ${c.z.toFixed(1)})`);
      if (L.stage.stage && c.z < stageFrontZ && c.z > stageBack && Math.abs(c.x) < STAGE.w / 2 + 1) errs.push(`#${i} on stage`);
    });
    if (s !== 'reception') {
      let minD = Infinity;
      for (let i = 0; i < L.chairs.length; i++)
        for (let j = i + 1; j < L.chairs.length; j++) {
          const d = Math.hypot(L.chairs[i].x - L.chairs[j].x, L.chairs[i].z - L.chairs[j].z);
          minD = Math.min(minD, d);
        }
      if (minD < 1.65) errs.push(`chairs overlap (min spacing ${minD.toFixed(2)} ft)`);
      for (const c of L.chairs)
        for (const t of L.tables) {
          if (t.kind === 'round' && Math.hypot(c.x - t.x, c.z - t.z) < t.r + 0.3) errs.push('chair inside round table');
          if (t.kind === 'rect' && Math.abs(c.x - t.x) < t.w / 2 + 0.3 && Math.abs(c.z - t.z) < t.d / 2 + 0.3) errs.push('chair inside rect table');
        }
    }
    const bad = errs.filter((e) => !e.startsWith('warn'));
    if (bad.length) failed++;
    // Print every full-capacity row, and any failing guest count.
    if (guests === undefined || bad.length)
      rows.push(`${bad.length ? 'FAIL' : 'ok  '} ${v.name.padEnd(18)} ${s.padEnd(10)} guests=${String(guests ?? 'chart').padEnd(5)} ${String(L.placed).padStart(3)}/${String(v.capacity[s]).padEnd(3)} ${[...new Set(errs)].slice(0, 3).join('; ')}`);
   }
  }
}
console.log(rows.join('\n'));
console.log(failed ? `\n${failed} of ${checked} layouts failed` : `\nAll ${checked} layouts seat exactly the requested guests, never above the capacity chart.`);
process.exit(failed ? 1 : 0);
