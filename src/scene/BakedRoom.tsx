// The photo-matched room built in Blender (scripts/blender), with its Cycles
// lighting baked into lightmaps. Geometry and photo textures come from the GLB;
// each surface is shown as albedo x baked light, so the room looks the way it
// rendered in Blender while the app's furniture and decor are placed inside it.
import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

const FT = 0.3048;
/** Lightmap PNGs store irradiance / LM_SCALE (see scripts/blender/lightmaps_to_png.py). */
const LM_SCALE = 4;
/** Approximate the photographer's white balance (the bake is warm, like the room). */
const WHITE_BALANCE = new THREE.Color(0.86, 0.95, 1.14);

// Surfaces that glow on their own (their bake is irrelevant).
const EMISSIVE: Record<string, { color: string; boost: number; useMap?: boolean }> = {
  shade: { color: '#f4b552', boost: 1.25 },
  cove: { color: '#fff1d8', boost: 1.05 },
  downlight: { color: '#fffaf0', boost: 1.5 },
  jali_ceiling: { color: '#fff6ea', boost: 1.25, useMap: true },
};
// Metals have no diffuse bake; give them a fixed lit look.
const METAL: Record<string, string> = {
  gold_leaf: '#b8914a',
  mirror: '#a59e92',
  iron: '#2a241f',
  metal_strip: '#b8afa0',
};

/** Dev aid: ?lm=0 shows the room with flat light, to separate geometry from lighting issues. */
const NO_LM = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lm') === '0';

const loader = new THREE.TextureLoader();

/**
 * Photo textures by Blender material name. The GLB carries geometry, UVs and
 * material names only; textures come from public/textures (shared with the
 * modelled rooms and cached by the browser). Repeats that Blender applied in
 * the UVs need none here; the marble repeat came from a mapping node.
 */
const PHOTO: Record<string, { file: string; mirror?: boolean; repeat?: [number, number] }> = {
  rug: { file: 'rug' },
  marble: { file: 'marble', mirror: true, repeat: [38.25 / 3.8, 65 / 2.9] },
  frieze: { file: 'frieze' },
  red_sconce: { file: 'red' },
  carved: { file: 'carved' },
  fabric: { file: 'fabric', mirror: true },
  sketch: { file: 'sketch' },
  jali_ceiling: { file: 'jali-ceiling', mirror: true },
};
const photoCache = new Map<string, THREE.Texture>();
function photo(name: string): THREE.Texture | null {
  const p = PHOTO[name];
  if (!p) return null;
  if (!photoCache.has(name)) {
    const t = loader.load(`/textures/${p.file}.jpg`);
    t.flipY = false; // glTF UV convention
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = p.mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    if (p.repeat) t.repeat.set(p.repeat[0], p.repeat[1]);
    photoCache.set(name, t);
  }
  return photoCache.get(name)!;
}

function lightmap(url: string) {
  const t = loader.load(url);
  t.flipY = false; // matches the glTF UV convention of the exported lightmap UVs
  t.colorSpace = THREE.SRGBColorSpace;
  t.channel = 1; // second UV set (TEXCOORD_1)
  return t;
}

/** Width of the hall the GLB was built for (Ballroom 1), feet. */
const BUILT_WIDTH = 38.25;

/**
 * How a hall reuses Ballroom 1's room (the three are identical apart from the walls):
 *  - 'as-built': Ballroom 1 itself.
 *  - 'mirror':   Ballroom 3, the mirror image of Ballroom 1.
 *  - 'right-both': Ballroom 2, both side walls like Ballroom 1's right wall (seen from the entrance).
 */
export type RoomVariant = 'as-built' | 'mirror' | 'right-both';

/** Keep only the triangles on the right half (x >= 0) of a mesh, so the path tracer sees no overlap. */
function rightHalf(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.clone();
  const pos = out.attributes.position;
  const idx = out.index ? Array.from(out.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  const keep: number[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (Math.max(pos.getX(a), pos.getX(b), pos.getX(c)) > 1e-3) keep.push(a, b, c);
  }
  out.setIndex(keep);
  return out;
}

export function BakedRoom({ url, showCeiling, variant = 'as-built', width = BUILT_WIDTH }: { url: string; showCeiling: boolean; variant?: RoomVariant; width?: number }) {
  const gltf = useGLTF(url);
  const gl = useThree((st) => st.gl);
  const base = url.replace(/\.glb$/, '');
  const lms = useMemo(
    () => ({
      room_floor: lightmap(`${base}-lm-floor.png`),
      room_walls: lightmap(`${base}-lm-walls.png`),
      room_ceiling: lightmap(`${base}-lm-ceiling.png`),
    }),
    [base],
  );

  const scene = useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const group = (mesh.parent?.name.startsWith('room_') ? mesh.parent.name : mesh.name).replace(/\.\d+$/, '') as keyof typeof lms;
      const lm = lms[group] ?? lms.room_walls;
      const src = mesh.material as THREE.MeshStandardMaterial;
      const name = src.name;
      let m: THREE.Material;
      if (EMISSIVE[name]) {
        const e = EMISSIVE[name];
        m = new THREE.MeshBasicMaterial({
          color: new THREE.Color(e.color).multiplyScalar(e.boost),
          map: e.useMap ? photo(name) : null,
          toneMapped: true,
        });
        m.userData.emitter = true; // a real light for the path tracer
      } else if (METAL[name]) {
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(METAL[name]).multiply(WHITE_BALANCE) });
        m.userData.metal = true;
      } else {
        m = new THREE.MeshBasicMaterial({
          map: photo(name),
          color: src.color.clone().multiply(WHITE_BALANCE),
          lightMap: NO_LM ? null : lm,
          // MeshBasicMaterial scales the light map by 1/PI
          lightMapIntensity: LM_SCALE * Math.PI,
        });
      }
      m.name = name;
      (m as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
      mesh.material = m;
    });
    return root;
  }, [gltf, lms]);

  // Ballroom 2: the right half twice, once as built and once mirrored onto the left.
  // A clipping plane cuts each copy exactly at the centre line; the triangle
  // filter keeps the path tracer (which ignores clipping) from seeing both.
  const halves = useMemo(() => {
    if (variant !== 'right-both') return null;
    const make = (keepNormal: number) => {
      const root = scene.clone(true);
      const plane = new THREE.Plane(new THREE.Vector3(keepNormal, 0, 0), 0);
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry = rightHalf(mesh.geometry);
        const m = (mesh.material as THREE.Material).clone();
        m.clippingPlanes = [plane];
        mesh.material = m;
      });
      return root;
    };
    return [make(1), make(-1)];
  }, [scene, variant]);
  useEffect(() => {
    if (halves) gl.localClippingEnabled = true;
  }, [gl, halves]);

  useEffect(() => {
    for (const root of halves ?? [scene])
      root.traverse((o) => {
        if (o.name.startsWith('room_ceiling')) o.visible = showCeiling;
      });
  }, [scene, halves, showCeiling]);

  // Blender works in metres; the app in feet. Ballrooms 2 and 3 are a foot narrower.
  const sx = width / BUILT_WIDTH / FT;
  if (halves)
    return (
      <group>
        <primitive object={halves[0]} scale={[sx, 1 / FT, 1 / FT]} />
        <primitive object={halves[1]} scale={[-sx, 1 / FT, 1 / FT]} />
      </group>
    );
  return <primitive object={scene} scale={[variant === 'mirror' ? -sx : sx, 1 / FT, 1 / FT]} />;
}
