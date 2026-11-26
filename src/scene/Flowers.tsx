// Flower arrangements built from petal-modelled blooms (roses, peonies, floret
// clusters) and leaves, shared by table centrepieces and room decor.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { foliage, glass, petals } from './materials';
import { clusterGeometry, leafGeometry, peonyGeometry, roseGeometry, tumblerGeometry } from './models';
import type { Theme } from './themes';

export interface Item {
  m: THREE.Matrix4;
  color?: string;
}

const tmp = new THREE.Object3D();
export function mat(x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  tmp.position.set(x, y, z);
  tmp.rotation.set(0, ry, 0);
  tmp.scale.set(sx, sy, sz);
  tmp.updateMatrix();
  return tmp.matrix.clone();
}

const UP = new THREE.Vector3(0, 1, 0);
/** Matrix that points local +y along `dir`, spun by `spin` about it. */
export function matDir(x: number, y: number, z: number, dir: THREE.Vector3, spin: number, s: number): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
}

export function Instances({ items, geometry, material }: { items: Item[]; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const c = new THREE.Color();
    items.forEach((it, i) => {
      im.setMatrixAt(i, it.m);
      if (it.color) im.setColorAt(i, c.set(it.color));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return <instancedMesh key={`${items.length}-${material.uuid}-${geometry.uuid}`} ref={ref} args={[geometry, material, items.length]} />;
}

export interface FlowerItems {
  roses: Item[];
  peonies: Item[];
  clusters: Item[];
  leaves: Item[];
  vases: Item[];
}
export const newFlowers = (): FlowerItems => ({ roses: [], peonies: [], clusters: [], leaves: [], vases: [] });

export type Rnd = () => number;
export function seeded(seed: number): Rnd {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function addBloom(f: FlowerItems, theme: Theme, r: Rnd, x: number, y: number, z: number, dir: THREE.Vector3, scale: number, i: number) {
  const pick = r();
  const color = theme.flowers[Math.floor(r() * theme.flowers.length) % theme.flowers.length] ?? theme.flowers[i % theme.flowers.length];
  const spin = r() * Math.PI * 2;
  // Bloom geometry is ~1.2 units across: a 0.35 scale gives a ~5 inch garden rose.
  if (pick < 0.42) f.roses.push({ m: matDir(x, y, z, dir, spin, scale * (0.32 + r() * 0.1)), color });
  else if (pick < 0.68) f.peonies.push({ m: matDir(x, y, z, dir, spin, scale * (0.38 + r() * 0.12)), color });
  else f.clusters.push({ m: matDir(x, y, z, dir, spin, scale * (0.36 + r() * 0.1)), color });
}

/**
 * Low garden arrangement: an elongated mound of blooms with leaves spilling
 * over the edges (the look in the reference wedding photo).
 */
export function gardenMound(f: FlowerItems, theme: Theme, r: Rnd, cx: number, y0: number, cz: number, o: { L: number; W: number; H: number; n: number; alongZ?: boolean; scale?: number }) {
  const scale = o.scale ?? 1;
  for (let i = 0; i < o.n; i++) {
    const a = r() * Math.PI * 2;
    const rad = Math.sqrt(r());
    let u = Math.cos(a) * rad * (o.L / 2);
    let v = Math.sin(a) * rad * (o.W / 2);
    const y = y0 + o.H * (1 - rad * rad * 0.8) + r() * 0.06;
    const dir = new THREE.Vector3((u / (o.L / 2)) * 0.9, 1.1 - rad * 0.4, (v / (o.W / 2)) * 0.9);
    if (o.alongZ) {
      [u, v] = [v, u];
      dir.set(dir.z, dir.y, dir.x);
    }
    addBloom(f, theme, r, cx + u, y, cz + v, dir, scale, i);
  }
  const leaves = Math.round(o.n * 0.7);
  for (let i = 0; i < leaves; i++) {
    const a = r() * Math.PI * 2;
    const rad = 0.65 + r() * 0.45;
    let u = Math.cos(a) * rad * (o.L / 2);
    let v = Math.sin(a) * rad * (o.W / 2);
    const dir = new THREE.Vector3(Math.cos(a), 0.25 + r() * 0.5, Math.sin(a));
    if (o.alongZ) {
      [u, v] = [v, u];
      dir.set(dir.z, dir.y, dir.x);
    }
    f.leaves.push({ m: matDir(cx + u * 0.7, y0 + 0.04 + r() * o.H * 0.4, cz + v * 0.7, dir, r() * 6, scale * (0.42 + r() * 0.25)) });
  }
}

/** A ball of blooms (tall centrepieces, floral stands). */
export function bloomSphere(f: FlowerItems, theme: Theme, r: Rnd, cx: number, cy: number, cz: number, R: number) {
  const n = Math.round(18 + R * 26);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const phi = Math.acos(1 - 2 * k * 0.85); // leave the underside open
    const th = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
    addBloom(f, theme, r, cx + dir.x * R, cy + dir.y * R * 0.85, cz + dir.z * R, dir, 0.9 + R * 0.6, i);
  }
  for (let i = 0; i < Math.round(n * 0.45); i++) {
    const a = r() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), -0.2 - r() * 0.6, Math.sin(a));
    f.leaves.push({ m: matDir(cx + Math.cos(a) * R * 0.75, cy - R * 0.45, cz + Math.sin(a) * R * 0.75, dir, r() * 6, 0.45 + r() * 0.25) });
  }
}

export function useFlowerAssets(theme: Theme) {
  const geo = useMemo(() => ({ rose: roseGeometry(), peony: peonyGeometry(), cluster: clusterGeometry(), leaf: leafGeometry(), vase: tumblerGeometry() }), []);
  const mats = useMemo(() => ({ petals: petals(), leaf: foliage(theme.foliage), glass: glass() }), [theme.foliage]);
  return { geo, mats };
}

export function Flowers({ f, theme }: { f: FlowerItems; theme: Theme }) {
  const { geo, mats } = useFlowerAssets(theme);
  return (
    <group>
      <Instances items={f.roses} geometry={geo.rose} material={mats.petals} />
      <Instances items={f.peonies} geometry={geo.peony} material={mats.petals} />
      <Instances items={f.clusters} geometry={geo.cluster} material={mats.petals} />
      <Instances items={f.leaves} geometry={geo.leaf} material={mats.leaf} />
      <Instances items={f.vases} geometry={geo.vase} material={mats.glass} />
    </group>
  );
}
