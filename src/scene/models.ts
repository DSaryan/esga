// Procedural, detailed models for the decor: draped tablecloths with folds,
// pleated chair covers, chiavari and cross-back chairs, petal-built flowers,
// leaves, tableware and candles. Units are feet. Everything is generated in
// code so colours follow the theme and no third-party assets are needed.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Merge after normalising attributes (position, normal, uv only, non-indexed). */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Keep vertex colours only if some part has them (others get white).
  const withColor = parts.some((g) => !!g.attributes.color);
  const keep = withColor ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
  const clean = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(n.attributes)) if (!keep.includes(k)) n.deleteAttribute(k);
    const count = n.attributes.position.count;
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (!n.attributes.normal) n.computeVertexNormals();
    if (withColor && !n.attributes.color) n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    return n;
  });
  return mergeGeometries(clean)!;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------- cloth

interface PathPt {
  x: number;
  z: number;
  nx: number;
  nz: number;
  s: number;
}

function roundedRectPath(w: number, d: number, r: number, step: number): PathPt[] {
  const pts: PathPt[] = [];
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  // corners centres in order, going counter-clockwise from +x,+z
  const corners: [number, number, number][] = [
    [hw, hd, 0],
    [-hw, hd, Math.PI / 2],
    [-hw, -hd, Math.PI],
    [hw, -hd, (3 * Math.PI) / 2],
  ];
  let s = 0;
  let last: THREE.Vector2 | null = null;
  const push = (x: number, z: number, nx: number, nz: number) => {
    if (last) s += Math.hypot(x - last.x, z - last.y);
    last = new THREE.Vector2(x, z);
    pts.push({ x, z, nx, nz, s });
  };
  corners.forEach(([cx, cz, a0], i) => {
    const arcN = Math.max(3, Math.ceil(((Math.PI / 2) * r) / step));
    for (let k = 0; k <= arcN; k++) {
      const a = a0 + (k / arcN) * (Math.PI / 2);
      push(cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
    // straight edge to next corner
    const [nx2, nz2] = corners[(i + 1) % 4];
    const ex = cx + Math.cos(a0 + Math.PI / 2) * r;
    const ez = cz + Math.sin(a0 + Math.PI / 2) * r;
    const tx = nx2 + Math.cos(a0 + Math.PI / 2) * r;
    const tz = nz2 + Math.sin(a0 + Math.PI / 2) * r;
    const len = Math.hypot(tx - ex, tz - ez);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 1; k < n; k++) push(ex + ((tx - ex) * k) / n, ez + ((tz - ez) * k) / n, Math.cos(a0 + Math.PI / 2), Math.sin(a0 + Math.PI / 2));
  });
  return pts;
}

function circlePath(r: number, step: number): PathPt[] {
  const n = Math.max(24, Math.ceil((2 * Math.PI * r) / step));
  return [...Array(n).keys()].map((i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a), s: (i / n) * 2 * Math.PI * r };
  });
}

/**
 * A cloth hanging from a closed outline at height h down to the floor, with
 * soft vertical folds that grow towards the hem, plus the flat top.
 */
function drapedCloth(path: PathPt[], h: number, opts: { flare: number; foldLen: number; foldAmp: number; rows?: number; top: THREE.BufferGeometry | null }) {
  const rows = opts.rows ?? 10;
  const perim = path[path.length - 1].s + Math.hypot(path[0].x - path[path.length - 1].x, path[0].z - path[path.length - 1].z);
  const cols = path.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const r = rng(Math.round(perim * 100));
  const phase = [...Array(cols)].map(() => r() * 0.6);
  for (let j = 0; j <= rows; j++) {
    const t = j / rows; // 0 at top edge, 1 at hem
    const y = h * (1 - t) + 0.03 * t;
    for (let i = 0; i < cols; i++) {
      const p = path[i];
      // Irregular folds: a main wave plus two smaller ones, so the hem looks
      // like hanging fabric rather than a regular corrugation.
      const a = (p.s / opts.foldLen) * Math.PI * 2;
      const wave = Math.sin(a + phase[i] * 0.4) + 0.45 * Math.sin(2.3 * a + 1.7) + 0.22 * Math.sin(4.1 * a + 0.6);
      const fold = wave * opts.foldAmp * Math.pow(t, 1.15);
      // roll over the table edge in the first row
      const roll = j === 0 ? 0 : 0.035;
      const out = roll + opts.flare * Math.pow(t, 1.6) + fold;
      pos.push(p.x + p.nx * out, y, p.z + p.nz * out);
      uv.push(p.s / 2, t * h / 2);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * cols + i;
      const b = j * cols + ((i + 1) % cols);
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + ((i + 1) % cols);
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return opts.top ? merge([g, opts.top]) : g;
}

const clothCache = new Map<string, THREE.BufferGeometry>();

/** Rectangular table with a floor-length cloth. */
export function rectCloth(w: number, d: number, h = 2.5): THREE.BufferGeometry {
  const key = `r${w.toFixed(2)}x${d.toFixed(2)}`;
  if (!clothCache.has(key)) {
    const top = new RoundedBoxGeometry(w + 0.07, 0.05, d + 0.07, 2, 0.02).translate(0, h, 0);
    clothCache.set(key, drapedCloth(roundedRectPath(w + 0.07, d + 0.07, 0.06, 0.08), h, { flare: 0.1, foldLen: 0.5, foldAmp: 0.045, rows: 14, top }));
  }
  return clothCache.get(key)!;
}

/** Round banquet table with a floor-length cloth. */
export function roundCloth(r: number, h = 2.5): THREE.BufferGeometry {
  const key = `c${r.toFixed(2)}`;
  if (!clothCache.has(key)) {
    const top = new THREE.CylinderGeometry(r + 0.04, r + 0.04, 0.05, 64).translate(0, h, 0);
    clothCache.set(key, drapedCloth(circlePath(r + 0.04, 0.06), h, { flare: 0.34, foldLen: 0.85, foldAmp: 0.1, rows: 18, top }));
  }
  return clothCache.get(key)!;
}

/** Cocktail table with a fitted stretch cover. */
export function cocktailCover(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      [0.0, 0],
      [0.95, 0],
      [0.9, 0.2],
      [0.45, 1.2],
      [0.38, 1.9],
      [0.55, 2.8],
      [1.0, 3.45],
      [1.05, 3.6],
      [0.0, 3.62],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
}

/** A runner lying along the table and dropping over both ends. */
export function runnerGeometry(len: number, width: number, h = 2.5): THREE.BufferGeometry {
  const drop = 0.9;
  const segs = 24;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const total = len + 2 * drop;
  for (let i = 0; i <= segs; i++) {
    const s = (i / segs) * total - drop;
    let x: number;
    let y: number;
    if (s < 0) {
      x = -len / 2 - 0.06;
      y = h + 0.06 + s;
    } else if (s > len) {
      x = len / 2 + 0.06;
      y = h + 0.06 - (s - len);
    } else {
      x = -len / 2 + s;
      y = h + 0.065;
    }
    for (const z of [-width / 2, width / 2]) {
      pos.push(x, y, z);
      uv.push(s / 2, z > 0 ? 1 : 0);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- chairs

/** Banquet chair with a fitted, pleated floor-length cover. Faces -z. */
export function coveredChair(): THREE.BufferGeometry {
  const skirt = drapedCloth(roundedRectPath(1.55, 1.5, 0.18, 0.08), 1.5, { flare: 0.08, foldLen: 0.32, foldAmp: 0.025, rows: 8, top: null });
  const seat = new RoundedBoxGeometry(1.6, 0.22, 1.55, 3, 0.1).translate(0, 1.47, 0);
  // The cover over the back: a soft pillow, a little wider at the top, fuller in the
  // middle, with shallow vertical pulls in the fabric.
  const back = new RoundedBoxGeometry(1.52, 2.0, 0.36, 6, 0.17);
  const pos = back.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ty = (y + 1) / 2; // 0 bottom, 1 top
    const nx = x / 0.76;
    const puff = 1 + 0.35 * Math.cos(nx * Math.PI * 0.5) * Math.sin(ty * Math.PI);
    const pull = 0.012 * Math.sin(nx * Math.PI * 3.5) * (1 - ty);
    pos.setXYZ(i, x * (0.96 + 0.08 * ty), y, z * puff + Math.sign(z) * pull);
  }
  back.rotateX(0.1).translate(0, 2.45, 0.6);
  return merge([skirt, seat, back]);
}

export function chairSash(): THREE.BufferGeometry {
  // A satin band hugging the chair back, a soft two-loop bow and long tails.
  const band = new RoundedBoxGeometry(1.6, 0.3, 0.42, 3, 0.06).rotateX(0.1).translate(0, 2.2, 0.63);
  const loop = (side: number) =>
    new THREE.TorusGeometry(0.17, 0.055, 8, 18).scale(1.35, 0.8, 0.45).rotateZ(side * 0.25).translate(side * 0.24, 2.21, 0.86);
  const knot = new THREE.SphereGeometry(0.08, 10, 8).scale(1, 0.9, 0.6).translate(0, 2.2, 0.88);
  const tail = (side: number, len: number) => {
    const t = new THREE.PlaneGeometry(0.2, len, 1, 6);
    const pos = t.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const k = (len / 2 - y) / len; // 0 at the knot, 1 at the end
      pos.setX(i, pos.getX(i) * (1 + 0.6 * k) + side * 0.1 * k);
      pos.setZ(i, 0.03 * Math.sin(k * Math.PI * 1.5));
    }
    t.computeVertexNormals();
    return t.translate(side * 0.08, 2.15 - len / 2, 0.87);
  };
  return merge([band, loop(-1), loop(1), knot, tail(-1, 1.15), tail(1, 1.0)]);
}

const rod = (r: number, from: THREE.Vector3, to: THREE.Vector3, seg = 8) => {
  const dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, dir.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return g;
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Chiavari (ballroom) chair frame with bamboo-style nodes. Faces -z. */
export function chiavariFrame(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const s = 0.6;
  for (const x of [-s, s]) {
    p.push(rod(0.05, V(x * 1.05, 0, -s * 1.05), V(x, 1.45, -s)));
    p.push(rod(0.05, V(x * 1.05, 0, s * 1.08), V(x, 3.05, s + 0.12)));
    for (const y of [0.5, 1.0]) p.push(new THREE.TorusGeometry(0.055, 0.015, 6, 12).rotateX(Math.PI / 2).translate(x * 1.03, y, -s * 1.03));
  }
  for (const y of [2.1, 2.55, 3.0]) p.push(rod(0.04, V(-s, y, s + 0.05 + (y - 1.5) * 0.045), V(s, y, s + 0.05 + (y - 1.5) * 0.045)));
  for (const x of [-0.3, -0.1, 0.1, 0.3]) p.push(rod(0.026, V(x, 2.1, s + 0.077), V(x, 2.55, s + 0.097)), rod(0.026, V(x, 2.55, s + 0.097), V(x, 3.0, s + 0.117)));
  p.push(new RoundedBoxGeometry(1.32, 0.1, 1.32, 2, 0.03).translate(0, 1.44, 0));
  for (const z of [-s, s]) p.push(rod(0.03, V(-s, 0.45, z), V(s, 0.45, z)));
  for (const x of [-s, s]) p.push(rod(0.03, V(x, 0.62, -s), V(x, 0.62, s)));
  return merge(p);
}

/** Cross-back (X-back) wooden chair, as in garden-style weddings. Faces -z. */
export function crossbackFrame(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const s = 0.6;
  const leg = (x: number, z: number, top: number, lean: number) => {
    const g = new RoundedBoxGeometry(0.12, top, 0.12, 2, 0.03).translate(0, top / 2, 0);
    g.rotateX(lean);
    g.translate(x, 0, z);
    return g;
  };
  for (const x of [-s, s]) {
    p.push(leg(x, -s, 1.45, 0));
    p.push(leg(x, s, 3.05, 0.07));
  }
  // seat apron
  p.push(new RoundedBoxGeometry(1.3, 0.16, 1.3, 2, 0.03).translate(0, 1.38, 0));
  // back: top rail + X + lower rail
  const bz = s + 0.15;
  p.push(new RoundedBoxGeometry(1.32, 0.22, 0.1, 2, 0.03).translate(0, 2.95, bz + 0.05));
  p.push(new RoundedBoxGeometry(1.2, 0.1, 0.08, 2, 0.02).translate(0, 1.95, bz - 0.02));
  const diag = Math.hypot(1.15, 0.95);
  const ang = Math.atan2(0.95, 1.15);
  p.push(new RoundedBoxGeometry(diag, 0.1, 0.07, 2, 0.02).rotateZ(ang).translate(0, 2.42, bz + 0.02));
  p.push(new RoundedBoxGeometry(diag, 0.1, 0.07, 2, 0.02).rotateZ(-ang).translate(0, 2.42, bz + 0.04));
  // stretchers
  for (const z of [-s, s]) p.push(new RoundedBoxGeometry(1.15, 0.07, 0.07, 1, 0.02).translate(0, 0.5, z));
  for (const x of [-s, s]) p.push(new RoundedBoxGeometry(0.07, 0.07, 1.15, 1, 0.02).translate(x, 0.65, 0));
  return merge(p);
}

export function seatCushion(): THREE.BufferGeometry {
  const c = new RoundedBoxGeometry(1.28, 0.2, 1.24, 3, 0.09).translate(0, 1.56, -0.02);
  // ties at the back legs
  const t1 = new THREE.BoxGeometry(0.05, 0.3, 0.02).translate(-0.56, 1.42, 0.62);
  const t2 = new THREE.BoxGeometry(0.05, 0.3, 0.02).translate(0.56, 1.42, 0.62);
  return merge([c, t1, t2]);
}

// ---------------------------------------------------------------- flowers
// Petals carry a vertex-colour gradient (deeper at the base, lighter at the
// edge); the per-instance theme colour multiplies it, which gives each bloom
// depth without extra lights.

interface PetalOpts {
  len: number;
  width: number;
  /** how strongly the petal cups across its width */
  cup: number;
  /** positive = tip turns outwards (reflexed) */
  curl: number;
  /** wavy edge amplitude (peonies, ranunculus) */
  ruffle?: number;
  /** colour at the petal base (0..1, multiplies the instance colour) */
  base?: number;
  /** outer rose petals: the edges near the tip roll back into points */
  roll?: number;
}

/** One rounded-ovate petal. Base at origin, grows +y, cupped towards +z. */
function petal(o: PetalOpts): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(o.width, o.len, o.roll ? 10 : 6, o.roll ? 12 : 8);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const base = o.base ?? 0.62;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getY(i) / o.len + 0.5)); // 0 base → 1 tip
    const across = (2 * p.getX(i)) / o.width; // -1..1
    // rounded-ovate outline: narrow claw, widest ~60%, soft round tip
    const prof = Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.62) ** 2)) * (1 - 0.55 * smooth(0.82, 1, t)) * (t < 0.12 ? 0.35 + t * 5.4 : 1);
    const x = p.getX(i) * prof;
    let z = o.cup * across * across * o.width * 0.5 * (0.4 + t * 0.6) - o.curl * t * t * o.len;
    if (o.ruffle) z += o.ruffle * Math.sin(across * 7 + t * 5) * t * t * o.len;
    if (o.roll) z -= o.roll * (0.35 + 0.65 * smooth(0.2, 1, Math.abs(across))) * smooth(0.55, 1, t) * o.width * 0.5;
    p.setXYZ(i, x, t * o.len, z);
    const k = base + (1 - base) * Math.pow(t, 0.7) - 0.05 * Math.abs(across) * (1 - t);
    col[i * 3] = Math.min(1, k * 1.0);
    col[i * 3 + 1] = Math.min(1, k * 0.97);
    col[i * 3 + 2] = Math.min(1, k * 0.95);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

interface Ring extends PetalOpts {
  n: number;
  /** tilt away from vertical (radians) */
  open: number;
}

function bloom(rings: Ring[], centre: { r: number; color: number } | null, seed = 1): THREE.BufferGeometry {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  let twist = 0;
  for (const ring of rings) {
    for (let k = 0; k < ring.n; k++) {
      const jitter = 0.9 + r() * 0.2;
      const pg = petal({ ...ring, len: ring.len * jitter, width: ring.width * jitter });
      pg.rotateX(-(ring.open + (r() - 0.5) * 0.12));
      pg.rotateY((k / ring.n) * Math.PI * 2 + twist + (r() - 0.5) * 0.15);
      parts.push(pg);
    }
    twist += 0.55;
  }
  if (centre) {
    const c = new THREE.SphereGeometry(centre.r, 12, 10).scale(1, 0.75, 1).translate(0, centre.r * 0.55, 0);
    c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 3).fill(centre.color), 3));
    parts.push(c);
  }
  const g = merge(parts);
  g.computeBoundingSphere();
  return g;
}

/**
 * Red rose as seen in a florist's bouquet: petals set on a spiral (golden angle),
 * a tight dark heart that wraps round itself, cupped middle petals and big outer
 * petals whose edges roll back into points.
 */
export const roseGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(3);
  const N = 30;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1); // 0 heart → 1 outermost
    const j = 0.92 + r() * 0.16;
    const pg = petal({
      len: (0.24 + 0.44 * k) * j,
      width: (0.26 + 0.5 * k) * j,
      cup: 1.25 - 0.75 * k,
      curl: -0.12 + 0.42 * k * k,
      roll: k > 0.3 ? 0.25 + 0.35 * k : 0,
      base: 0.3 + 0.4 * k,
    });
    pg.rotateX(-(0.04 + 1.2 * Math.pow(k, 1.5) + (r() - 0.5) * 0.08));
    pg.rotateY(i * 2.39996 + (r() - 0.5) * 0.2);
    parts.push(pg);
  }
  const c = new THREE.SphereGeometry(0.07, 10, 8).scale(1, 1.4, 1).translate(0, 0.1, 0);
  c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 3).fill(0.3), 3));
  parts.push(c);
  const g = merge(parts);
  g.computeBoundingSphere();
  return g;
};

/** Marigold (genda): a dense pompom of small ruffled petals. */
export const marigoldGeometry = () =>
  bloom(
    [
      { n: 8, open: 0.15, len: 0.16, width: 0.14, cup: 0.8, curl: 0.05, ruffle: 0.12, base: 0.7 },
      { n: 12, open: 0.45, len: 0.22, width: 0.16, cup: 0.7, curl: 0.08, ruffle: 0.12, base: 0.72 },
      { n: 16, open: 0.8, len: 0.27, width: 0.17, cup: 0.6, curl: 0.1, ruffle: 0.12, base: 0.75 },
      { n: 20, open: 1.15, len: 0.3, width: 0.18, cup: 0.5, curl: 0.12, ruffle: 0.1, base: 0.78 },
      { n: 22, open: 1.5, len: 0.3, width: 0.18, cup: 0.4, curl: 0.15, ruffle: 0.1, base: 0.8 },
      { n: 18, open: 1.85, len: 0.26, width: 0.17, cup: 0.35, curl: 0.15, ruffle: 0.08, base: 0.7 },
    ],
    null,
    11,
  );

/** Open peony / ranunculus: many soft, ruffled petals around a full centre. */
export const peonyGeometry = () =>
  bloom(
    [
      { n: 7, open: 0.25, len: 0.3, width: 0.3, cup: 0.9, curl: 0, ruffle: 0.03, base: 0.6 },
      { n: 9, open: 0.55, len: 0.42, width: 0.42, cup: 0.75, curl: 0.05, ruffle: 0.035, base: 0.64 },
      { n: 10, open: 0.9, len: 0.54, width: 0.56, cup: 0.6, curl: 0.12, ruffle: 0.04, base: 0.68 },
      { n: 11, open: 1.25, len: 0.62, width: 0.64, cup: 0.45, curl: 0.22, ruffle: 0.04, base: 0.72 },
      { n: 12, open: 1.5, len: 0.6, width: 0.62, cup: 0.3, curl: 0.3, ruffle: 0.035, base: 0.75 },
    ],
    { r: 0.1, color: 0.6 },
    7,
  );

/** Small-floret cluster (hydrangea / spray roses / baby's breath). */
export function clusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(5);
  const n = 34;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const phi = Math.acos(1 - k * 1.1);
    const th = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
    const floret = merge(
      [0, 1, 2, 3].map((q) =>
        petal({ len: 0.15, width: 0.15, cup: 0.35, curl: 0.05, base: 0.7 })
          .rotateX(-1.15)
          .rotateY((q * Math.PI) / 2),
      ),
    );
    floret.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const rad = 0.4 + r() * 0.05;
    floret.translate(dir.x * rad, dir.y * rad * 0.8, dir.z * rad);
    parts.push(floret);
  }
  return merge(parts);
}

/**
 * Leaf: a card for the scanned leaf (its outline comes from the texture's alpha),
 * folded along the midrib and curling down towards the tip. Base at origin, grows +y.
 */
export function leafGeometry(): THREE.BufferGeometry {
  const w = 0.546; // the scan's width / length
  const g = new THREE.PlaneGeometry(w, 1, 6, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5; // 0 stem → 1 tip
    const x = p.getX(i);
    p.setXYZ(i, x, t, Math.abs(x) * 0.45 + t * t * 0.28);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- tableware

const lathe = (pts: number[][], seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export const chargerGeometry = () =>
  lathe([
    [0, 0],
    [0.5, 0],
    [0.56, 0.02],
    [0.58, 0.035],
    [0.55, 0.04],
    [0.46, 0.022],
    [0, 0.02],
  ]);
export const plateGeometry = () =>
  lathe([
    [0, 0.0],
    [0.3, 0.0],
    [0.33, 0.012],
    [0.43, 0.04],
    [0.45, 0.045],
    [0.43, 0.048],
    [0.32, 0.022],
    [0, 0.018],
  ]);
export const gobletGeometry = () =>
  lathe(
    [
      [0, 0],
      [0.12, 0],
      [0.12, 0.012],
      [0.025, 0.03],
      [0.018, 0.26],
      [0.06, 0.31],
      [0.115, 0.42],
      [0.12, 0.56],
      [0.112, 0.56],
      [0.106, 0.43],
      [0.055, 0.325],
      [0.0, 0.31],
    ],
    24,
  );
export const tumblerGeometry = () =>
  lathe(
    [
      [0, 0],
      [0.1, 0],
      [0.112, 0.36],
      [0.104, 0.36],
      [0.094, 0.025],
      [0, 0.025],
    ],
    24,
  );
export function cutleryGeometry(): THREE.BufferGeometry {
  // fork on the left, knife and spoon on the right of the plate (local: plate at origin, diner at +z)
  const fork = new RoundedBoxGeometry(0.05, 0.012, 0.62, 1, 0.005).translate(-0.55, 0.008, 0.02);
  const knife = new RoundedBoxGeometry(0.05, 0.012, 0.66, 1, 0.005).translate(0.55, 0.008, 0.02);
  const spoon = new RoundedBoxGeometry(0.05, 0.012, 0.6, 1, 0.005).translate(0.64, 0.008, 0.04);
  const bowl = new THREE.SphereGeometry(0.06, 10, 6).scale(1, 0.25, 1.4).translate(0.64, 0.012, -0.24);
  return merge([fork, knife, spoon, bowl]);
}
export const napkinGeometry = () => new RoundedBoxGeometry(0.42, 0.06, 0.6, 3, 0.025).translate(0, 0.03, 0);
export const notepadGeometry = () => merge([new RoundedBoxGeometry(0.62, 0.025, 0.85, 1, 0.01).translate(0, 0.0125, 0), new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8).rotateX(Math.PI / 2).translate(0.42, 0.02, 0)]);

// ---------------------------------------------------------------- candles

export const taperHolderGeometry = () =>
  lathe(
    [
      [0, 0],
      [0.14, 0],
      [0.14, 0.03],
      [0.05, 0.08],
      [0.035, 0.3],
      [0.07, 0.36],
      [0.075, 0.42],
      [0.05, 0.42],
      [0, 0.41],
    ],
    20,
  );
export const taperGeometry = () => new THREE.CylinderGeometry(0.035, 0.042, 1, 14).translate(0, 0.5, 0);
export const flameGeometry = () => new THREE.SphereGeometry(1, 10, 8).scale(0.5, 1.4, 0.5).translate(0, 1, 0);
export const votiveGeometry = () =>
  lathe(
    [
      [0, 0],
      [0.13, 0],
      [0.14, 0.24],
      [0.13, 0.24],
      [0.12, 0.02],
      [0, 0.02],
    ],
    20,
  );
export const urliGeometry = () =>
  lathe(
    [
      [0, 0],
      [0.3, 0],
      [0.55, 0.08],
      [0.78, 0.2],
      [0.82, 0.22],
      [0.76, 0.21],
      [0.52, 0.11],
      [0, 0.06],
    ],
    36,
  );

/** Low-poly marigold head for long garlands (ladi): a ruffled ball, ~1 unit across. */
export function marigoldBallGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, 14, 10);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const ruffle = 1 + 0.09 * Math.sin(n.x * 23) * Math.sin(n.y * 19) * Math.sin(n.z * 21);
    v.copy(n).multiplyScalar(0.5 * ruffle);
    v.y *= 0.8;
    p.setXYZ(i, v.x, v.y, v.z);
    const k = 0.7 + 0.3 * (ruffle - 0.91) / 0.18;
    col[i * 3] = k;
    col[i * 3 + 1] = k;
    col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Pleated backdrop fabric: w × h, hanging from y = h, deep soft folds. */
export function pleatedDrape(w: number, h: number, period = 0.9, amp = 0.16): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / period) * 8, 6).translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const t = 1 - p.getY(i) / h; // 0 top → 1 hem
    p.setZ(i, amp * (0.7 + 0.3 * t) * Math.sin((x / period) * Math.PI * 2 + 0.6 * Math.sin(x * 0.37)));
  }
  g.computeVertexNormals();
  return g;
}
