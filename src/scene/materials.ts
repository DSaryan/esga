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
  if (wood) return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: woodTexture(color), roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4 });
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
/** Petals: white base, coloured per instance. */
// Petals: white base × per-vertex shading × per-instance theme colour.
// A little sheen and soft roughness read as velvety petals.
export const petals = () =>
  new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.58, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#fff4ee'), side: THREE.DoubleSide });
export const foliage = (color: string) => new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
