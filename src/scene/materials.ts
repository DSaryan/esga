// Physically based materials with procedural detail maps: woven fabric normal
// map with sheen for linen and cushions, wood grain for cross-back chairs,
// real glass (transmission), polished metals, ceramic and candle wax.
import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

let weaveNormal: THREE.Texture | null = null;
/** Plain-weave fabric normal map (tile = ~2 inches). */
export function fabricNormal(): THREE.Texture {
  if (weaveNormal) return weaveNormal;
  const S = 256;
  const [c, g] = canvas(S, S);
  const img = g.createImageData(S, S);
  const threads = 32;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * threads;
      const v = (y / S) * threads;
      const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
      // height of warp vs weft thread at this texel
      const hu = Math.sin((u % 1) * Math.PI);
      const hv = Math.sin((v % 1) * Math.PI);
      const dx = over ? Math.cos((u % 1) * Math.PI) * 0.6 : 0.15 * Math.cos((v % 1) * Math.PI * 2);
      const dy = over ? 0.15 * Math.cos((u % 1) * Math.PI * 2) : Math.cos((v % 1) * Math.PI) * 0.6;
      const noise = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const n = new THREE.Vector3(-dx + noise * 0.05, -dy, 1.4 + (over ? hu : hv) * 0.2).normalize();
      const i = (y * S + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.anisotropy = 8;
  weaveNormal = t;
  return t;
}

const woodCache = new Map<string, THREE.Texture>();
/** Wood grain tinted to the given colour. */
export function woodTexture(color: string): THREE.Texture {
  if (woodCache.has(color)) return woodCache.get(color)!;
  const [c, g] = canvas(256, 512);
  const base = new THREE.Color(color);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, 256, 512);
  let s = 9;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = r() * 256;
    const dark = base.clone().multiplyScalar(0.72 + r() * 0.15);
    g.strokeStyle = `#${dark.getHexString()}`;
    g.globalAlpha = 0.35 + r() * 0.3;
    g.lineWidth = 0.6 + r() * 2;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 16) g.lineTo(x + Math.sin(y * 0.02 + i) * 3 + (r() - 0.5) * 1.5, y);
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 2);
  woodCache.set(color, t);
  return t;
}

// ---------------------------------------------------------------- scanned fabrics & wood
// Real material scans (Poly Haven, CC0) turned into colour-neutral maps in
// public/tex: a linear "detail" map (mean 0.8) that the theme colour tints, plus
// the scan's own normal and roughness maps. So every theme gets real weave,
// velvet pile, satin grain and oak figure in its own colours.
export type Scan = 'satin' | 'velvet' | 'linen' | 'stretch' | 'cotton' | 'oak';
const SCAN_ROUGH: Record<Scan, number> = { satin: 0.5, velvet: 0.73, linen: 0.66, stretch: 0.89, cotton: 0.81, oak: 0.53 };
const scanCache = new Map<string, THREE.Texture>();
const loader = new THREE.TextureLoader();
/** A repeating texture from public/, cached by path and repeat. */
export function fileTex(url: string, repeat: number, srgb: boolean) {
  const key = `${url}/${repeat}`;
  let t = scanCache.get(key);
  if (!t) {
    t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    scanCache.set(key, t);
  }
  return t;
}
function scanMap(name: Scan, kind: 'detail' | 'normal' | 'rough', repeat: number) {
  const key = `${name}/${kind}/${repeat}`;
  let t = scanCache.get(key);
  if (!t) {
    t = loader.load(`/tex/${name}_${kind}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace; // detail is stored linear
    scanCache.set(key, t);
  }
  return t;
}

/** A physically based material from a scan, tinted to the theme colour. */
export function scanned(name: Scan, color: string, opts: { repeat?: number; rough?: number; sheen?: number; sheenRough?: number; normal?: number; side?: THREE.Side; clearcoat?: number; aniso?: number } = {}) {
  const r = opts.repeat ?? 2;
  const n = opts.normal ?? 1;
  const base = new THREE.Color(color);
  // Real cloth never reflects all the light: even white satin is ~80% (linear). An
  // albedo of 1 clips under the hall lights and reads as flat clay, so cap it.
  const peak = Math.max(base.r, base.g, base.b);
  const albedo = peak > 0.8 ? base.clone().multiplyScalar(0.8 / peak) : base.clone();
  return new THREE.MeshPhysicalMaterial({
    color: albedo.multiplyScalar(1 / 0.8),
    map: scanMap(name, 'detail', r),
    normalMap: scanMap(name, 'normal', r),
    normalScale: new THREE.Vector2(n, n),
    roughnessMap: scanMap(name, 'rough', r),
    // roughnessMap is multiplied by roughness: rescale so the mean lands on `rough`.
    roughness: (opts.rough ?? SCAN_ROUGH[name]) / SCAN_ROUGH[name],
    sheen: opts.sheen ?? 0,
    sheenRoughness: opts.sheenRough ?? 0.5,
    sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.45),
    clearcoat: opts.clearcoat ?? 0,
    clearcoatRoughness: 0.35,
    anisotropy: opts.aniso ?? 0,
    side: opts.side ?? THREE.DoubleSide,
  });
}

/** Fitted spandex/poly chair cover. */
export const coverFabric = (c: string) => scanned('stretch', c, { repeat: 2, rough: 0.8, sheen: 0.45, sheenRough: 0.45, normal: 1.5 });
/** Satin (sashes, runners): low roughness, anisotropic sheen along the weave. */
export const satin = (c: string) => scanned('satin', c, { repeat: 1.5, rough: 0.32, sheen: 0.6, sheenRough: 0.3, aniso: 0.6, normal: 1.2 });
/** Velvet (cushions): deep pile, strong rim sheen. */
export const velvet = (c: string) => scanned('velvet', c, { repeat: 1.5, rough: 0.9, sheen: 1, sheenRough: 0.32, normal: 0.8 });
/** Table linen: fine woven polyester. */
export const linen = (c: string) => scanned('linen', c, { repeat: 2.3, rough: 0.78, sheen: 0.4, sheenRough: 0.5, normal: 1.5 });
/** Napkins: cotton poplin. */
export const cotton = (c: string) => scanned('cotton', c, { repeat: 2, rough: 0.85, sheen: 0.3, normal: 1.5 });

const METALS = new Set(['#c9a24a', '#c7c9cc', '#d4b26a', '#d39b86', '#e3b04b', '#d4af37', '#c38f2c']);
export const isMetal = (hex: string) => METALS.has(hex.toLowerCase());

export function fabric(color: string, opts: { sheen?: number; repeat?: number; side?: THREE.Side; rough?: number } = {}) {
  const n = fabricNormal().clone();
  n.repeat.set(opts.repeat ?? 6, opts.repeat ?? 6);
  n.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.rough ?? 0.82,
    sheen: opts.sheen ?? 0.6,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5),
    normalMap: n,
    normalScale: new THREE.Vector2(0.35, 0.35),
    side: opts.side ?? THREE.DoubleSide,
  });
}

export function metal(color: string, rough = 0.22) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: rough, clearcoat: 0.3, clearcoatRoughness: 0.2 });
}

/** Chair frame material: metal for gold/silver tones, painted or natural wood otherwise. */
export function frameMaterial(color: string, wood: boolean) {
  if (isMetal(color)) return metal(color, 0.25);
  // Real oak figure from a scan, stained to the theme colour, under a satin lacquer.
  if (wood) return scanned('oak', color, { repeat: 1, rough: 0.5, clearcoat: 0.35, side: THREE.FrontSide, normal: 0.6 });
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2 });
}

export function glass(tint = '#f4fbff') {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: 0.02,
    ior: 1.5,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
  });
}

export const ceramic = () => new THREE.MeshPhysicalMaterial({ color: '#fbfaf7', roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.08 });
export const wax = () => new THREE.MeshPhysicalMaterial({ color: '#f6efe0', roughness: 0.55, emissive: '#ffcf8a', emissiveIntensity: 0.06 });
// HDR colour (> 1) so the bloom pass picks the flames up.
export const flame = () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(4), toneMapped: false });
// Petals: white base × per-vertex shading × per-instance theme colour × a petal
// map (fine veins fanning from the base, paler claw, slightly deeper edges) with
// its relief in a normal map. Sheen and soft roughness read as velvety petals.
export const petals = () => {
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff').multiplyScalar(1 / 0.8),
    map: fileTex('/tex/petal_detail.jpg', 1, false),
    normalMap: fileTex('/tex/petal_normal.jpg', 1, false),
    normalScale: new THREE.Vector2(0.18, 0.18),
    vertexColors: true,
    roughness: 0.6,
    // Velvet sheen in the petal's own colour (a white sheen turns red roses pink).
    sheen: 0.5,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#d8c4c0'),
    side: THREE.DoubleSide,
  });
  // Petals are thin: light passes through them, so folds glow in their own colour
  // instead of going black. A little of the petal's colour is added as emission.
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.09;',
    );
  };
  m.customProgramCacheKey = () => 'petal-translucent';
  return m;
};

/** Leaves: a real leaf scan (ambientCG Leaf001, CC0) cut out by its own outline, nudged towards the theme's green. */
export const foliage = (color: string) =>
  new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff').lerp(new THREE.Color(color), 0.6),
    map: fileTex('/tex/leaf_color.png', 1, true),
    normalMap: fileTex('/tex/leaf_normal.jpg', 1, false),
    roughnessMap: fileTex('/tex/leaf_rough.jpg', 1, false),
    roughness: 0.75,
    alphaTest: 0.5,
    // Rose leaves are waxy: a glossy coat over the leaf.
    clearcoat: 0.7,
    clearcoatRoughness: 0.25,
    side: THREE.DoubleSide,
  });
