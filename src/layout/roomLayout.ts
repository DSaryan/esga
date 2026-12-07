// Layouts for a single meeting room (e.g. the Demo board room), as opposed to
// the ballroom wing. The screen (TV) wall is at z = -depth/2, the door end at
// +depth/2. All distances in feet; chair `rot` 0 faces the screen (-z).
import type { SeatingStyle } from '../data/venues';
import type { Chair, Table } from './layout';

const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const SEAT_PITCH = 2.3; // office chairs side by side
const CHAIR_GAP = 1.05; // table edge to chair centre

export interface RoomPart {
  chairs: Chair[];
  tables: Table[];
  standing: { x: number; z: number; rot: number }[];
}

/** Positions of n items with pitch p, centred on c. */
const centred = (n: number, p: number, c: number) => [...Array(n).keys()].map((i) => c + (i - (n - 1) / 2) * p);

function boardroom(n: number, width: number, depth: number): RoomPart {
  const ends = n >= 6 ? 2 : n >= 3 ? 1 : 0;
  const side = n - ends;
  const perSide = Math.ceil(side / 2);
  const len = Math.min(depth - 7, Math.max(6, perSide * SEAT_PITCH + 0.8));
  const tw = Math.min(4, width - 7);
  const cz = 0.5;
  const chairs: Chair[] = [];
  const left = Math.ceil(side / 2);
  const right = side - left;
  for (const z of centred(left, SEAT_PITCH, cz)) chairs.push({ x: -tw / 2 - CHAIR_GAP, z, rot: facing(1, 0) });
  for (const z of centred(right, SEAT_PITCH, cz)) chairs.push({ x: tw / 2 + CHAIR_GAP, z, rot: facing(-1, 0) });
  if (ends >= 1) chairs.push({ x: 0, z: cz + len / 2 + CHAIR_GAP, rot: facing(0, -1) });
  if (ends >= 2) chairs.push({ x: 0, z: cz - len / 2 - CHAIR_GAP, rot: facing(0, 1) });
  return { chairs, tables: [{ kind: 'rect', x: 0, z: cz, w: tw, d: len, rot: 0, centerpiece: true }], standing: [] };
}

function ushape(n: number, width: number): RoomPart {
  // Two arms along the room and a base table at the door end, open towards the screen.
  const ax = Math.min(3.2, width / 2 - 3.6);
  const z0 = -4;
  const z1 = 4.5;
  const td = 2;
  const back = n >= 6 ? 2 : n >= 4 ? 1 : 0;
  const arms = n - back;
  const l = Math.ceil(arms / 2);
  const r = arms - l;
  const chairs: Chair[] = [];
  const armLen = z1 - z0;
  for (const z of centred(l, SEAT_PITCH, (z0 + z1) / 2 - 0.6)) chairs.push({ x: -ax - td / 2 - CHAIR_GAP, z, rot: facing(1, 0) });
  for (const z of centred(r, SEAT_PITCH, (z0 + z1) / 2 - 0.6)) chairs.push({ x: ax + td / 2 + CHAIR_GAP, z, rot: facing(-1, 0) });
  for (const x of centred(back, SEAT_PITCH, 0)) chairs.push({ x, z: z1 + td / 2 + CHAIR_GAP, rot: facing(0, -1) });
  const tables: Table[] = [
    { kind: 'rect', x: -ax, z: (z0 + z1) / 2 - 0.5, w: td, d: armLen - 1, rot: 0, centerpiece: false },
    { kind: 'rect', x: ax, z: (z0 + z1) / 2 - 0.5, w: td, d: armLen - 1, rot: 0, centerpiece: false },
    { kind: 'rect', x: 0, z: z1, w: ax * 2 + td, d: td, rot: 0, centerpiece: true },
  ];
  return { chairs, tables, standing: [] };
}

function classroom(n: number, width: number): RoomPart {
  // Tables for two, facing the screen, two to a row with an aisle between.
  const rows = Math.ceil(n / 4);
  const tx = Math.min(3.3, width / 2 - 3.3);
  const chairs: Chair[] = [];
  const tables: Table[] = [];
  let left = n;
  for (let i = 0; i < rows; i++) {
    const z = -3.5 + i * 4.6;
    for (const x of [-tx, tx]) {
      if (left <= 0) break;
      const seats = Math.min(2, left);
      left -= seats;
      tables.push({ kind: 'rect', x, z, w: 4.8, d: 1.8, rot: 0, centerpiece: false });
      for (const cx of centred(seats, 2.3, x)) chairs.push({ x: cx, z: z + 0.9 + CHAIR_GAP, rot: 0 });
    }
  }
  return { chairs, tables, standing: [] };
}

function theatre(n: number, width: number): RoomPart {
  // Rows of chairs facing the screen, with a centre aisle.
  const perSide = Math.max(1, Math.floor((width / 2 - 1.6 - 1.05 - 1) / 2.1) + 1);
  const perRow = perSide * 2;
  const rows = Math.ceil(n / perRow);
  const chairs: Chair[] = [];
  let left = n;
  for (let i = 0; i < rows; i++) {
    const z = -4.5 + i * 3.1;
    const inRow = Math.min(perRow, left);
    left -= inRow;
    const l = Math.ceil(inRow / 2);
    const r = inRow - l;
    for (let k = 0; k < l; k++) chairs.push({ x: -1.6 - 1.05 - k * 2.1, z, rot: 0 });
    for (let k = 0; k < r; k++) chairs.push({ x: 1.6 + 1.05 + k * 2.1, z, rot: 0 });
  }
  return { chairs, tables: [], standing: [] };
}

function cluster(n: number): RoomPart {
  // Round tables of four.
  const k = Math.max(1, Math.ceil(n / 4));
  const zs = centred(k, 5.6, 0.6);
  const chairs: Chair[] = [];
  const tables: Table[] = [];
  let left = n;
  for (const z of zs) {
    const seats = Math.min(4, left);
    left -= seats;
    tables.push({ kind: 'round', x: 0, z, r: 1.9, centerpiece: true });
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 + Math.PI / 4;
      const x = Math.sin(a) * 3;
      const cz = z + Math.cos(a) * 3;
      chairs.push({ x, z: cz, rot: facing(-Math.sin(a), -Math.cos(a)) });
    }
  }
  return { chairs, tables, standing: [] };
}

function reception(n: number, width: number, depth: number): RoomPart {
  const tables: Table[] = [
    { kind: 'cocktail', x: -2.4, z: -1.5, r: 1.1 },
    { kind: 'cocktail', x: 2.4, z: 2.5, r: 1.1 },
  ];
  const standing: RoomPart['standing'] = [];
  const cols = Math.max(2, Math.floor((width - 4) / 2.6));
  for (let i = 0; standing.length < n && i < 40; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = -((cols - 1) * 2.6) / 2 + c * 2.6 + (r % 2 ? 0.9 : 0);
    const z = -depth / 2 + 4 + r * 2.8;
    if (tables.some((t) => Math.hypot(t.x - x, t.z - z) < 2)) continue;
    standing.push({ x, z, rot: facing(-x * 0.3, -1) });
  }
  return { chairs: [], tables, standing: standing.slice(0, n) };
}

export function roomLayout(style: SeatingStyle, n: number, width: number, depth: number): RoomPart {
  switch (style) {
    case 'boardroom':
      return boardroom(n, width, depth);
    case 'ushape':
      return ushape(n, width);
    case 'classroom':
      return classroom(n, width);
    case 'theatre':
      return theatre(n, width);
    case 'cluster':
      return cluster(n);
    case 'reception':
      return reception(n, width, depth);
  }
}
