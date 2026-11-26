// The fixed architecture of the Ballroom 1/2/3 wing, built to match the hotel's
// photographs: black marble floor with gold/white inlay and one Persian rug per
// ballroom, cream walls with black octagonal pilasters, jali frieze, red panels,
// the carved teak panel, gold-leaf ceiling trays, backlit jali ceiling panels and
// wrought-iron chandeliers. Textures marked "photo" are cut from the hotel's own
// photos (see scripts/README). None of this changes with the theme.
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { BakedRoom, type RoomVariant } from './BakedRoom';
import * as THREE from 'three';
import { CLEAR_HEIGHT } from '../data/venues';
import type { HallSection } from '../data/venues';
import type { StageSpec } from '../layout/layout';
import { RISER, STAGE } from '../layout/layout';
import type { Theme } from './themes';
import { carpetNormal, jaliTexture, screenTexture } from './textures';

const H = CLEAR_HEIGHT; // 13 ft clear height
const TRAY_TOP = 16; // tray ceiling, below the 16.7 ft structural height

const C = {
  wall: '#eee5d3',
  moulding: '#f3ebdb',
  lacquer: '#1c1917',
  gold: '#c9a052',
  red: '#8f1820',
  ceiling: '#f4f0e8',
  wood: '#2b1c14',
  brass: '#b58a3c',
};

type Bay = 'red' | 'art' | 'mirror' | 'door' | 'carved' | 'ramp' | 'plain';

// ---------- shared materials ----------
const loader = new THREE.TextureLoader();
const photoCache = new Map<string, THREE.Texture>();
/** A texture cut from the hotel's photographs (public/textures). */
function photo(name: string, repeat?: [number, number]): THREE.Texture {
  const key = `${name}|${repeat?.join(',') ?? ''}`;
  if (!photoCache.has(key)) {
    const t = loader.load(`/textures/${name}.jpg`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    photoCache.set(key, t);
  }
  return photoCache.get(key)!;
}

function useMaterials() {
  return useMemo(() => {
    const jaliWall = jaliTexture('#1a1715', '#d8c8a3', 8);
    return {
      wall: new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.9 }),
      moulding: new THREE.MeshStandardMaterial({ color: C.moulding, roughness: 0.7 }),
      lacquer: new THREE.MeshStandardMaterial({ color: C.lacquer, roughness: 0.3, metalness: 0.1 }),
      gold: new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.35, metalness: 0.85 }),
      ceiling: new THREE.MeshStandardMaterial({ color: C.ceiling, roughness: 0.95, side: THREE.DoubleSide }),
      trayTop: new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.9, emissive: '#fff3dc', emissiveIntensity: 0.3, side: THREE.DoubleSide }),
      // photo: gold-leaf cove of the ceiling trays, lit by the cove LEDs
      cove: new THREE.MeshStandardMaterial({ map: photo('gold', [2, 1]), color: '#ffffff', roughness: 0.35, metalness: 0.4, emissive: '#f0b44a', emissiveMap: photo('gold', [2, 1]), emissiveIntensity: 0.55 }),
      wood: new THREE.MeshStandardMaterial({ color: C.wood, roughness: 0.5 }),
      brass: new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.9 }),
      mirror: new THREE.MeshStandardMaterial({ color: '#cfc6b4', roughness: 0.25, metalness: 0.55 }),
      bulb: new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb84d', emissiveIntensity: 2.2 }),
      downlight: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4dd', emissiveIntensity: 3 }),
      jaliWall: new THREE.MeshStandardMaterial({ map: jaliWall, roughness: 0.6 }),
      drape: new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.95 }),
      screen: new THREE.MeshStandardMaterial({ map: screenTexture(), emissive: '#ffffff', emissiveIntensity: 0.55, emissiveMap: null, roughness: 0.9 }),
      stageTop: new THREE.MeshStandardMaterial({ color: '#2c2a2b', roughness: 0.9 }),
      // photo textures
      carved: new THREE.MeshStandardMaterial({ map: photo('carved'), roughness: 0.55 }),
      redPanel: new THREE.MeshStandardMaterial({ map: photo('red'), roughness: 0.8, emissive: '#ffffff', emissiveMap: photo('red'), emissiveIntensity: 0.12 }),
      sketch: new THREE.MeshStandardMaterial({ map: photo('sketch'), roughness: 0.6 }),
      fabric: new THREE.MeshStandardMaterial({ map: photo('fabric', [1, 1]), roughness: 0.95 }),
      jaliTex: jaliWall,
    };
  }, []);
}
type Mats = ReturnType<typeof useMaterials>;

// ---------- walls ----------
function BayContent({ type, w, m }: { type: Bay; w: number; m: Mats }) {
  switch (type) {
    case 'red': {
      // photo: red silk panel with its torch sconce, in a cream moulded frame
      const pw = Math.min(3.6, w - 1.6);
      const ph = pw / 0.43;
      return (
        <group>
          <mesh position={[0, 6.2, 0.06]} material={m.moulding}>
            <boxGeometry args={[pw + 0.7, Math.min(ph + 0.7, 8.6), 0.12]} />
          </mesh>
          <mesh position={[0, 6.2, 0.13]} material={m.redPanel}>
            <planeGeometry args={[pw, Math.min(ph, 7.9)]} />
          </mesh>
        </group>
      );
    }
    case 'art':
      // photo: framed charcoal sketch on a beige fabric panel
      return (
        <group>
          <mesh position={[0, 6.2, 0.05]} material={m.moulding}>
            <boxGeometry args={[Math.min(5.4, w - 1), 8, 0.1]} />
          </mesh>
          <mesh position={[0, 6.2, 0.11]} material={m.fabric}>
            <planeGeometry args={[Math.min(4.8, w - 1.6), 7.4]} />
          </mesh>
          <mesh position={[0, 6.6, 0.16]} material={m.sketch}>
            <boxGeometry args={[2.1, 2.8, 0.08]} />
          </mesh>
        </group>
      );
    case 'mirror':
      return (
        <group>
          <mesh position={[0, 5.4, 0.08]} material={m.lacquer}>
            <boxGeometry args={[Math.min(4.4, w - 1.2), 8.4, 0.16]} />
          </mesh>
          <mesh position={[0, 5.4, 0.17]} material={m.mirror}>
            <planeGeometry args={[Math.min(3.8, w - 1.8), 7.8]} />
          </mesh>
        </group>
      );
    case 'carved': {
      // photo: the carved teak "tree of life" panel
      const cw = Math.min(7.6, w - 0.6);
      return (
        <mesh position={[0, 6.2, 0.14]} material={m.carved}>
          <boxGeometry args={[cw, cw / 1.34, 0.25]} />
        </mesh>
      );
    }
    case 'door':
    case 'ramp': {
      const dw = type === 'ramp' ? Math.min(12, w - 1.2) : Math.min(6, w - 0.8);
      const dh = type === 'ramp' ? 10 : 7.5;
      return (
        <group>
          <mesh position={[0, dh / 2 + 0.2, 0.08]} material={m.lacquer}>
            <boxGeometry args={[dw + 0.6, dh + 0.5, 0.18]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[(s * dw) / 4, dh / 2, 0.2]}>
              <mesh material={m.wood}>
                <boxGeometry args={[dw / 2 - 0.12, dh - 0.2, 0.12]} />
              </mesh>
              <mesh position={[0, 0.6, 0.07]} material={m.jaliWall}>
                <planeGeometry args={[dw / 2 - 0.8, dh * 0.55]} />
              </mesh>
              <mesh position={[-s * (dw / 4 - 0.35), -0.4, 0.12]} material={m.brass}>
                <boxGeometry args={[0.1, 1.2, 0.1]} />
              </mesh>
            </group>
          ))}
        </group>
      );
    }
    default:
      return (
        <mesh position={[0, 6, 0.05]} material={m.moulding}>
          <boxGeometry args={[Math.min(5, w - 1.2), 7.4, 0.1]} />
        </mesh>
      );
  }
}

function Wall({ length, bays, m, seedBase }: { length: number; bays: { w: number; type: Bay }[]; m: Mats; seedBase: number }) {
  // photo: the carved jali frieze band, repeated along the wall (one cut ≈ 9.4 ft)
  const jali = useMemo(() => new THREE.MeshStandardMaterial({ map: photo('frieze', [length / 9.4, 1]), roughness: 0.6 }), [length]);
  void seedBase;
  let u = -length / 2;
  const pil: number[] = [u];
  const items = bays.map((b, i) => {
    const c = u + b.w / 2;
    u += b.w;
    pil.push(u);
    return (
      <group key={i} position={[c, 0, 0]}>
        <BayContent type={b.type} w={b.w - 1.5} m={m} />
      </group>
    );
  });
  return (
    <group>
      {/* wall slab, sits just outside the room */}
      <mesh position={[0, H / 2, -0.5]} material={m.wall}>
        <boxGeometry args={[length + 2, H, 1]} />
      </mesh>
      <mesh position={[0, 0.25, 0.07]} material={m.lacquer}>
        <boxGeometry args={[length, 0.5, 0.14]} />
      </mesh>
      {/* black dado rail at chair-back height, as in the photos */}
      <mesh position={[0, 2.75, 0.06]} material={m.lacquer}>
        <boxGeometry args={[length, 0.22, 0.12]} />
      </mesh>
      <mesh position={[0, 11.75, 0.04]} material={jali}>
        <planeGeometry args={[length, 1.5]} />
      </mesh>
      <mesh position={[0, 12.65, 0.18]} material={m.moulding}>
        <boxGeometry args={[length, 0.7, 0.36]} />
      </mesh>
      {pil.map((p, i) => (
        <group key={i} position={[Math.max(-length / 2 + 0.7, Math.min(length / 2 - 0.7, p)), 0, 0.34]}>
          {/* black octagonal pilaster with turned ring bands */}
          <mesh position={[0, H / 2, 0]} rotation={[0, Math.PI / 8, 0]} material={m.lacquer}>
            <cylinderGeometry args={[0.55, 0.55, H, 8]} />
          </mesh>
          {[0.5, 3.0, 3.25, 7.6, 9.6, 9.85, 10.9].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[0, Math.PI / 8, 0]} material={m.lacquer}>
              <cylinderGeometry args={[0.64, 0.64, 0.12, 8]} />
            </mesh>
          ))}
        </group>
      ))}
      {items}
    </group>
  );
}

function even(total: number, types: Bay[]) {
  return types.map((type) => ({ w: total / types.length, type }));
}

// ---------- ceiling ----------
interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export function ceilingPlan(width: number, depth: number, sections: HallSection[]) {
  const trays: Rect[] = [];
  const jalis: Rect[] = [];
  const bounds: number[] = [];
  let x0 = -width / 2;
  sections.forEach((s, i) => {
    const cx = x0 + s.width / 2;
    const tw = s.width * 0.46;
    const jw = (s.width - tw) / 2 - 3.5;
    for (let k = 0; k < 3; k++) {
      const z = -depth / 2 + (depth * (k + 0.5)) / 3;
      trays.push({ x: cx, z, w: tw, d: 15 });
      for (const sgn of [-1, 1]) jalis.push({ x: cx + sgn * (tw / 2 + 1.5 + jw / 2), z, w: jw, d: 15 });
    }
    x0 += s.width;
    if (i < sections.length - 1) bounds.push(x0);
  });
  return { trays, jalis, bounds };
}

function Ceiling({ width, depth, sections, m }: { width: number; depth: number; sections: HallSection[]; m: Mats }) {
  const plan = useMemo(() => ceilingPlan(width, depth, sections), [width, depth, sections]);
  // photo: backlit wrought-iron jali panels (one photo cut covers ~7 ft)
  const jaliMat = useMemo(() => {
    const j = plan.jalis[0];
    const t = photo('jali-ceiling', [Math.max(1, j.w / 7), j.d / 7]);
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#fff4e2', emissiveIntensity: 0.85, roughness: 0.8 });
  }, [plan]);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-width / 2, -depth / 2);
    s.lineTo(width / 2, -depth / 2);
    s.lineTo(width / 2, depth / 2);
    s.lineTo(-width / 2, depth / 2);
    s.closePath();
    for (const r of [...plan.trays, ...plan.jalis]) {
      const h = new THREE.Path();
      h.moveTo(r.x - r.w / 2, r.z - r.d / 2);
      h.lineTo(r.x - r.w / 2, r.z + r.d / 2);
      h.lineTo(r.x + r.w / 2, r.z + r.d / 2);
      h.lineTo(r.x + r.w / 2, r.z - r.d / 2);
      h.closePath();
      s.holes.push(h);
    }
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(Math.PI / 2);
    return g;
  }, [width, depth, plan]);

  // Downlights on a grid, avoiding the trays and jali panels.
  const lights = useMemo(() => {
    const pts: [number, number][] = [];
    const inHole = (x: number, z: number) => [...plan.trays, ...plan.jalis].some((r) => Math.abs(x - r.x) < r.w / 2 + 0.8 && Math.abs(z - r.z) < r.d / 2 + 0.8);
    for (let x = -width / 2 + 3; x < width / 2 - 2; x += 5.5) for (let z = -depth / 2 + 3; z < depth / 2 - 2; z += 5.5) if (!inHole(x, z)) pts.push([x, z]);
    return pts;
  }, [width, depth, plan]);
  const dlRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    lights.forEach(([x, z], i) => {
      o.position.set(x, H - 0.02, z);
      o.updateMatrix();
      dlRef.current!.setMatrixAt(i, o.matrix);
    });
    dlRef.current!.instanceMatrix.needsUpdate = true;
  }, [lights]);

  const recess = (r: Rect, top: number, mat: THREE.Material, key: string) => {
    const h = top - H;
    const y = H + h / 2;
    return (
      <group key={key}>
        <mesh position={[r.x, y, r.z - r.d / 2]} material={mat}>
          <boxGeometry args={[r.w, h, 0.15]} />
        </mesh>
        <mesh position={[r.x, y, r.z + r.d / 2]} material={mat}>
          <boxGeometry args={[r.w, h, 0.15]} />
        </mesh>
        <mesh position={[r.x - r.w / 2, y, r.z]} material={mat}>
          <boxGeometry args={[0.15, h, r.d]} />
        </mesh>
        <mesh position={[r.x + r.w / 2, y, r.z]} material={mat}>
          <boxGeometry args={[0.15, h, r.d]} />
        </mesh>
      </group>
    );
  };

  return (
    <group>
      <mesh geometry={geo} position={[0, H, 0]} material={m.ceiling} />
      {plan.trays.map((r, i) => (
        <group key={`t${i}`}>
          {/* white recess walls with a lit gold-leaf lip at the bottom, as in the photos */}
          {recess(r, TRAY_TOP, m.ceiling, `tr${i}`)}
          {recess({ ...r, w: r.w - 0.3, d: r.d - 0.3 }, H + 0.85, m.cove, `tl${i}`)}
          <mesh position={[r.x, TRAY_TOP, r.z]} rotation={[Math.PI / 2, 0, 0]} material={m.trayTop}>
            <planeGeometry args={[r.w, r.d]} />
          </mesh>
        </group>
      ))}
      {plan.jalis.map((r, i) => (
        <group key={`j${i}`}>
          {recess(r, 14, m.lacquer, `jr${i}`)}
          <mesh position={[r.x, 14, r.z]} rotation={[Math.PI / 2, 0, 0]} material={jaliMat}>
            <planeGeometry args={[r.w, r.d]} />
          </mesh>
        </group>
      ))}
      {plan.bounds.map((x) => (
        <mesh key={x} position={[x, H - 0.08, 0]} material={m.lacquer}>
          <boxGeometry args={[0.8, 0.16, depth]} />
        </mesh>
      ))}
      <instancedMesh ref={dlRef} args={[undefined, undefined, lights.length]} key={lights.length} material={m.downlight}>
        <cylinderGeometry args={[0.22, 0.22, 0.04, 16]} />
      </instancedMesh>
      <Chandeliers positions={plan.trays.map((t) => [t.x, t.z] as [number, number])} />
    </group>
  );
}

// ---------- chandeliers ----------
// Wrought-iron chandelier as in the photos: dark bronze column and bowl, three
// tiers of S-scroll arms, amber tulip glass shades opening upwards, crystal drops.
const TIERS = [
  { n: 10, r: 2.2, y: 10.4 },
  { n: 8, r: 1.6, y: 11.15 },
  { n: 6, r: 1.0, y: 11.85 },
];

function scrollArm(r: number): THREE.BufferGeometry {
  // From the column, dip down and out, then curl up into the cup. Local +x is outwards.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.35, 0),
    new THREE.Vector3(r * 0.35, -0.25, 0),
    new THREE.Vector3(r * 0.75, -0.3, 0),
    new THREE.Vector3(r * 1.02, -0.05, 0),
    new THREE.Vector3(r, 0.12, 0),
  ]);
  return new THREE.TubeGeometry(curve, 24, 0.035, 6, false);
}

function Chandeliers({ positions }: { positions: [number, number][] }) {
  const mats = useMemo(
    () => ({
      iron: new THREE.MeshStandardMaterial({ color: '#2d2822', roughness: 0.45, metalness: 0.75 }),
      shade: new THREE.MeshStandardMaterial({ color: '#ffd77a', emissive: '#ffb43a', emissiveIntensity: 2.4, roughness: 0.3, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
      crystal: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff1d0', emissiveIntensity: 0.6, roughness: 0.05, metalness: 0.2 }),
    }),
    [],
  );
  const geo = useMemo(
    () => ({
      arms: TIERS.map((t) => scrollArm(t.r)),
      shade: new THREE.LatheGeometry(
        [
          [0.04, 0],
          [0.08, 0.04],
          [0.16, 0.18],
          [0.22, 0.38],
          [0.24, 0.46],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        16,
      ),
      cup: new THREE.CylinderGeometry(0.07, 0.05, 0.12, 10),
      body: new THREE.LatheGeometry(
        [
          [0.03, 3.6],
          [0.05, 3.2],
          [0.05, 2.0],
          [0.14, 1.9],
          [0.1, 1.6],
          [0.22, 1.2],
          [0.34, 0.6],
          [0.26, 0.2],
          [0.12, 0],
          [0.18, -0.25],
          [0.08, -0.55],
          [0.02, -0.7],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        20,
      ),
      drop: new THREE.OctahedronGeometry(0.06).scale(1, 1.8, 1),
    }),
    [],
  );
  const items = useMemo(() => {
    const m4 = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
    const arms: THREE.Matrix4[][] = TIERS.map(() => []);
    const shades: THREE.Matrix4[] = [];
    const cups: THREE.Matrix4[] = [];
    const drops: THREE.Matrix4[] = [];
    const bodies: THREE.Matrix4[] = [];
    positions.forEach(([cx, cz]) => {
      bodies.push(m4(cx, 10.0, cz));
      TIERS.forEach((t, ti) => {
        for (let k = 0; k < t.n; k++) {
          const a = (k / t.n) * Math.PI * 2 + ti * 0.35;
          arms[ti].push(m4(cx, t.y, cz, -a));
          const x = cx + Math.cos(a) * t.r;
          const z = cz + Math.sin(a) * t.r;
          cups.push(m4(x, t.y + 0.16, z));
          shades.push(m4(x, t.y + 0.2, z));
          drops.push(m4(cx + Math.cos(a) * t.r * 0.6, t.y - 0.55, cz + Math.sin(a) * t.r * 0.6));
        }
      });
    });
    return { arms, shades, cups, drops, bodies };
  }, [positions]);
  const Set = ({ list, g, mat }: { list: THREE.Matrix4[]; g: THREE.BufferGeometry; mat: THREE.Material }) => {
    const ref = useRef<THREE.InstancedMesh>(null);
    useLayoutEffect(() => {
      list.forEach((m, i) => ref.current!.setMatrixAt(i, m));
      ref.current!.instanceMatrix.needsUpdate = true;
      ref.current!.computeBoundingSphere();
    }, [list]);
    return <instancedMesh key={list.length} ref={ref} args={[g, mat, list.length]} />;
  };
  if (!positions.length) return null;
  return (
    <group>
      <Set list={items.bodies} g={geo.body} mat={mats.iron} />
      {items.arms.map((list, i) => (
        <Set key={i} list={list} g={geo.arms[i]} mat={mats.iron} />
      ))}
      <Set list={items.cups} g={geo.cup} mat={mats.iron} />
      <Set list={items.shades} g={geo.shade} mat={mats.shade} />
      <Set list={items.drops} g={geo.drop} mat={mats.crystal} />
    </group>
  );
}

// ---------- stage, screen, bar ----------
function StageSet({ depth, width, spec, m, drapeColor }: { depth: number; width: number; spec: StageSpec; m: Mats; drapeColor: string }) {
  const back = -depth / 2;
  // The drape is decor, so its fabric follows the theme.
  const drape = useMemo(() => new THREE.MeshStandardMaterial({ color: drapeColor, roughness: 0.95 }), [drapeColor]);
  const screenW = width > 60 ? 18 : 15;
  const screenH = (screenW * 9) / 16;
  const screenY = spec.stage ? 3.6 + screenH / 2 : 2.8 + screenH / 2;
  return (
    <group>
      {spec.screen && (
        <group>
          {/* Drape stands proud of the 0.7 ft pilasters */}
          <mesh position={[0, H / 2, back + 0.55]} material={drape}>
            <boxGeometry args={[Math.min(width - 6, screenW + 14), H - 0.05, 0.8]} />
          </mesh>
          <mesh position={[0, screenY, back + 0.97]} material={m.screen}>
            <planeGeometry args={[screenW, screenH]} />
          </mesh>
        </group>
      )}
      {spec.stage && (
        <group>
          <mesh position={[0, RISER.h / 2, back + RISER.wallGap + RISER.d / 2]} material={m.stageTop}>
            <boxGeometry args={[RISER.w, RISER.h, RISER.d]} />
          </mesh>
          <mesh position={[0, STAGE.h / 2, back + STAGE.wallGap + STAGE.d / 2]} material={m.stageTop}>
            <boxGeometry args={[STAGE.w, STAGE.h, STAGE.d]} />
          </mesh>
          <mesh position={[0, STAGE.h - 0.05, back + STAGE.wallGap + STAGE.d + 0.02]} material={m.gold}>
            <boxGeometry args={[STAGE.w, 0.1, 0.05]} />
          </mesh>
        </group>
      )}
      {spec.podium && (
        <group position={[-(spec.stage ? STAGE.w / 2 - 2.5 : 9), spec.stage ? STAGE.h : 0, back + (spec.stage ? STAGE.wallGap + 5 : 6)]}>
          <mesh position={[0, 1.9, 0]} material={m.wood}>
            <boxGeometry args={[2, 3.8, 1.6]} />
          </mesh>
          <mesh position={[0, 3.9, -0.1]} rotation={[0.35, 0, 0]} material={m.wood}>
            <boxGeometry args={[2.3, 0.12, 1.9]} />
          </mesh>
        </group>
      )}
      {spec.bar && (
        <group position={[0, 0, back + 4]}>
          <mesh position={[0, 1.75, 0]} material={m.lacquer}>
            <boxGeometry args={[Math.min(24, width - 10), 3.5, 2.6]} />
          </mesh>
          <mesh position={[0, 3.55, 0]} material={m.gold}>
            <boxGeometry args={[Math.min(24.4, width - 9.6), 0.12, 2.9]} />
          </mesh>
          <mesh position={[0, 4, -3]} material={m.wood}>
            <boxGeometry args={[Math.min(20, width - 14), 8, 1.2]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ---------- floor ----------
// Black marble, one Persian rug per ballroom (photo texture), and a gold/white/gold
// inlay border around each rug, with widths measured from the photographs.
const RUG_INSET = 4; // ft from walls / partitions to the rug's outer edge
const INLAY = [
  { from: 0.05, to: 0.4, color: '#c9971f' }, // gold
  { from: 0.4, to: 0.9, color: '#e9e5dc' }, // white marble
  { from: 0.9, to: 1.2, color: '#c9971f' }, // gold
];

function useFloor(width: number, depth: number) {
  return useMemo(() => {
    const pile = carpetNormal().clone();
    pile.repeat.set(15, 28);
    pile.needsUpdate = true;
    return {
      marble: new THREE.MeshPhysicalMaterial({ map: photo('marble', [width / 3.8, depth / 2.9]), color: '#5b5b5b', roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
      rug: new THREE.MeshStandardMaterial({ map: photo('rug'), normalMap: pile, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.97 }),
      inlay: INLAY.map((b) => new THREE.MeshPhysicalMaterial({ color: b.color, roughness: 0.25, clearcoat: 0.5 })),
      metal: new THREE.MeshStandardMaterial({ color: '#b8b2a6', roughness: 0.3, metalness: 0.9 }),
    };
  }, [width, depth]);
}

function Floor({ width, depth, sections, mats }: { width: number; depth: number; sections: HallSection[]; mats: ReturnType<typeof useFloor> }) {
  let x0 = -width / 2;
  const rugs = sections.map((s) => {
    const r = { x: x0 + s.width / 2, w: s.width - 2 * RUG_INSET, d: depth - 2 * RUG_INSET };
    x0 += s.width;
    return r;
  });
  const frame = (cx: number, w: number, d: number, from: number, to: number, mat: THREE.Material, y: number, key: string) => {
    const t = to - from;
    const ow = w + 2 * to;
    const od = d + 2 * to;
    return (
      <group key={key}>
        {[-1, 1].map((sd) => (
          <mesh key={`h${sd}`} position={[cx, y, sd * (d / 2 + from + t / 2)]} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
            <planeGeometry args={[ow, t]} />
          </mesh>
        ))}
        {[-1, 1].map((sd) => (
          <mesh key={`v${sd}`} position={[cx + sd * (w / 2 + from + t / 2), y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
            <planeGeometry args={[t, od - 2 * t]} />
          </mesh>
        ))}
      </group>
    );
  };
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.marble}>
        <planeGeometry args={[width, depth]} />
      </mesh>
      {rugs.map((r, i) => (
        <group key={i}>
          <mesh position={[r.x, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.rug}>
            <planeGeometry args={[r.w, r.d]} />
          </mesh>
          {frame(r.x, r.w, r.d, 0, 0.05, mats.metal, 0.012, `m${i}`)}
          {INLAY.map((b, k) => frame(r.x, r.w, r.d, b.from, b.to, mats.inlay[k], 0.01, `i${i}${k}`))}
        </group>
      ))}
    </group>
  );
}

// ---------- room ----------
export function Room({
  width,
  depth,
  sections,
  theme,
  stage,
  showCeiling,
  baked,
}: {
  width: number;
  depth: number;
  sections: HallSection[];
  theme: Theme;
  stage: StageSpec;
  showCeiling: boolean;
  /** A Blender-built, light-baked room for this venue (replaces the modelled shell). */
  baked?: { url: string; variant: RoomVariant };
}) {
  const m = useMaterials();
  void theme; // the floor is fixed; themes only change decor
  const floor = useFloor(width, depth);

  const hasRamp = sections[0]?.id === 'br1';
  const longBays = (ramp: boolean) => {
    if (!ramp) return even(depth, ['red', 'mirror', 'red', 'carved', 'red', 'mirror', 'red']);
    const rest = depth - 14;
    return [{ w: 14, type: 'ramp' as Bay }, ...even(rest, ['mirror', 'red', 'carved', 'red', 'mirror', 'red'])];
  };
  const perSection = (types: Bay[]) => sections.flatMap((s) => even(s.width, types));

  if (baked)
    return (
      <group>
        <Suspense fallback={null}>
          <BakedRoom url={baked.url} variant={baked.variant} width={width} showCeiling={showCeiling} />
        </Suspense>
        <StageSet depth={depth} width={width} spec={stage} m={m} drapeColor={theme.drape} />
      </group>
    );

  return (
    <group>
      <Floor width={width} depth={depth} sections={sections} mats={floor} />
      {/* stage wall (z = -depth/2) */}
      <group position={[0, 0, -depth / 2]}>
        <Wall length={width} bays={perSection(['red', 'art', 'mirror', 'art', 'red'])} m={m} seedBase={10} />
      </group>
      {/* entrance wall: double doors to the pre-function area */}
      <group position={[0, 0, depth / 2]} rotation={[0, Math.PI, 0]}>
        <Wall length={width} bays={[...perSection(['door', 'red', 'mirror', 'red', 'door'])].reverse()} m={m} seedBase={20} />
      </group>
      {/* left wall: local u runs from the entrance towards the stage */}
      <group position={[-width / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <Wall length={depth} bays={[...longBays(hasRamp)].reverse()} m={m} seedBase={30} />
      </group>
      <group position={[width / 2, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <Wall length={depth} bays={longBays(false)} m={m} seedBase={40} />
      </group>
      {showCeiling && <Ceiling width={width} depth={depth} sections={sections} m={m} />}
      <StageSet depth={depth} width={width} spec={stage} m={m} drapeColor={theme.drape} />
    </group>
  );
}
