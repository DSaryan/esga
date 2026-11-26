// Furniture and table decor generated from a Layout and a Theme: draped
// tables, pleated covers / chiavari / cross-back chairs, runners, garden or
// tall florals, taper candles, and full place settings. Everything is placed
// per seat / per table, so decor scales with the guest count.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Layout } from '../layout/layout';
import { bloomSphere, Flowers, gardenMound, Instances, Item, mat, newFlowers, Rnd, seeded } from './Flowers';
import { ceramic, fabric, flame, frameMaterial, glass, metal, wax } from './materials';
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
    }),
    [],
  );
}

function useMaterials(theme: Theme) {
  const m = useMemo(
    () => ({
      cover: fabric(theme.chair.color, { sheen: 0.5, repeat: 4 }),
      sash: fabric(theme.chair.sash ?? '#000', { sheen: 0.9, repeat: 4, rough: 0.55, side: THREE.DoubleSide }),
      frame: frameMaterial(theme.chair.color, theme.chair.type === 'crossback'),
      cushion: fabric(theme.chair.cushion ?? theme.linen, { repeat: 3 }),
      linen: fabric(theme.linen, { repeat: 10 }),
      runner: fabric(theme.runner ?? '#fff', { repeat: 14, sheen: 0.3, rough: 0.9 }),
      napkin: fabric(theme.runner ?? theme.linenTop, { repeat: 3 }),
      charger: metal(theme.charger, 0.3),
      ceramic: ceramic(),
      silver: metal('#d9dadc', 0.18),
      brass: metal('#c49a45', 0.25),
      glass: glass(),
      paper: new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.9 }),
      wax: wax(),
      flame: flame(),
      guest: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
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

export function Furniture({ layout, theme }: { layout: Layout; theme: Theme }) {
  const g = useGeometries();
  const m = useMaterials(theme);

  const built = useMemo(() => {
    const r: Rnd = seeded(7);
    const f = newFlowers();
    const chairs: Item[] = layout.chairs.map((c) => ({ m: mat(c.x, 0, c.z, c.rot) }));
    const rectGroups = new Map<string, { geo: THREE.BufferGeometry; items: Item[] }>();
    const roundGroups = new Map<string, { geo: THREE.BufferGeometry; items: Item[] }>();
    const runners: { geo: THREE.BufferGeometry; x: number; z: number; ry: number }[] = [];
    const s = {
      cocktails: [] as Item[],
      chargers: [] as Item[],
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
    const urli = (x: number, z: number, sc: number) => {
      s.urlis.push({ m: mat(x, TH, z, 0, sc, sc, sc) });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const rr = i === 0 ? 0 : 0.42 * sc;
        f.clusters.push({ m: mat(x + Math.cos(a) * rr, TH + 0.16 * sc, z + Math.sin(a) * rr, a, 0.2 * sc, 0.12 * sc, 0.2 * sc), color: theme.flowers[i % theme.flowers.length] });
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        votive(x + Math.cos(a) * 1.0 * sc, z + Math.sin(a) * 1.0 * sc);
      }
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

    for (const t of layout.tables) {
      if (t.kind === 'rect') {
        const key = `${t.w.toFixed(2)}x${t.d.toFixed(2)}`;
        if (!rectGroups.has(key)) rectGroups.set(key, { geo: rectCloth(t.w, t.d), items: [] });
        rectGroups.get(key)!.items.push({ m: mat(t.x, 0, t.z) });
        const len = Math.max(t.w, t.d);
        if (len >= 8) {
          if (theme.runner) runners.push({ geo: runnerGeometry(len, Math.min(t.w, t.d) * 0.55), x: t.x, z: t.z, ry: t.w > t.d ? 0 : Math.PI / 2 });
          longCentre(t);
        } else if (t.centerpiece) gardenMound(f, theme, r, t.x, TH, t.z, { L: 0.9, W: 0.45, H: 0.25, n: 6, scale: 0.75 });
      } else if (t.kind === 'round') {
        const key = t.r.toFixed(2);
        if (!roundGroups.has(key)) roundGroups.set(key, { geo: roundCloth(t.r), items: [] });
        roundGroups.get(key)!.items.push({ m: mat(t.x, 0, t.z) });
        if (t.centerpiece) roundCentre(t.x, t.z, t.r);
      } else {
        s.cocktails.push({ m: mat(t.x, 0, t.z, 0, t.r / 1.05, 1, t.r / 1.05) });
        gardenMound(f, theme, r, t.x, 3.62, t.z, { L: 0.6, W: 0.6, H: 0.22, n: 5, scale: 0.7 });
        votive(t.x + 0.45, t.z, 3.62);
      }
    }

    // Place settings in front of each seat facing a table.
    if (layout.tables.length && layout.chairs.length) {
      for (const c of layout.chairs) {
        const [px, pz] = local(c.x, c.z, c.rot, 0, -1.45);
        if (theme.setting === 'charger') {
          s.chargers.push({ m: mat(px, TH, pz, c.rot) });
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
      }
    }

    const bodies: Item[] = [];
    const heads: Item[] = [];
    layout.standing.forEach((p, i) => {
      const h = 0.92 + ((i * 7) % 5) * 0.03;
      const tone = GUEST_TONES[(i * 3) % GUEST_TONES.length];
      bodies.push({ m: mat(p.x, 0, p.z, p.rot, 1, h, 0.62), color: tone });
      heads.push({ m: mat(p.x, 4.96 * h + 0.36, p.z, 0, 0.34, 0.4, 0.36), color: tone });
    });
    return { f, chairs, rectGroups: [...rectGroups.values()], roundGroups: [...roundGroups.values()], runners, s, bodies, heads };
  }, [layout, theme]);

  const { s } = built;
  const type = theme.chair.type;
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
      {built.rectGroups.map((grp, i) => (
        <Instances key={`r${i}`} items={grp.items} geometry={grp.geo} material={m.linen} />
      ))}
      {built.roundGroups.map((grp, i) => (
        <Instances key={`c${i}`} items={grp.items} geometry={grp.geo} material={m.linen} />
      ))}
      {built.runners.map((rn, i) => (
        <mesh key={`run${i}`} geometry={rn.geo} position={[rn.x, 0, rn.z]} rotation={[0, rn.ry, 0]} material={m.runner} />
      ))}
      <Instances items={s.cocktails} geometry={g.cocktail} material={m.linen} />
      <Instances items={s.chargers} geometry={g.charger} material={m.charger} />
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
      {/* Standing-guest figures are not drawn: grey mannequins read as unreal.
          Reception shows the tables and bar; the guest count is in the caption. */}
    </group>
  );
}
