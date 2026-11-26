// Room-level decor driven by the theme: stage-edge garland, floral stands,
// aisle runner with aisle posies, and wall uplighting. Aisle decor follows
// the rows actually laid out, so it scales with the guest count.
import { useMemo } from 'react';
import * as THREE from 'three';
import { RISER, STAGE } from '../layout/layout';
import type { Layout } from '../layout/layout';
import { bloomSphere, Flowers, gardenMound, Instances, Item, mat, newFlowers, seeded } from './Flowers';
import { fabric, metal } from './materials';
import { uplightTexture } from './textures';
import type { Theme } from './themes';

export function Decor({ layout, theme, photo = false }: { layout: Layout; theme: Theme; photo?: boolean }) {
  const geo = useMemo(
    () => ({
      cyl: new THREE.CylinderGeometry(1, 1, 1, 20).translate(0, 0.5, 0),
      plinth: new THREE.CylinderGeometry(1, 1.15, 1, 24).translate(0, 0.5, 0),
      runner: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      can: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      wash: new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    }),
    [],
  );
  const mats = useMemo(
    () => ({
      plinth: new THREE.MeshPhysicalMaterial({ color: '#f5f1ea', roughness: 0.35, clearcoat: 0.4 }),
      pole: metal('#c49a45', 0.3),
      aisle: fabric(theme.aisle && theme.aisle !== 'none' ? theme.aisle : '#fff', { repeat: 30, rough: 0.95, side: THREE.FrontSide }),
      can: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.5 }),
      wash: new THREE.MeshBasicMaterial({
        map: uplightTexture(),
        color: theme.uplight ?? '#ffffff',
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    }),
    [theme.aisle, theme.uplight],
  );

  const items = useMemo(() => {
    const r = seeded(11);
    const { width: W, depth: D, stage } = layout;
    const back = -D / 2;
    const f = newFlowers();
    const plinths: Item[] = [];
    const poles: Item[] = [];
    const runners: Item[] = [];
    const washes: Item[] = [];
    const cans: Item[] = [];
    const uplights: { x: number; z: number; ry: number }[] = [];
    const screenW = W > 60 ? 18 : 15;

    const stand = (x: number, y: number, z: number, h: number, R: number) => {
      plinths.push({ m: mat(x, y, z, 0, 0.42, h, 0.42) });
      bloomSphere(f, theme, r, x, y + h + R * 0.6, z, R);
    };

    if (theme.stageFlorals) {
      if (stage.stage) {
        // Garland of blooms along the stage front edge.
        const zf = back + STAGE.wallGap + STAGE.d + 0.15;
        for (let x = -STAGE.w / 2 + 0.6; x <= STAGE.w / 2 - 0.6; x += 1.15)
          gardenMound(f, theme, r, x, STAGE.h - 0.3, zf, { L: 1.4, W: 0.5, H: 0.25, n: 7, scale: 0.9 });
        for (const sd of [-1, 1]) {
          stand(sd * (STAGE.w / 2 - 1), STAGE.h, back + STAGE.wallGap + STAGE.d - 1, 2.6, 1.0);
          stand(sd * (RISER.w / 2 + 1.2), 0, back + RISER.wallGap + 1.5, 3.4, 1.15);
        }
      } else if (stage.screen) {
        for (const sd of [-1, 1]) stand(sd * (screenW / 2 + 2.5), 0, back + 3, 3.4, 1.15);
      }
      if (stage.bar) for (const x of [-9, 0, 9]) gardenMound(f, theme, r, x, 3.6, back + 4, { L: 2.2, W: 1, H: 0.6, n: 16 });
    }

    if (theme.aisle) {
      for (const a of layout.aisles) {
        const len = a.z1 - a.z0;
        // aisle 'none': flower stands along the aisle but no runner on the carpet
        if (theme.aisle !== 'none') runners.push({ m: mat(a.x, 0.06, (a.z0 + a.z1) / 2, 0, a.w * 0.62, 0.012, len) });
        if (theme.stageFlorals)
          for (let z = a.z0 + 2; z <= a.z1; z += 6.4)
            for (const sd of [-1, 1]) {
              const x = a.x + sd * (a.w / 2 - 0.35);
              poles.push({ m: mat(x, 0, z, 0, 0.04, 2.8, 0.04) });
              bloomSphere(f, theme, r, x, 3.15, z, 0.36);
            }
      }
    }

    if (theme.uplight) {
      const drapeHalf = Math.min(W - 6, screenW + 14) / 2;
      const along = (len: number) => {
        const n = Math.max(2, Math.round(len / 10));
        return [...Array(n).keys()].map((i) => -len / 2 + (len * (i + 0.5)) / n);
      };
      const put = (x: number, z: number, ry: number) => {
        washes.push({ m: mat(x, 0.05, z, ry, 4.5, 11.5, 1) });
        cans.push({ m: mat(x + Math.sin(ry) * 0.5, 0, z + Math.cos(ry) * 0.5, ry, 0.5, 0.4, 0.4) });
        uplights.push({ x: x + Math.sin(ry) * 0.5, z: z + Math.cos(ry) * 0.5, ry });
      };
      for (const x of along(W)) {
        if (!(stage.screen && Math.abs(x) < drapeHalf)) put(x, back + 0.8, 0);
        put(x, D / 2 - 0.8, Math.PI);
      }
      for (const z of along(D)) {
        put(-W / 2 + 0.8, z, Math.PI / 2);
        put(W / 2 - 0.8, z, -Math.PI / 2);
      }
    }
    return { f, plinths, poles, runners, washes, cans, uplights };
  }, [layout, theme]);

  return (
    <group>
      <Flowers f={items.f} theme={theme} />
      <Instances items={items.plinths} geometry={geo.plinth} material={mats.plinth} />
      <Instances items={items.poles} geometry={geo.cyl} material={mats.pole} />
      <Instances items={items.runners} geometry={geo.runner} material={mats.aisle} />
      <Instances items={items.cans} geometry={geo.can} material={mats.can} />
      {/* Real-time: soft additive light pools. Photo mode: real spot lights aimed up the wall. */}
      {!photo && <Instances items={items.washes} geometry={geo.wash} material={mats.wash} />}
      {photo &&
        theme.uplight &&
        items.uplights.map((u, i) => <Uplight key={i} x={u.x} z={u.z} ry={u.ry} color={theme.uplight!} />)}
    </group>
  );
}

function Uplight({ x, z, ry, color }: { x: number; z: number; ry: number; color: string }) {
  const light = useMemo(() => {
    const l = new THREE.SpotLight(color, 60, 18, 0.5, 0.8, 1.5);
    l.position.set(x, 0.4, z);
    // aim up the wall behind the fixture
    l.target.position.set(x - Math.sin(ry) * 0.7, 9, z - Math.cos(ry) * 0.7);
    return l;
  }, [x, z, ry, color]);
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  );
}
