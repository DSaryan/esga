// Seating layout engine.
//
// Hard rule from the client: the number of seats placed must equal the
// capacity-chart number for that venue and style. Every generator below places
// exactly `count` chairs (or, for reception, exactly `count` standing guests)
// and the result is checked by scripts/checkLayouts.ts.
//
// Coordinates (feet): origin at venue centre, x across the room, z along its
// depth. z = -depth/2 is the stage wall, z = +depth/2 is the entrance wall.
// A chair with rot = 0 faces -z (towards the stage).

import { BALLROOM_DEPTH, SeatingStyle, Venue, venueWidth } from '../data/venues';
import { roomLayout } from './roomLayout';

export interface Chair {
  x: number;
  z: number;
  rot: number;
}

export type Table =
  | { kind: 'rect'; x: number; z: number; w: number; d: number; rot: number; centerpiece: boolean }
  | { kind: 'round'; x: number; z: number; r: number; centerpiece: boolean }
  | { kind: 'cocktail'; x: number; z: number; r: number };

export interface StageSpec {
  /** Raised stage 18' w x 12' d x 1.5' h with a 16' x 4' x 2.5' riser behind it (floor plan). */
  stage: boolean;
  screen: boolean;
  podium: boolean;
  bar: boolean;
}

export interface Layout {
  chairs: Chair[];
  tables: Table[];
  /** Standing guests (reception only). */
  standing: { x: number; z: number; rot: number }[];
  /** Walkways between seating blocks (theatre / classroom), for aisle decor. */
  aisles: { x: number; w: number; z0: number; z1: number }[];
  stage: StageSpec;
  width: number;
  depth: number;
  /** Seats (or standing guests for reception) actually placed. */
  placed: number;
  /** Seats requested: the guest count, capped at the chart capacity. */
  target: number;
  /** Capacity-chart number for this venue and style. */
  capacity: number;
  warnings: string[];
}

// Furniture and clearance dimensions (ft).
export const STAGE = { w: 18, d: 12, h: 1.5, wallGap: 8 };
export const RISER = { w: 16, d: 4, h: 2.5, wallGap: 4 };
const WALL_CLEAR = 4; // side aisle between wall and seating
const BACK_CLEAR = 6; // clear zone in front of the entrance doors
const CHAIR_DEPTH = 1.7;

const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** Split n items into k groups, as evenly as possible, extra items to the middle groups. */
function splitEven(n: number, k: number): number[] {
  const base = Math.floor(n / k);
  let extra = n - base * k;
  const out = new Array(k).fill(base);
  // Hand out remainder from the centre outwards.
  const order = [...Array(k).keys()].sort((a, b) => Math.abs(a - (k - 1) / 2) - Math.abs(b - (k - 1) / 2));
  for (const i of order) {
    if (extra === 0) break;
    out[i]++;
    extra--;
  }
  return out;
}

/** Positions of `n` items with pitch `p`, centred on `c`. */
function centred(n: number, p: number, c: number): number[] {
  return [...Array(n).keys()].map((i) => c + (i - (n - 1) / 2) * p);
}

interface Area {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

function usable(width: number, depth: number, frontZ: number): Area {
  return { x0: -width / 2 + WALL_CLEAR, x1: width / 2 - WALL_CLEAR, z0: frontZ, z1: depth / 2 - BACK_CLEAR };
}

/** Seating blocks across the room separated by aisles. */
function blocks(area: Area, aisle: number) {
  const w = area.x1 - area.x0;
  const k = w > 70 ? 3 : 2;
  const bw = (w - aisle * (k - 1)) / k;
  return [...Array(k).keys()].map((i) => {
    const x0 = area.x0 + i * (bw + aisle);
    // Partial rows hug the centre aisle(s) so small groups sit together.
    const align: 'left' | 'right' | 'centre' = i === 0 ? 'right' : i === k - 1 ? 'left' : 'centre';
    return { x0, x1: x0 + bw, c: x0 + bw / 2, w: bw, align };
  });
}
type Block = ReturnType<typeof blocks>[number];

/** n items of width `item` laid side by side in a block, aligned to its aisle side. */
function inBlock(n: number, item: number, b: Block, full: number): number[] {
  // Offset so a full row stays centred and partial rows hug the aisle.
  const slack = (b.w - full * item) / 2;
  if (b.align === 'right') return [...Array(n).keys()].map((i) => b.x1 - slack - item / 2 - i * item).reverse();
  if (b.align === 'left') return [...Array(n).keys()].map((i) => b.x0 + slack + item / 2 + i * item);
  return centred(n, item, b.c);
}

function aislesOf(bl: Block[], z0: number, z1: number) {
  return bl.slice(0, -1).map((b, i) => ({ x: (b.x1 + bl[i + 1].x0) / 2, w: bl[i + 1].x0 - b.x1, z0, z1 }));
}

const stageFront = (depth: number) => -depth / 2 + STAGE.wallGap + STAGE.d;

function theatre(width: number, depth: number, n: number, warnings: string[]): Partial<Layout> {
  const area = usable(width, depth, stageFront(depth) + 5);
  const bl = blocks(area, 5);
  let cp = 1.95; // chair pitch across the row
  let perBlock = Math.floor(bl[0].w / cp);
  let rows = Math.ceil(n / (perBlock * bl.length));
  const availD = area.z1 - area.z0;
  let rp = Math.min(3.2, availD / rows);
  if (rp < 2.75) {
    cp = 1.8;
    perBlock = Math.floor(bl[0].w / cp);
    rows = Math.ceil(n / (perBlock * bl.length));
    rp = Math.min(3.2, availD / rows);
    if (rp < 2.75) warnings.push(`Theatre rows are tight (${rp.toFixed(2)} ft pitch).`);
  }
  const chairs: Chair[] = [];
  splitEven(n, rows).forEach((inRow, r) => {
    const z = area.z0 + CHAIR_DEPTH / 2 + r * rp;
    splitEven(inRow, bl.length).forEach((k, b) => {
      inBlock(k, cp, bl[b], perBlock).forEach((x) => chairs.push({ x, z, rot: 0 }));
    });
  });
  const aisles = aislesOf(bl, area.z0 - 2, area.z0 + rows * rp);
  return { chairs, tables: [], aisles, stage: { stage: true, screen: true, podium: true, bar: false } };
}

function classroom(width: number, depth: number, n: number, warnings: string[]): Partial<Layout> {
  const area = usable(width, depth, stageFront(depth) + 6);
  const bl = blocks(area, 5);
  const tw = 6; // 6 ft table seats 3
  const td = 1.5;
  const perTable = 3;
  const tablesPerBlock = Math.max(1, Math.floor(bl[0].w / tw));
  const perRow = tablesPerBlock * perTable * bl.length;
  const rows = Math.ceil(n / perRow);
  const rp = Math.min(5, (area.z1 - area.z0) / rows);
  if (rp < 4.25) warnings.push(`Classroom rows are tight (${rp.toFixed(2)} ft pitch).`);
  const chairs: Chair[] = [];
  const tables: Table[] = [];
  splitEven(n, rows).forEach((inRow, r) => {
    const tz = area.z0 + td / 2 + r * rp;
    const cz = tz + td / 2 + 0.9;
    splitEven(inRow, bl.length).forEach((k, b) => {
      if (!k) return;
      const nt = Math.ceil(k / perTable);
      const seats = splitEven(k, nt);
      inBlock(nt, tw, bl[b], tablesPerBlock).forEach((tx, t) => {
        tables.push({ kind: 'rect', x: tx, z: tz, w: tw, d: td, rot: 0, centerpiece: t % 2 === 0 });
        centred(seats[t], tw / perTable, tx).forEach((x) => chairs.push({ x, z: cz, rot: 0 }));
      });
    });
  });
  const aisles = aislesOf(bl, area.z0 - 2, area.z0 + rows * rp);
  return { chairs, tables, aisles, stage: { stage: true, screen: true, podium: true, bar: false } };
}

function cluster(width: number, depth: number, n: number, warnings: string[]): Partial<Layout> {
  const area = usable(width, depth, -depth / 2 + 12);
  const W = area.x1 - area.x0;
  const D = area.z1 - area.z0;
  let best: { cols: number; rows: number; per: number; T: number; r: number; pitch: number } | null = null;
  for (const per of [6, 7, 8, 9, 10]) {
    const T = Math.ceil(n / per);
    const r = per <= 6 ? 2.5 : per <= 8 ? 2.75 : 3;
    const need = 2 * r + 2 * CHAIR_DEPTH + 3; // table + chairs + walkway
    for (let cols = 1; cols <= T; cols++) {
      const rows = Math.ceil(T / cols);
      const pitch = Math.min(W / cols, D / rows);
      if (pitch >= need && (!best || pitch > best.pitch)) best = { cols, rows, per, T, r, pitch };
    }
    if (best) break;
  }
  if (!best) {
    warnings.push('Cluster tables could not be spaced comfortably.');
    const T = Math.ceil(n / 10);
    const cols = Math.ceil(Math.sqrt((T * W) / D));
    best = { cols, rows: Math.ceil(T / cols), per: 10, T, r: 3, pitch: Math.min(W / cols, D / Math.ceil(T / cols)) };
  }
  const { cols, rows, T, r } = best;
  const px = W / cols;
  const pz = D / rows;
  const chairs: Chair[] = [];
  const tables: Table[] = [];
  const perTable = splitEven(n, T);
  let t = 0;
  splitEven(T, rows).forEach((inRow, row) => {
    const z = area.z0 + pz * (row + 0.5);
    centred(inRow, px, (area.x0 + area.x1) / 2).forEach((x) => {
      tables.push({ kind: 'round', x, z, r, centerpiece: true });
      const k = perTable[t++];
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2 + Math.PI / k;
        const cx = x + Math.sin(a) * (r + 0.85);
        const cz = z + Math.cos(a) * (r + 0.85);
        chairs.push({ x: cx, z: cz, rot: facing(x - cx, z - cz) });
      }
    });
  });
  return { chairs, tables, stage: { stage: false, screen: true, podium: true, bar: false } };
}

/**
 * Chairs around the outside of a rectangle of tables.
 * sides: counts for [left, right, front(stage side), back]. front may be 0 (U-shape).
 */
function ringOfTables(
  cx: number,
  cz: number,
  lenX: number,
  lenZ: number,
  td: number,
  counts: { left: number; right: number; front: number; back: number },
  innerArms: number,
  chairs: Chair[],
  tables: Table[],
) {
  const hx = lenX / 2;
  const hz = lenZ / 2;
  const off = td / 2 + 0.95;
  // Tables
  tables.push({ kind: 'rect', x: cx - hx + td / 2, z: cz, w: td, d: lenZ, rot: 0, centerpiece: false });
  tables.push({ kind: 'rect', x: cx + hx - td / 2, z: cz, w: td, d: lenZ, rot: 0, centerpiece: false });
  tables.push({ kind: 'rect', x: cx, z: cz + hz - td / 2, w: lenX - 2 * td, d: td, rot: 0, centerpiece: false });
  if (counts.front > 0) tables.push({ kind: 'rect', x: cx, z: cz - hz + td / 2, w: lenX - 2 * td, d: td, rot: 0, centerpiece: false });
  // Chairs
  const along = (k: number, len: number, c: number) => (k ? centred(k, len / k, c) : []);
  along(counts.left, lenZ, cz).forEach((z) => chairs.push({ x: cx - hx - off + td / 2, z, rot: facing(1, 0) }));
  along(counts.right, lenZ, cz).forEach((z) => chairs.push({ x: cx + hx + off - td / 2, z, rot: facing(-1, 0) }));
  along(counts.back, lenX - 2 * td, cx).forEach((x) => chairs.push({ x, z: cz + hz + off - td / 2, rot: facing(0, -1) }));
  along(counts.front, lenX - 2 * td, cx).forEach((x) => chairs.push({ x, z: cz - hz - off + td / 2, rot: facing(0, 1) }));
  // Inner chairs on the arms (large U-shapes): sit inside the U, facing the arm table.
  if (innerArms) {
    const armLen = lenZ - 2 * td - 2;
    along(innerArms, armLen, cz - 1).forEach((z) => chairs.push({ x: cx - hx + td + off - td / 2, z, rot: facing(-1, 0) }));
    along(innerArms, armLen, cz - 1).forEach((z) => chairs.push({ x: cx + hx - td - off + td / 2, z, rot: facing(1, 0) }));
  }
}

function ushape(width: number, depth: number, n: number, warnings: string[]): Partial<Layout> {
  const area = usable(width, depth, -depth / 2 + 12);
  const Wu = area.x1 - area.x0 - 2 * CHAIR_DEPTH;
  const Du = area.z1 - area.z0 - CHAIR_DEPTH;
  const td = 2;
  const chairs: Chair[] = [];
  const tables: Table[] = [];
  const target = Math.min(1.5, Math.max(0.6, Du / Wu));
  type Opt = { p: number; base: number; arm: number; inner: number; score: number };
  let best: Opt | null = null;
  for (const double of [false, true]) {
    for (const p of [2.4, 2.3, 2.2, 2.1, 2.0]) {
      for (let base = 2; base < n; base++) {
        const rest = n - base;
        const div = double ? 4 : 2;
        if (rest % div !== 0) continue;
        const arm = rest / div;
        const Lb = base * p + 2 * td;
        // Inner chairs sit between the base table and the open end, so a double arm is longer.
        const La = double ? arm * p + 2 * td + 2 : arm * p;
        if (Lb > Wu || La + 2 > Du || arm < 2) continue;
        const score = Math.abs(La / Lb - target);
        if (!best || score < best.score) best = { p, base, arm, inner: double ? arm : 0, score };
      }
      if (best) break;
    }
    if (best) break;
  }
  if (!best) {
    warnings.push('U-shape does not fit comfortably; chairs are tighter than 2 ft.');
    const arm = Math.floor(n / 3);
    best = { p: 2, base: n - 2 * arm, arm, inner: 0, score: 0 };
  }
  const lenX = best.base * best.p + 2 * td;
  const lenZ = Math.max(best.arm * best.p, best.inner * best.p + 2 * td + 2);
  const cz = area.z0 + lenZ / 2 + 2;
  ringOfTables(0, cz, lenX, lenZ, td, { left: best.arm, right: best.arm, front: 0, back: best.base }, best.inner, chairs, tables);
  return { chairs, tables, stage: { stage: false, screen: true, podium: false, bar: false } };
}

function boardroom(width: number, depth: number, n: number, warnings: string[]): Partial<Layout> {
  const area = usable(width, depth, -depth / 2 + 12);
  const Wu = area.x1 - area.x0 - 2 * CHAIR_DEPTH;
  const Du = area.z1 - area.z0 - 2 * CHAIR_DEPTH;
  const chairs: Chair[] = [];
  const tables: Table[] = [];
  const cz = (area.z0 + area.z1) / 2;
  // Solid table: 2 chairs at each end, the rest down the two long sides.
  for (const p of [2.3, 2.2, 2.1]) {
    const ends = n >= 20 ? 2 : 1;
    const rest = n - 2 * ends;
    const left = Math.ceil(rest / 2);
    const right = rest - left;
    const tw = ends === 2 ? 5 : 4;
    const len = left * p;
    if (len <= Du) {
      tables.push({ kind: 'rect', x: 0, z: cz, w: tw, d: len, rot: 0, centerpiece: true });
      centred(left, p, cz).forEach((z) => chairs.push({ x: -tw / 2 - 0.95, z, rot: facing(1, 0) }));
      centred(right, p, cz).forEach((z) => chairs.push({ x: tw / 2 + 0.95, z, rot: facing(-1, 0) }));
      centred(ends, 2.2, 0).forEach((x) => {
        chairs.push({ x, z: cz - len / 2 - 0.95, rot: facing(0, 1) });
        chairs.push({ x, z: cz + len / 2 + 0.95, rot: facing(0, -1) });
      });
      return { chairs, tables, stage: { stage: false, screen: true, podium: false, bar: false } };
    }
  }
  // Hollow rectangle ("hollow square") for large boards.
  const td = 2.5;
  for (const p of [2.4, 2.3, 2.2, 2.1, 2.0]) {
    const half = n / 2;
    // side = chairs on each long (z) side, end = chairs on each short (x) side
    for (let side = Math.floor(Du / p); side >= 2; side--) {
      const endTotal = n - 2 * side;
      if (endTotal < 2) continue;
      const front = Math.floor(endTotal / 2);
      const back = endTotal - front;
      const lenX = back * p + 2 * td;
      const lenZ = side * p;
      if (lenX <= Wu && side <= half) {
        ringOfTables(0, cz, lenX, lenZ, td, { left: side, right: side, front, back }, 0, chairs, tables);
        return { chairs, tables, stage: { stage: false, screen: true, podium: false, bar: false } };
      }
    }
  }
  warnings.push('Board room does not fit comfortably.');
  const side = Math.floor(n / 4);
  const front = Math.floor((n - 2 * side) / 2);
  ringOfTables(0, cz, Wu, Du, td, { left: side, right: side, front, back: n - 2 * side - front }, 0, chairs, tables);
  return { chairs, tables, stage: { stage: false, screen: true, podium: false, bar: false } };
}

function reception(width: number, depth: number, n: number): Partial<Layout> {
  // Cocktail (poseur) tables, roughly one per 8 guests, plus a bar on the stage wall.
  const area = usable(width, depth, -depth / 2 + 10);
  const T = Math.max(2, Math.round(n / 8));
  const W = area.x1 - area.x0;
  const D = area.z1 - area.z0;
  const cols = Math.max(1, Math.round(Math.sqrt((T * W) / D)));
  const rows = Math.ceil(T / cols);
  const tables: Table[] = [];
  splitEven(T, rows).forEach((inRow, r) => {
    const z = area.z0 + (D / rows) * (r + 0.5);
    centred(inRow, W / cols, 0).forEach((x, i) => tables.push({ kind: 'cocktail', x: x + (r % 2 ? 1.5 : -1.5) * (i % 2 ? 1 : -1), z, r: 1.25 }));
  });
  // Standing guests: spread around tables, deterministic jitter.
  const standing: Layout['standing'] = [];
  const perTable = splitEven(n, tables.length);
  tables.forEach((t, ti) => {
    const k = perTable[ti];
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + ti * 0.7;
      const rad = 2.4 + ((i * 37 + ti * 11) % 7) * 0.12 + (i % 2) * 1.6;
      const x = t.x + Math.sin(a) * rad;
      const z = t.z + Math.cos(a) * rad;
      standing.push({ x, z, rot: facing(t.x - x, t.z - z) });
    }
  });
  return { chairs: [], tables, standing, stage: { stage: false, screen: false, podium: false, bar: true } };
}

/**
 * guests: how many seats to lay out. Never more than the capacity-chart number
 * for this venue and style; when omitted or 0, the full chart capacity is shown.
 */
export function buildLayout(venue: Venue, style: SeatingStyle, guests?: number): Layout {
  if (venue.room) {
    const { width, depth } = venue.room;
    const cap = venue.capacity[style];
    const target = guests && guests > 0 ? Math.max(2, Math.min(cap, Math.round(guests))) : cap;
    const part = roomLayout(style, target, width, depth);
    return {
      ...part,
      aisles: [],
      stage: { stage: false, screen: false, podium: false, bar: false },
      width,
      depth,
      placed: style === 'reception' ? part.standing.length : part.chairs.length,
      target,
      capacity: cap,
      warnings: [],
    };
  }
  const width = venueWidth(venue);
  const depth = BALLROOM_DEPTH;
  const cap = venue.capacity[style];
  const target = guests && guests > 0 ? Math.max(2, Math.min(cap, Math.round(guests))) : cap;
  const warnings: string[] = [];
  const gen = { theatre, classroom, cluster, ushape, boardroom }[style as Exclude<SeatingStyle, 'reception'>];
  const part = style === 'reception' ? reception(width, depth, target) : gen(width, depth, target, warnings);
  const chairs = part.chairs ?? [];
  const standing = part.standing ?? [];
  const placed = style === 'reception' ? standing.length : chairs.length;
  return {
    chairs,
    tables: part.tables ?? [],
    standing,
    aisles: part.aisles ?? [],
    stage: part.stage!,
    width,
    depth,
    placed,
    target,
    capacity: cap,
    warnings,
  };
}
