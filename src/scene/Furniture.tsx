// Furniture and table decor generated from a Layout and a Theme: draped
// tables, pleated covers / chiavari / cross-back chairs, runners, garden or
// tall florals, taper candles, and full place settings. Everything is placed
// per seat / per table, so decor scales with the guest count.
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Layout } from '../layout/layout';
import { pickGuard } from './CameraRig';
import { CustomInstances } from './CustomModel';
import { BOUQUETS, bouquetSlots, NO_EDITS, type BouquetKind, type CustomModel, type SceneEdits, type Selection } from './edits';

/** Height (ft) of an inventory piece standing in for a bouquet. */
const MODEL_BOUQUET_H = 1.6;
import { bloomSphere, Flowers, gardenMound, Instances, Item, mat, matDir, newFlowers, Rnd, seeded } from './Flowers';
import { ceramic, cotton, coverFabric, flame, frameMaterial, glass, linen, metal, satin, scanned, velvet, wax } from './materials';
import {
  chairSash,
  chargerGeometry,
  chiavariFrame,
  cocktailCover,
  coveredChair,
  crossbackFrame,
  cutleryGeometry,
  flameGeometry,
  gobletGeometry,
  napkinGeometry,
  notepadGeometry,
  plateGeometry,
  rectCloth,
  roundCloth,
  runnerGeometry,
  seatCushion,
  taperGeometry,
  taperHolderGeometry,
  tumblerGeometry,
  urliGeometry,
  votiveGeometry,
} from './models';
import type { Theme } from './themes';

/** Invisible stand-ins the pointer can hit: one per chair, table and bouquet. */
const pickMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
const pickBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const ringGeo = new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2);
const ringMat = new THREE.MeshBasicMaterial({ color: '#f2c14e', side: THREE.DoubleSide, toneMapped: false });

export { Instances, mat } from './Flowers';
export type { Item } from './Flowers';

const TH = 2.5; // table height (ft)

function useGeometries() {
  return useMemo(
    () => ({
      cover: coveredChair(),
      sash: chairSash(),
      chiavari: chiavariFrame(),
      crossback: crossbackFrame(),
      cushion: seatCushion(),
      cocktail: cocktailCover(),
      charger: chargerGeometry(),
      plate: plateGeometry(),
      napkin: napkinGeometry(),
      cutlery: cutleryGeometry(),
      goblet: gobletGeometry(),
      tumbler: tumblerGeometry(),
      notepad: notepadGeometry(),
      holder: taperHolderGeometry(),
      taper: taperGeometry(),
      flame: flameGeometry(),
      votive: votiveGeometry(),
      urli: urliGeometry(),
      body: new THREE.LatheGeometry(
        [
          [0, 0],
          [0.42, 0],
          [0.4, 1.0],
          [0.46, 2.5],
          [0.6, 2.95],
          [0.5, 3.55],
          [0.7, 4.3],
          [0.62, 4.6],
          [0.2, 4.75],
          [0.17, 4.95],
          [0, 4.96],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        20,
      ),
      head: new THREE.SphereGeometry(1, 16, 12),
      // Bare tables (no cloth): a wooden top on a pedestal or four legs, unit-sized.
      bareRoundTop: new THREE.CylinderGeometry(1, 1, 0.12, 48).translate(0, TH - 0.06, 0),
      pedestal: mergedPedestal(),
      bareRectTop: new THREE.BoxGeometry(1, 0.12, 1).translate(0, TH - 0.06, 0),
      leg: new THREE.BoxGeometry(0.18, TH - 0.12, 0.18).translate(0, (TH - 0.12) / 2, 0),
    }),
    [],
  );
}

function mergedPedestal() {
  const col = new THREE.CylinderGeometry(0.16, 0.2, TH - 0.12, 20).translate(0, (TH - 0.12) / 2, 0);
  const foot = new THREE.CylinderGeometry(0.4, 1.0, 0.12, 32).translate(0, 0.06, 0);
  return mergeGeometries([col.toNonIndexed(), foot.toNonIndexed()])!;
}

function useMaterials(theme: Theme) {
  const m = useMemo(
    () => ({
      cover: coverFabric(theme.chair.color),
      sash: satin(theme.chair.sash ?? '#000'),
      frame: frameMaterial(theme.chair.color, theme.chair.type === 'crossback'),
      cushion: velvet(theme.chair.cushion ?? theme.linen),
      linen: linen(theme.linen),
      runner: satin(theme.runner ?? '#fff'),
      napkin: cotton(theme.runner ?? theme.linenTop),
      charger: metal(theme.charger, 0.3),
      ceramic: ceramic(),
      silver: metal('#d9dadc', 0.18),
      brass: metal('#c49a45', 0.25),
      glass: glass(),
      paper: new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.9 }),
      wax: wax(),
      flame: flame(),
      guest: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
      oak: scanned('oak', '#8a5a36', { repeat: 1.2, rough: 0.45, clearcoat: 0.5 }),
      dinnerCharger: metal('#c9a24a', 0.3),
    }),
    [theme],
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}

const GUEST_TONES = ['#cfc7ba', '#bdb4a7', '#aca395', '#c6bdb0'];

/** Local (x, z) in a place-setting frame (diner at +z) to world, for a chair at rot. */
function local(cx: number, cz: number, rot: number, lx: number, lz: number) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c] as const;
}

export interface FurnitureProps {
  layout: Layout;
  theme: Theme;
  edits?: SceneEdits;
  selection?: Selection;
  /** Only the real furniture takes clicks (not its mirror image in the floor). */
  onPick?: (s: Selection) => void;
  /** While set, a click on the floor or a table puts a piece there (at that point, on that surface). */
  onPlace?: (p: { x: number; y: number; z: number }) => void;
}

interface PickSpot {
  sel: Selection;
  m: THREE.Matrix4;
}

/** Which table each chair belongs to (nearest table it faces), or -1. */
export function chairTables(layout: Layout): number[] {
  return layout.chairs.map((c) => {
    let best = -1;
    let bd = Infinity;
    layout.tables.forEach((t, ti) => {
      if (t.kind === 'cocktail') return;
      const reach = t.kind === 'round' ? t.r + 2.6 : Math.max(t.w, t.d) / 2 + 2.6;
      const d = Math.hypot(c.x - t.x, c.z - t.z);
      if (d < reach && d < bd) {
        bd = d;
        best = ti;
      }
    });
    return best;
  });
}

/** How many bouquets the theme puts on a table, and where (matches the theme's own centrepieces). */
export function defaultBouquetCount(layout: Layout, ti: number, theme: Theme): number {
  const t = layout.tables[ti];
  if (!t || t.kind === 'cocktail') return 0;
  if (t.kind === 'round') return t.centerpiece ? 1 : 0;
  const len = Math.max(t.w, t.d);
  if (len >= 8) {
    const n = Math.max(1, Math.floor(len / 3.2));
    return theme.centrepiece === 'marigold' ? Math.ceil(n / 2) : n;
  }
  return t.centerpiece ? 1 : 0;
}

export function Furniture({ layout, theme, edits = NO_EDITS, selection = null, onPick, onPlace }: FurnitureProps) {
  const g = useGeometries();
  const m = useMaterials(theme);

  // Tablecloths in the colours the customer picked (theme linen + any others in use).
  const clothColours = useMemo(() => {
    const set = new Set<string>([theme.linen]);
    for (const te of Object.values(edits.tables)) if (te.cloth && te.cloth !== 'theme' && te.cloth !== 'none') set.add(te.cloth);
    return [...set].sort();
  }, [edits.tables, theme.linen]);
  const clothMats = useMemo(() => new Map(clothColours.map((c) => [c, c === theme.linen ? m.linen : linen(c)])), [clothColours, theme.linen, m.linen]);
  useEffect(() => () => clothMats.forEach((mm) => mm !== m.linen && mm.dispose()), [clothMats, m.linen]);

  const built = useMemo(() => {
    const r: Rnd = seeded(7);
    const f = newFlowers();
    const owner = chairTables(layout);
    const chairs: Item[] = [];
    const customChairs = new Map<string, { model: CustomModel; items: Item[] }>();
    layout.chairs.forEach((c, ci) => {
      const cm = edits.chairs[ci];
      const it = { m: mat(c.x, 0, c.z, c.rot) };
      if (!cm) return chairs.push(it);
      const key = `${cm.url}|${cm.rotY}`;
      if (!customChairs.has(key)) customChairs.set(key, { model: cm, items: [] });
      customChairs.get(key)!.items.push(it);
    });
    const customTables = new Map<string, { model: CustomModel; items: Item[] }>();
    /** Inventory pieces at their real proportions (bouquet stand-ins and pieces placed anywhere). */
    const pieces = new Map<string, { model: CustomModel; items: Item[] }>();
    const addPiece = (model: CustomModel, x: number, y: number, z: number, rotY: number, size: number) => {
      const key = `${model.url}|${model.rotY}`;
      if (!pieces.has(key)) pieces.set(key, { model, items: [] });
      pieces.get(key)!.items.push({ m: mat(x, y, z, rotY, size, size, size) });
    };
    const clothGroups = new Map<string, { geo: THREE.BufferGeometry; color: string; items: Item[] }>();
    const bare = { roundTops: [] as Item[], pedestals: [] as Item[], rectTops: [] as Item[], legs: [] as Item[] };
    const runners: { geo: THREE.BufferGeometry; x: number; z: number; ry: number }[] = [];
    const picks: PickSpot[] = [];
    const s = {
      cocktails: [] as Item[],
      chargers: [] as Item[],
      dinnerChargers: [] as Item[],
      plates: [] as Item[],
      napkins: [] as Item[],
      cutlery: [] as Item[],
      goblets: [] as Item[],
      tumblers: [] as Item[],
      notepads: [] as Item[],
      holders: [] as Item[],
      tapers: [] as Item[],
      flames: [] as Item[],
      votives: [] as Item[],
      urlis: [] as Item[],
    };

    const taper = (x: number, z: number, y = TH, h = 0.95) => {
      s.holders.push({ m: mat(x, y, z) });
      s.tapers.push({ m: mat(x, y + 0.4, z, 0, 1, h, 1) });
      s.flames.push({ m: mat(x, y + 0.4 + h, z, 0, 0.035, 0.045, 0.035) });
    };
    const votive = (x: number, z: number, y = TH) => {
      s.votives.push({ m: mat(x, y, z) });
      s.flames.push({ m: mat(x, y + 0.04, z, 0, 0.03, 0.04, 0.03) });
    };
    const urli = (x: number, z: number, sc: number, flowers = theme.flowers) => {
      s.urlis.push({ m: mat(x, TH, z, 0, sc, sc, sc) });
      // Big marigold heads floating in the urli: an outer ring, an inner ring and one in the middle.
      const rings: [number, number][] = [[0, 1], [0.24, 5], [0.52, 10]];
      let k = 0;
      for (const [rr, n] of rings)
        for (let i = 0; i < n; i++, k++) {
          const a = (i / n) * Math.PI * 2 + rr * 3;
          const up = new THREE.Vector3(Math.cos(a) * rr * 0.6, 1, Math.sin(a) * rr * 0.6);
          f.marigolds.push({ m: matDir(x + Math.cos(a) * rr * sc, TH + 0.13 * sc, z + Math.sin(a) * rr * sc, up, a * 2.3, 0.6 * sc), color: flowers[k % flowers.length] });
        }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        votive(x + Math.cos(a) * 1.0 * sc, z + Math.sin(a) * 1.0 * sc);
      }
    };

    /** One bouquet the customer chose; `small` when it shares the table with others. */
    const bouquet = (kind: BouquetKind, x: number, z: number, small: boolean, alongZ: boolean) => {
      const b = BOUQUETS[kind];
      const look: Theme = { ...theme, flowers: b.flowers, centrepiece: b.marigold ? 'marigold' : 'posy' };
      const rb = seeded(1 + Math.abs(Math.round(x * 131 + z * 71) * 7 + kind.length * 997) % 2147483646); // seeded() needs a positive seed
      const k = small ? (b.form === 'tall' ? 0.62 : 0.72) : 1;
      if (b.form === 'tall') {
        f.vases.push({ m: mat(x, TH, z, 0, 0.8 * k, 6.4 * k, 0.8 * k) });
        bloomSphere(f, look, rb, x, TH + 2.75 * k, z, 0.8 * k);
        gardenMound(f, look, rb, x, TH, z, { L: 0.9 * k, W: 0.9 * k, H: 0.18, n: 6, scale: 0.8 * k });
      } else if (b.form === 'urli') urli(x, z, 1.15 * k, b.flowers);
      else gardenMound(f, look, rb, x, TH, z, { L: (small ? 1.25 : 1.9) * (alongZ ? 0.8 : 1), W: small ? 1.0 : 1.9, H: small ? 0.5 : 0.65, n: small ? 18 : 30, alongZ });
    };

    /** Centrepiece for a round table. */
    const roundCentre = (x: number, z: number, radius: number) => {
      switch (theme.centrepiece) {
        case 'tall':
          f.vases.push({ m: mat(x, TH, z, 0, 0.8, 6.4, 0.8) });
          bloomSphere(f, theme, r, x, TH + 2.75, z, 0.8);
          gardenMound(f, theme, r, x, TH, z, { L: 0.9, W: 0.9, H: 0.18, n: 6, scale: 0.8 });
          break;
        case 'candles':
          gardenMound(f, theme, r, x, TH, z, { L: 1.1, W: 1.1, H: 0.3, n: 12, scale: 0.85 });
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            votive(x + Math.cos(a) * 0.85, z + Math.sin(a) * 0.85);
          }
          taper(x, z, TH + 0.25, 0.9);
          break;
        case 'marigold':
          urli(x, z, 1.15);
          break;
        default:
          gardenMound(f, theme, r, x, TH, z, { L: 1.9, W: 1.9, H: 0.65, n: 30 });
      }
      if (theme.tapers && theme.centrepiece !== 'candles' && theme.centrepiece !== 'tall')
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.5;
          taper(x + Math.cos(a) * radius * 0.42, z + Math.sin(a) * radius * 0.42);
        }
    };

    /** Centrepieces along a long table (U-shape arms, board room). */
    const longCentre = (t: { x: number; z: number; w: number; d: number }) => {
      const alongX = t.w > t.d;
      const len = Math.max(t.w, t.d);
      const n = Math.max(1, Math.floor(len / 3.2));
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * (len / n);
        const x = alongX ? t.x + o : t.x;
        const z = alongX ? t.z : t.z + o;
        if (theme.centrepiece === 'marigold') {
          if (i % 2 === 0) urli(x, z, 0.75);
        } else if (theme.centrepiece === 'candles') {
          votive(x, z);
          if (i % 2 === 0) gardenMound(f, theme, r, x, TH, z, { L: 1.4, W: 0.6, H: 0.3, n: 8, alongZ: !alongX, scale: 0.85 });
        } else gardenMound(f, theme, r, x, TH, z, { L: 2.8, W: 1.0, H: 0.55, n: 22, alongZ: !alongX });
        if (theme.tapers && i < n - 1) {
          const oo = o + len / n / 2;
          taper(alongX ? t.x + oo : t.x + 0.15, alongX ? t.z + 0.15 : t.z + oo);
          taper(alongX ? t.x + oo + 0.25 : t.x - 0.15, alongX ? t.z - 0.15 : t.z + oo + 0.25, TH, 0.75);
        }
      }
    };

    layout.tables.forEach((t, ti) => {
      if (t.kind === 'cocktail') {
        s.cocktails.push({ m: mat(t.x, 0, t.z, 0, t.r / 1.05, 1, t.r / 1.05) });
        gardenMound(f, theme, r, t.x, 3.62, t.z, { L: 0.6, W: 0.6, H: 0.22, n: 5, scale: 0.7 });
        votive(t.x + 0.45, t.z, 3.62);
        return;
      }
      const te = edits.tables[ti] ?? {};
      const round = t.kind === 'round';
      const w = round ? t.r * 2 : t.w;
      const d = round ? t.r * 2 : t.d;
      picks.push({ sel: { kind: 'table', index: ti }, m: round ? mat(t.x, 0, t.z, 0, t.r * 2, TH, t.r * 2) : mat(t.x, 0, t.z, 0, t.w, TH, t.d) });

      // The table itself: a model from the customer's photo, bare wood, or draped in a cloth.
      if (te.model) {
        const key = `${te.model.url}|${te.model.rotY}`;
        if (!customTables.has(key)) customTables.set(key, { model: te.model, items: [] });
        customTables.get(key)!.items.push({ m: mat(t.x, 0, t.z, 0, w, TH, d) });
      } else if (te.cloth === 'none') {
        if (round) {
          bare.roundTops.push({ m: mat(t.x, 0, t.z, 0, t.r, 1, t.r) });
          bare.pedestals.push({ m: mat(t.x, 0, t.z) });
        } else {
          bare.rectTops.push({ m: mat(t.x, 0, t.z, 0, t.w, 1, t.d) });
          for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bare.legs.push({ m: mat(t.x + sx * (t.w / 2 - 0.3), 0, t.z + sz * (t.d / 2 - 0.3)) });
        }
      } else {
        const color = !te.cloth || te.cloth === 'theme' ? theme.linen : te.cloth;
        const geoKey = round ? `c${t.r.toFixed(2)}` : `r${t.w.toFixed(2)}x${t.d.toFixed(2)}`;
        const key = `${geoKey}|${color}`;
        if (!clothGroups.has(key)) clothGroups.set(key, { geo: round ? roundCloth(t.r) : rectCloth(t.w, t.d), color, items: [] });
        clothGroups.get(key)!.items.push({ m: mat(t.x, 0, t.z) });
      }

      // What stands on it: the customer's bouquets, or the theme's own centrepiece.
      const len = Math.max(w, d);
      if (!round && len >= 8 && theme.runner && te.cloth !== 'none' && !te.model)
        runners.push({ geo: runnerGeometry(len, Math.min(t.w, t.d) * 0.55), x: t.x, z: t.z, ry: t.w > t.d ? 0 : Math.PI / 2 });
      const n = te.bouquets ? te.bouquets.length : defaultBouquetCount(layout, ti, theme);
      const slots = bouquetSlots(n, round ? 'round' : 'rect', round ? t.r : t.w, round ? t.r : t.d);
      if (te.bouquets) {
        te.bouquets.forEach((b, k) => {
          const [x, z] = [t.x + slots[k][0], t.z + slots[k][1]];
          if (typeof b === 'string') bouquet(b, x, z, n > 1 || !round, !round && t.d > t.w);
          else addPiece(b.model, x, TH, z, 0, MODEL_BOUQUET_H * (n > 1 ? 0.8 : 1));
        });
      } else if (round) {
        if (t.centerpiece) roundCentre(t.x, t.z, t.r);
      } else if (len >= 8) longCentre(t);
      else if (t.centerpiece) gardenMound(f, theme, r, t.x, TH, t.z, { L: 0.9, W: 0.45, H: 0.25, n: 6, scale: 0.75 });
      slots.slice(0, n).forEach(([ox, oz], k) => {
        const b = te.bouquets?.[k];
        const tall = b ? typeof b !== 'string' || BOUQUETS[b].form === 'tall' : theme.centrepiece === 'tall';
        const w0 = n > 1 ? 1.1 : 1.6;
        picks.push({ sel: { kind: 'bouquet', table: ti, slot: k }, m: tall ? mat(t.x + ox, TH + 1.4, t.z + oz, 0, 1.6, 2.4, 1.6) : mat(t.x + ox, TH, t.z + oz, 0, w0, 0.85, w0) });
      });
    });

    // Place settings in front of each seat facing a table (per table: the theme's, a full dinner set, or none).
    if (layout.tables.length && layout.chairs.length) {
      layout.chairs.forEach((c, ci) => {
        const ti = owner[ci];
        const want = ti >= 0 ? edits.tables[ti]?.settings : undefined;
        if (want === false || ti < 0) return;
        const dinner = want === true || theme.setting === 'charger';
        const [px, pz] = local(c.x, c.z, c.rot, 0, -1.45);
        if (dinner) {
          (theme.setting === 'charger' ? s.chargers : s.dinnerChargers).push({ m: mat(px, TH, pz, c.rot) });
          s.plates.push({ m: mat(px, TH + 0.03, pz, c.rot) });
          s.napkins.push({ m: mat(px, TH + 0.075, pz, c.rot) });
          s.cutlery.push({ m: mat(px, TH, pz, c.rot) });
          const [gx, gz] = local(c.x, c.z, c.rot, 0.42, -2.0);
          s.goblets.push({ m: mat(gx, TH, gz) });
          const [wx, wz] = local(c.x, c.z, c.rot, 0.68, -1.88);
          s.tumblers.push({ m: mat(wx, TH, wz) });
        } else {
          s.notepads.push({ m: mat(px, TH, pz, c.rot) });
          const [wx, wz] = local(c.x, c.z, c.rot, 0.55, -1.9);
          s.tumblers.push({ m: mat(wx, TH, wz) });
        }
      });
    }
    (edits.placed ?? []).forEach((p, i) => {
      addPiece(p.model, p.x, p.y, p.z, p.rotY, p.size);
      picks.push({ sel: { kind: 'placed', index: i }, m: mat(p.x, p.y, p.z, p.rotY, p.size * 0.7, p.size, p.size * 0.7) });
    });
    layout.chairs.forEach((c, ci) => {
      // The chair's own footprint, nudged back from the table so a click on the table edge picks the table.
      const [bx, bz] = local(c.x, c.z, c.rot, 0, 0.15);
      picks.push({ sel: { kind: 'chair', index: ci }, m: mat(bx, 0, bz, c.rot, 1.45, 3.3, 1.3) });
    });

    return {
      f,
      chairs,
      customChairs: [...customChairs.values()],
      customTables: [...customTables.values()],
      pieces: [...pieces.values()],
      clothGroups: [...clothGroups.values()],
      bare,
      runners,
      s,
      picks,
    };
  }, [layout, theme, edits]);

  // Ring round whatever is selected.
  const ring = useMemo(() => {
    if (!selection) return null;
    if (selection.kind === 'chair') {
      const c = layout.chairs[selection.index];
      return c ? { x: c.x, y: 0.04, z: c.z, r: 1.25 } : null;
    }
    if (selection.kind === 'placed') {
      const p = edits.placed?.[selection.index];
      return p ? { x: p.x, y: p.y + 0.04, z: p.z, r: Math.max(0.6, p.size * 0.45) } : null;
    }
    const t = layout.tables[selection.kind === 'table' ? selection.index : selection.table];
    if (!t || t.kind === 'cocktail') return null;
    if (selection.kind === 'table') return { x: t.x, y: 0.04, z: t.z, r: (t.kind === 'round' ? t.r : Math.max(t.w, t.d) / 2) + 0.5 };
    const te = edits.tables[selection.table];
    const n = te?.bouquets ? te.bouquets.length : defaultBouquetCount(layout, selection.table, theme);
    const round = t.kind === 'round';
    const [ox, oz] = bouquetSlots(n, round ? 'round' : 'rect', round ? t.r : t.w, round ? t.r : t.d)[selection.slot] ?? [0, 0];
    return { x: t.x + ox, y: TH + 0.02, z: t.z + oz, r: n > 1 ? 0.75 : 1.05 };
  }, [selection, layout, edits.tables, edits.placed, theme]);

  const { s } = built;
  const type = theme.chair.type;
  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (!onPick || e.instanceId == null || e.delta > 6) return;
    e.stopPropagation();
    pickGuard.t = performance.now();
    const sel = built.picks[e.instanceId].sel;
    if (onPlace && sel) {
      // Placing: on a table (or its bouquet) the piece stands on the top; elsewhere on the floor.
      const onTable = sel.kind === 'table' || sel.kind === 'bouquet';
      onPlace({ x: e.point.x, y: onTable ? TH : 0, z: e.point.z });
      return;
    }
    onPick(sel);
  };
  const placeOnFloor = (e: ThreeEvent<MouseEvent>) => {
    if (!onPlace || e.delta > 6) return;
    e.stopPropagation();
    pickGuard.t = performance.now();
    onPlace({ x: e.point.x, y: 0, z: e.point.z });
  };
  return (
    <group>
      {type === 'cover' && (
        <>
          <Instances items={built.chairs} geometry={g.cover} material={m.cover} />
          {theme.chair.sash && <Instances items={built.chairs} geometry={g.sash} material={m.sash} />}
        </>
      )}
      {type !== 'cover' && (
        <>
          <Instances items={built.chairs} geometry={type === 'chiavari' ? g.chiavari : g.crossback} material={m.frame} />
          <Instances items={built.chairs} geometry={g.cushion} material={m.cushion} />
        </>
      )}
      {built.customChairs.map((c) => (
        <CustomInstances key={`cc-${c.model.url}-${c.model.rotY}`} model={c.model} items={c.items} fit="chair" />
      ))}
      {built.customTables.map((c) => (
        <CustomInstances key={`ct-${c.model.url}-${c.model.rotY}`} model={c.model} items={c.items} fit="table" />
      ))}
      {built.pieces.map((c) => (
        <CustomInstances key={`pc-${c.model.url}-${c.model.rotY}`} model={c.model} items={c.items} fit="unit" />
      ))}
      {built.clothGroups.map((grp) => (
        <Instances key={`cl-${grp.color}-${grp.geo.uuid}`} items={grp.items} geometry={grp.geo} material={clothMats.get(grp.color) ?? m.linen} />
      ))}
      <Instances items={built.bare.roundTops} geometry={g.bareRoundTop} material={m.oak} />
      <Instances items={built.bare.pedestals} geometry={g.pedestal} material={m.oak} />
      <Instances items={built.bare.rectTops} geometry={g.bareRectTop} material={m.oak} />
      <Instances items={built.bare.legs} geometry={g.leg} material={m.oak} />
      {built.runners.map((rn, i) => (
        <mesh key={`run${i}`} geometry={rn.geo} position={[rn.x, 0, rn.z]} rotation={[0, rn.ry, 0]} material={m.runner} />
      ))}
      <Instances items={s.cocktails} geometry={g.cocktail} material={m.linen} />
      <Instances items={s.chargers} geometry={g.charger} material={m.charger} />
      <Instances items={s.dinnerChargers} geometry={g.charger} material={m.dinnerCharger} />
      <Instances items={s.plates} geometry={g.plate} material={m.ceramic} />
      <Instances items={s.napkins} geometry={g.napkin} material={m.napkin} />
      <Instances items={s.cutlery} geometry={g.cutlery} material={m.silver} />
      <Instances items={s.goblets} geometry={g.goblet} material={m.glass} />
      <Instances items={s.tumblers} geometry={g.tumbler} material={m.glass} />
      <Instances items={s.notepads} geometry={g.notepad} material={m.paper} />
      <Instances items={s.holders} geometry={g.holder} material={m.brass} />
      <Instances items={s.tapers} geometry={g.taper} material={m.wax} />
      <Instances items={s.votives} geometry={g.votive} material={m.glass} />
      <Instances items={s.urlis} geometry={g.urli} material={m.brass} />
      <Instances items={s.flames} geometry={g.flame} material={m.flame} />
      <Flowers f={built.f} theme={theme} />
      {onPick && <PickTargets spots={built.picks} onClick={pick} />}
      {onPlace && (
        // While placing: the whole floor takes the click.
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} onClick={placeOnFloor} material={pickMaterial} userData={{ noShadow: true }}>
          <planeGeometry args={[400, 400]} />
        </mesh>
      )}
      {onPick && ring && <mesh geometry={ringGeo} material={ringMat} position={[ring.x, ring.y, ring.z]} scale={[ring.r, 1, ring.r]} userData={{ noShadow: true }} renderOrder={2} />}
    </group>
  );
}

/** Invisible hit targets: chairs and tables as boxes / cylinders, bouquets as balls. */
function PickTargets({ spots, onClick }: { spots: PickSpot[]; onClick: (e: ThreeEvent<MouseEvent>) => void }) {
  // One instanced mesh per shape would split the index space; a single box mesh keeps
  // instanceId = index into spots (a box is a fine target for all three).
  const items = useMemo(() => spots.map((p) => ({ m: p.m })), [spots]);
  return (
    <group onClick={onClick} userData={{ noShadow: true }}>
      <PickMesh items={items} />
    </group>
  );
}

function PickMesh({ items }: { items: Item[] }) {
  return <Instances items={items} geometry={pickBox} material={pickMaterial} />;
}
