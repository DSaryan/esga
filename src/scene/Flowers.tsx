// Flower arrangements built from petal-modelled blooms (roses, peonies, floret
// clusters) and leaves, shared by table centrepieces and room decor.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { INVERSE_ACES } from './HdriHall';
import { foliage, glass, petals } from './materials';
import { clusterGeometry, leafGeometry, marigoldGeometry, peonyGeometry, roseGeometry, tumblerGeometry } from './models';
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
  marigolds: Item[];
}
export const newFlowers = (): FlowerItems => ({ roses: [], peonies: [], clusters: [], leaves: [], vases: [], marigolds: [] });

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
  // Marigold themes: genda heads instead of roses.
  if (theme.centrepiece === 'marigold') {
    const color = theme.flowers[Math.floor(r() * theme.flowers.length) % theme.flowers.length];
    f.marigolds.push({ m: matDir(x, y, z, dir, r() * 6.28, scale * (0.55 + r() * 0.1)), color });
    return;
  }
  const color = theme.flowers[Math.floor(r() * theme.flowers.length) % theme.flowers.length] ?? theme.flowers[i % theme.flowers.length];
  const spin = r() * Math.PI * 2;
  // Bloom geometry is ~1.2 units across: a 0.35 scale gives a ~5 inch rose.
  // Mostly full roses, like a florist's arrangement; a few peonies and sprays for texture.
  if (pick < 0.86) f.roses.push({ m: matDir(x, y, z, dir, spin, scale * (0.3 + r() * 0.06)), color });
  else if (pick < 0.95) f.peonies.push({ m: matDir(x, y, z, dir, spin, scale * (0.36 + r() * 0.1)), color });
  else f.clusters.push({ m: matDir(x, y, z, dir, spin, scale * (0.34 + r() * 0.08)), color });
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
  // Fewer, separate heads with dark leaves showing between them (a florist's ball, not a solid dome).
  const n = Math.round(16 + R * 22);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const phi = Math.acos(1 - 2 * k * 0.85); // leave the underside open
    const th = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
    addBloom(f, theme, r, cx + dir.x * R, cy + dir.y * R * 0.85, cz + dir.z * R, dir, 0.9 + R * 0.6, i);
  }
  // Leaves tucked between the heads.
  for (let i = 0; i < Math.round(n * 0.6); i++) {
    const a = r() * Math.PI * 2;
    const el = 0.75 + r() * 0.75; // between the heads round the sides, not sticking out of the top
    const d = new THREE.Vector3(Math.cos(a) * Math.sin(el), Math.cos(el), Math.sin(a) * Math.sin(el));
    f.leaves.push({ m: matDir(cx + d.x * R * 0.8, cy + d.y * R * 0.7, cz + d.z * R * 0.8, d, r() * 6, 0.4 + r() * 0.15) });
  }
  for (let i = 0; i < Math.round(n * 0.45); i++) {
    const a = r() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), -0.2 - r() * 0.6, Math.sin(a));
    f.leaves.push({ m: matDir(cx + Math.cos(a) * R * 0.75, cy - R * 0.45, cz + Math.sin(a) * R * 0.75, dir, r() * 6, 0.45 + r() * 0.25) });
  }
}

// ---------------------------------------------------------------- photo flower heads
// Real flower photos (public/tex/flowers.png, built by scripts/flower_atlas.py):
// 4 roses then 3 marigolds, grey so the theme colour tints them. Each head is a
// card that turns to the camera, foreshortened along the direction the bloom
// faces, spun at random, and shaded by where it points (tops brighter, heads
// turned away darker). The shader undoes ACES so the photos keep their look.
const ATLAS_CELLS = 7;
export const ROSE_CELLS: [number, number] = [0, 4];
export const MARIGOLD_CELLS: [number, number] = [4, 3];

const cardVertex = /* glsl */ `
  uniform float cellOffset;
  uniform float cellCount;
  uniform float cells;
  uniform float size;
  uniform float minSquash;
  varying vec2 vUv;
  varying vec3 vTint;
  varying float vShade;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec3 axis = mat3(m) * vec3(0.0, 1.0, 0.0);
    float s = length(axis);
    vec3 dirW = axis / s;
    vec4 cv = viewMatrix * (m * vec4(0.0, 0.0, 0.0, 1.0));
    vec3 dv = normalize(mat3(viewMatrix) * dirW);
    float facing = dv.z;
    vec2 a = length(dv.xy) > 1e-3 ? normalize(dv.xy) : vec2(0.0, 1.0);
    vec2 b = vec2(-a.y, a.x);
    float id = float(gl_InstanceID);
    float rnd = fract(sin(id * 12.9898 + 4.1) * 43758.5453);
    float ang = rnd * 6.2831853;
    vec2 p = position.xy * size * s;
    vec2 pr = vec2(cos(ang) * p.x - sin(ang) * p.y, sin(ang) * p.x + cos(ang) * p.y);
    cv.xy += b * pr.x + a * pr.y * max(minSquash, abs(facing));
    gl_Position = projectionMatrix * cv;
    float cell = cellOffset + floor(fract(rnd * 7.31) * cellCount);
    vUv = vec2((uv.x + cell) / cells, uv.y);
    #ifdef USE_INSTANCING_COLOR
      vTint = instanceColor;
    #else
      vTint = vec3(1.0);
    #endif
    vShade = (0.74 + 0.26 * clamp(dirW.y * 0.5 + 0.5, 0.0, 1.0)) * mix(0.8, 1.0, clamp(facing, 0.0, 1.0));
  }
`;
const cardFragment = /* glsl */ `
  uniform sampler2D atlas;
  uniform float exposure;
  varying vec2 vUv;
  varying vec3 vTint;
  varying float vShade;
  ${INVERSE_ACES}
  void main() {
    vec4 t = texture2D(atlas, vUv);
    if (t.a < 0.5) discard;
    // Pale flowers (white, ivory, blush) read grey if the photo's mid-tones are simply
    // multiplied: lift them for light tints; deep colours keep the photo's full contrast.
    float light = dot(vTint, vec3(0.2126, 0.7152, 0.0722));
    vec3 petal = pow(t.rgb, vec3(mix(1.0, 0.55, smoothstep(0.25, 0.9, light))));
    gl_FragColor = vec4(inverseACES(petal * vTint * vShade), 1.0);
  }
`;

let atlasTex: THREE.Texture | null = null;
function flowerAtlas() {
  if (!atlasTex) {
    atlasTex = new THREE.TextureLoader().load('/tex/flowers.png');
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    atlasTex.anisotropy = 8;
  }
  return atlasTex;
}

/**
 * Material for photo flower heads: cells [offset, count] of the atlas; card side = size × instance
 * scale; minSquash = how flat a head may look side-on (roses are cups, marigolds round pompoms).
 */
export function flowerCards([offset, count]: [number, number], size: number, minSquash: number) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: flowerAtlas() },
      cells: { value: ATLAS_CELLS },
      cellOffset: { value: offset },
      cellCount: { value: count },
      size: { value: size },
      minSquash: { value: minSquash },
      exposure: { value: 1 },
    },
    vertexShader: cardVertex,
    fragmentShader: cardFragment,
    side: THREE.DoubleSide,
  });
  m.toneMapped = false;
  m.userData.flowerCard = true;
  return m;
}

const cardQuad = new THREE.PlaneGeometry(1, 1);

/** Photo flower heads, instanced. Photo mode (path tracer) falls back to the 3D bloom `fallback`. */
function FlowerCards({ items, material, fallback }: { items: Item[]; material: THREE.ShaderMaterial; fallback: { geometry: THREE.BufferGeometry; material: THREE.Material } }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const c = new THREE.Color();
    items.forEach((it, i) => {
      im.setMatrixAt(i, it.m);
      im.setColorAt(i, c.set(it.color ?? '#ffffff'));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.userData.fallback = fallback;
    // Match the tone-mapping exposure in use (the HDRI hall and the ballrooms differ).
    im.onBeforeRender = (renderer) => {
      material.uniforms.exposure.value = renderer.toneMappingExposure;
    };
  }, [items, fallback, material]);
  if (!items.length) return null;
  return <instancedMesh key={`${items.length}-${material.uuid}`} ref={ref} args={[cardQuad, material, items.length]} frustumCulled={false} />;
}

export function useFlowerAssets(theme: Theme) {
  const geo = useMemo(() => ({ rose: roseGeometry(), peony: peonyGeometry(), cluster: clusterGeometry(), leaf: leafGeometry(), vase: tumblerGeometry(), marigold: marigoldGeometry() }), []);
  const mats = useMemo(
    () => ({ petals: petals(), leaf: foliage(theme.foliage), glass: glass(), roseCards: flowerCards(ROSE_CELLS, 1.4, 0.42), marigoldCards: flowerCards(MARIGOLD_CELLS, 0.8, 0.85) }),
    [theme.foliage],
  );
  return { geo, mats };
}

export function Flowers({ f, theme }: { f: FlowerItems; theme: Theme }) {
  const { geo, mats } = useFlowerAssets(theme);
  // Roses, peonies and sprays all become photo roses.
  const blooms = useMemo(() => [...f.roses, ...f.peonies, ...f.clusters], [f]);
  const roseFallback = useMemo(() => ({ geometry: geo.rose, material: mats.petals }), [geo, mats]);
  const marigoldFallback = useMemo(() => ({ geometry: geo.marigold, material: mats.petals }), [geo, mats]);
  return (
    <group>
      <FlowerCards items={blooms} material={mats.roseCards} fallback={roseFallback} />
      <FlowerCards items={f.marigolds} material={mats.marigoldCards} fallback={marigoldFallback} />
      <Instances items={f.leaves} geometry={geo.leaf} material={mats.leaf} />
      <Instances items={f.vases} geometry={geo.vase} material={mats.glass} />
    </group>
  );
}
