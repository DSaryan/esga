// Stage decoration on a real hall's stage deck (the HDRI venues): a pleated
// backdrop in the theme's colour framed by floral swags, a flower garland
// along the deck's front edge and tall floral stands either side. Marigold
// themes get the classic genda ladi: strings of marigolds hanging across the
// backdrop. Corporate themes keep it simple: front garland and stands only.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { bloomSphere, Flowers, gardenMound, Instances, type Item, mat, newFlowers, seeded } from './Flowers';
import { satin } from './materials';
import { marigoldBallGeometry, pleatedDrape } from './models';
import type { Theme } from './themes';

export interface StageSpec {
  x: number;
  front: number;
  back: number;
  w: number;
  h: number;
}

const BACKDROP_H = 11;

export function StageDecor({ stage, theme }: { stage: StageSpec; theme: Theme }) {
  const festive = theme.centrepiece === 'marigold';
  const backdrop = theme.category !== 'corporate';
  const W = Math.min(stage.w - 6, 26);
  const zBack = stage.back + 0.9;
  // Backdrop colour: the theme's drape unless it is the hotel's black stage drape.
  const cloth = festive ? '#f0a020' : theme.drape.toLowerCase() !== '#18181a' ? theme.drape : '#f3ece0';

  const geo = useMemo(
    () => ({
      drape: pleatedDrape(W, BACKDROP_H),
      ball: marigoldBallGeometry(),
      plinth: new THREE.CylinderGeometry(1, 1.15, 1, 24).translate(0, 0.5, 0),
    }),
    [W],
  );
  const mats = useMemo(
    () => ({
      drape: satin(cloth),
      plinth: new THREE.MeshPhysicalMaterial({ color: '#f5f2ec', roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.12 }),
      ball: new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.7, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffe2a8') }),
    }),
    [cloth],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  const items = useMemo(() => {
    const r = seeded(23);
    const f = newFlowers();
    const plinths: Item[] = [];
    const balls: Item[] = [];
    const top = stage.h;
    const x0 = stage.x;

    // Garland along the front edge of the deck.
    for (let x = x0 - stage.w / 2 + 0.8; x <= x0 + stage.w / 2 - 0.8; x += 0.9)
      gardenMound(f, theme, r, x, top - 0.3, stage.front - 0.4, { L: 1.4, W: 0.8, H: 0.4, n: 11, scale: 1.61 });

    // Tall floral stands: two on the floor in front of the stage corners, two on the deck by the backdrop.
    const stand = (x: number, y: number, z: number, h: number, R: number) => {
      plinths.push({ m: mat(x, y, z, 0, 0.45, h, 0.45) });
      bloomSphere(f, theme, r, x, y + h + R * 0.6, z, R);
    };
    for (const sd of [-1, 1]) {
      stand(x0 + sd * (stage.w / 2 - 1.2), 0, stage.front + 1.6, 3.6, 1.15);
      if (backdrop) stand(x0 + sd * (W / 2 + 1.4), top, zBack + 0.6, 2.6, 1.0);
    }

    if (backdrop) {
      const yTop = top + BACKDROP_H;
      // Flowers along the top of the backdrop and down both sides.
      for (let x = x0 - W / 2; x <= x0 + W / 2; x += 0.85)
        gardenMound(f, theme, r, x, yTop - 0.4, zBack + 0.3, { L: 1.3, W: 0.8, H: 0.45, n: 11, scale: 1.68 });
      for (const sd of [-1, 1])
        for (let y = top + 0.6; y < yTop - 0.6; y += 0.7)
          gardenMound(f, theme, r, x0 + sd * (W / 2), y, zBack + 0.3, { L: 0.8, W: 0.7, H: 0.4, n: 8, scale: 1.61 });
      // Three floral swags hanging from the top edge.
      const swags = 3;
      for (let k = 0; k < swags; k++) {
        const a = x0 - W / 2 + (W / swags) * k;
        const b = a + W / swags;
        const sag = 2.2;
        for (let t = 0.03; t < 1; t += 0.035) {
          const x = a + (b - a) * t;
          const y = yTop - 0.5 - sag * 4 * t * (1 - t);
          gardenMound(f, theme, r, x, y, zBack + 0.4, { L: 0.7, W: 0.7, H: 0.35, n: 6, scale: 1.54 });
        }
      }
      if (festive) {
        // Genda ladi: marigold strings across the backdrop, longest in the middle.
        const strands = Math.round(W / 0.9);
        for (let s = 0; s <= strands; s++) {
          const x = x0 - W / 2 + (W * s) / strands;
          const u = Math.abs((x - x0) / (W / 2));
          const len = BACKDROP_H * (0.55 + 0.35 * (1 - u * u));
          for (let y = yTop - 0.4; y > yTop - len; y -= 0.36) {
            const c = theme.flowers[(s + Math.round(y * 3)) % theme.flowers.length];
            balls.push({ m: mat(x + Math.sin(y * 1.3 + s) * 0.03, y, zBack + 0.45, r() * 6, 0.4, 0.4, 0.4), color: c });
          }
        }
      }
    }
    return { f, plinths, balls };
  }, [stage, theme, W, backdrop, festive, zBack]);

  return (
    <group>
      {backdrop && <mesh geometry={geo.drape} material={mats.drape} position={[stage.x, stage.h, zBack]} />}
      <Flowers f={items.f} theme={theme} />
      <Instances items={items.plinths} geometry={geo.plinth} material={mats.plinth} />
      <Instances items={items.balls} geometry={geo.ball} material={mats.ball} />
    </group>
  );
}
