// The Demo meeting room, modelled from the client's photos (Dec 2026):
// light grey floor tiles, off-white walls, a glass partition with beige roller
// blinds on one long wall and the back wall, a dark grey ceiling with red
// sprinkler pipes wrapped in faux ivy, three crystal pendants, a 65" TV on a
// stand at the screen end, a glass board and a wooden door on the other long
// wall, a whiteboard easel, bookshelf and plant by the back corner.
// Coordinates in feet: screen wall at z = -depth/2, door end at +depth/2.
import { useMemo } from 'react';
import * as THREE from 'three';
import type { Layout, Table } from '../layout/layout';
import type { Theme } from './themes';

const TABLE_H = 2.5;

function tileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  // Four 2 ft tiles per texture repeat, with fine grout and a soft mottle.
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const shade = 196 + Math.round(Math.random() * 8);
      g.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
      g.fillRect(i * 256, j * 256, 256, 256);
      for (let k = 0; k < 900; k++) {
        const s = shade - 8 + Math.random() * 14;
        g.fillStyle = `rgba(${s},${s},${s - 4},0.25)`;
        g.fillRect(i * 256 + Math.random() * 256, j * 256 + Math.random() * 256, 3 + Math.random() * 6, 3 + Math.random() * 6);
      }
    }
  g.strokeStyle = 'rgba(150,146,140,0.9)';
  g.lineWidth = 3;
  for (const v of [0, 256, 512]) {
    g.beginPath();
    g.moveTo(v, 0);
    g.lineTo(v, 512);
    g.moveTo(0, v);
    g.lineTo(512, v);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function blindTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8ccb2';
  g.fillRect(0, 0, 256, 512);
  // Woven fabric: faint horizontal and vertical threads.
  for (let y = 0; y < 512; y += 3) {
    g.fillStyle = `rgba(120,105,80,${0.04 + Math.random() * 0.04})`;
    g.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 3) {
    g.fillStyle = `rgba(255,250,240,${0.03 + Math.random() * 0.03})`;
    g.fillRect(x, 0, 1, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A slab with rounded corners, top face at y = 0, `t` thick. */
function slab(w: number, d: number, r: number, t: number) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w, d, Math.min(r, w / 2 - 0.01, d / 2 - 0.01)), { depth: t, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 });
  g.rotateX(Math.PI / 2);
  return g;
}

function useMaterials() {
  return useMemo(() => {
    const tiles = tileTexture();
    const blinds = blindTexture();
    return {
      floor: new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.32, metalness: 0 }),
      tiles,
      wall: new THREE.MeshStandardMaterial({ color: '#cfcac2', roughness: 0.92 }),
      ceiling: new THREE.MeshStandardMaterial({ color: '#56585b', roughness: 0.95 }),
      bulkhead: new THREE.MeshStandardMaterial({ color: '#6a6c6f', roughness: 0.9 }),
      blind: new THREE.MeshStandardMaterial({ map: blinds, roughness: 0.95, side: THREE.DoubleSide }),
      blindsTex: blinds,
      mullion: new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 0.5, metalness: 0.4 }),
      glassDark: new THREE.MeshStandardMaterial({ color: '#2a2d30', roughness: 0.15, metalness: 0.1 }),
      pipe: new THREE.MeshStandardMaterial({ color: '#8a2a2c', roughness: 0.55 }),
      leaf: new THREE.MeshStandardMaterial({ color: '#4f7a33', roughness: 0.7, side: THREE.DoubleSide }),
      leafLight: new THREE.MeshStandardMaterial({ color: '#8db35a', roughness: 0.7, side: THREE.DoubleSide }),
      crystal: new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff3dc', emissiveIntensity: 2.2, roughness: 0.2 }),
      brass: new THREE.MeshStandardMaterial({ color: '#c8a96a', roughness: 0.3, metalness: 0.9 }),
      downlight: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 2.5 }),
      tvBody: new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.5, metalness: 0.3 }),
      tvScreen: new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.08, metalness: 0.2 }),
      steel: new THREE.MeshStandardMaterial({ color: '#2a2b2d', roughness: 0.45, metalness: 0.7 }),
      alu: new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.35, metalness: 0.8 }),
      board: new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.25 }),
      wood: new THREE.MeshStandardMaterial({ color: '#b27b45', roughness: 0.55 }),
      frosted: new THREE.MeshStandardMaterial({ color: '#c9ccce', roughness: 0.4, transparent: true, opacity: 0.85 }),
      whiteGloss: new THREE.MeshStandardMaterial({ color: '#f3f3f1', roughness: 0.35 }),
      white: new THREE.MeshStandardMaterial({ color: '#ededea', roughness: 0.6 }),
      pot: new THREE.MeshStandardMaterial({ color: '#2f5a2a', roughness: 0.3 }),
      book: ['#7a2a2a', '#2c4a7a', '#d9c27a', '#3c6b4a', '#e2e2e2'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })),
    };
  }, []);
}

/** Faux ivy along a pipe from a to b: leaves scattered around it. */
function Ivy({ a, b, seed, m }: { a: [number, number, number]; b: [number, number, number]; seed: number; m: ReturnType<typeof useMaterials> }) {
  const leaves = useMemo(() => {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const n = Math.round(A.distanceTo(B) * 2.2);
    return [...Array(n)].map((_, i) => {
      const p = A.clone().lerp(B, (i + rnd()) / n);
      return { p: [p.x + (rnd() - 0.5) * 0.25, p.y - 0.12 - rnd() * 0.35, p.z + (rnd() - 0.5) * 0.25] as [number, number, number], r: [rnd() * 3, rnd() * 6, rnd() * 3] as [number, number, number], light: rnd() > 0.6, s: 0.16 + rnd() * 0.1 };
    });
  }, [a, b, seed]);
  const geo = useMemo(() => {
    const g = new THREE.CircleGeometry(1, 7);
    g.scale(0.7, 1, 1);
    return g;
  }, []);
  return (
    <group>
      {leaves.map((l, i) => (
        <mesh key={i} geometry={geo} material={l.light ? m.leafLight : m.leaf} position={l.p} rotation={l.r} scale={l.s} />
      ))}
    </group>
  );
}

function Pipe({ a, b, m }: { a: [number, number, number]; b: [number, number, number]; m: ReturnType<typeof useMaterials> }) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const mid = A.clone().add(B).multiplyScalar(0.5);
  const len = A.distanceTo(B);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return (
    <mesh position={mid} quaternion={q} material={m.pipe}>
      <cylinderGeometry args={[0.09, 0.09, len, 12]} />
    </mesh>
  );
}

function Pendant({ x, z, drop, m, h }: { x: number; z: number; drop: number; m: ReturnType<typeof useMaterials>; h: number }) {
  const y = h - drop;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h - 0.03, 0]} material={m.brass}>
        <cylinderGeometry args={[0.22, 0.22, 0.06, 20]} />
      </mesh>
      <mesh position={[0, (h + y) / 2, 0]} material={m.steel}>
        <cylinderGeometry args={[0.006, 0.006, h - y, 4]} />
      </mesh>
      <mesh position={[0, y, 0]} material={m.crystal}>
        <cylinderGeometry args={[0.32, 0.32, 0.75, 10, 1, true]} />
      </mesh>
      <mesh position={[0, y + 0.4, 0]} material={m.brass}>
        <cylinderGeometry args={[0.34, 0.34, 0.06, 20]} />
      </mesh>
    </group>
  );
}

function Blinds({ length, height, m, glassBehind }: { length: number; height: number; m: ReturnType<typeof useMaterials>; glassBehind: boolean }) {
  // Panels about 3.3 ft wide between thin dark mullions, one half-raised.
  const n = Math.max(1, Math.round(length / 3.3));
  const pw = length / n;
  const tex = useMemo(() => {
    const t = m.blindsTex.clone();
    t.repeat.set(pw / 3, height / 6);
    t.needsUpdate = true;
    return t;
  }, [m, pw, height]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide }), [tex]);
  return (
    <group>
      {glassBehind && (
        <mesh position={[0, height / 2, -0.12]} material={m.glassDark}>
          <planeGeometry args={[length, height]} />
        </mesh>
      )}
      {[...Array(n)].map((_, i) => {
        const x = -length / 2 + pw * (i + 0.5);
        const drop = i === Math.floor(n / 2) && glassBehind ? height * 0.55 : height - 0.4;
        return (
          <group key={i}>
            <mesh position={[x, height - drop / 2 - 0.2, 0]} material={mat}>
              <planeGeometry args={[pw - 0.12, drop]} />
            </mesh>
            <mesh position={[x, height - 0.2 - drop, 0.01]} material={m.mullion}>
              <boxGeometry args={[pw - 0.12, 0.06, 0.04]} />
            </mesh>
            <mesh position={[x, height - 0.12, 0.05]} material={m.white}>
              <boxGeometry args={[pw - 0.05, 0.2, 0.18]} />
            </mesh>
          </group>
        );
      })}
      {[...Array(n + 1)].map((_, i) => (
        <mesh key={`m${i}`} position={[-length / 2 + pw * i, height / 2, -0.05]} material={m.mullion}>
          <boxGeometry args={[0.07, height, 0.07]} />
        </mesh>
      ))}
    </group>
  );
}

/** `plain`: a neutral meeting room (walls, floor, TV, door, downlights) without the Demo room's own fittings. */
export function DemoRoom({ width, depth, height, showCeiling, plain = false }: { width: number; depth: number; height: number; showCeiling: boolean; plain?: boolean }) {
  const m = useMaterials();
  useMemo(() => m.tiles.repeat.set(width / 4, depth / 4), [m, width, depth]);
  const W = width / 2;
  const D = depth / 2;
  const H = height;
  const pipeY = H - 0.7;
  return (
    <group>
      {/* Floor */}
      <mesh rotation-x={-Math.PI / 2} material={m.floor} receiveShadow>
        <planeGeometry args={[width, depth]} />
      </mesh>
      {/* Skirting */}
      {[
        [0, -D + 0.03, 0, width],
        [0, D - 0.03, 0, width],
        [-W + 0.03, 0, Math.PI / 2, depth],
        [W - 0.03, 0, Math.PI / 2, depth],
      ].map(([x, z, r, l], i) => (
        <mesh key={i} position={[x, 0.2, z]} rotation-y={r} material={m.white}>
          <boxGeometry args={[l, 0.4, 0.04]} />
        </mesh>
      ))}

      {/* Screen wall (-z), with the TV on its stand */}
      <mesh position={[0, H / 2, -D]} material={m.wall}>
        <planeGeometry args={[width, H]} />
      </mesh>
      <group position={[-0.6, 0, -D + 1.1]}>
        <mesh position={[0, 4.9, 0]} material={m.tvBody}>
          <boxGeometry args={[4.9, 2.85, 0.18]} />
        </mesh>
        <mesh position={[0, 4.9, 0.095]} material={m.tvScreen}>
          <planeGeometry args={[4.75, 2.7]} />
        </mesh>
        <mesh position={[0, 6.55, 0]} material={m.tvBody}>
          <boxGeometry args={[0.5, 0.18, 0.18]} />
        </mesh>
        {[-0.7, 0.7].map((x) => (
          <mesh key={x} position={[x, 2.4, -0.05]} material={m.steel}>
            <boxGeometry args={[0.12, 4.8, 0.1]} />
          </mesh>
        ))}
        <mesh position={[0, 3.2, 0.25]} material={m.steel}>
          <boxGeometry args={[1.8, 0.08, 0.7]} />
        </mesh>
        <mesh position={[0, 0.08, 0.2]} material={m.steel}>
          <boxGeometry args={[2.4, 0.12, 1.6]} />
        </mesh>
      </group>

      {/* Glass partition with roller blinds (-x wall) */}
      <mesh position={[-W - 0.2, H / 2, 0]} rotation-y={Math.PI / 2} material={m.wall}>
        <planeGeometry args={[depth, H]} />
      </mesh>
      {!plain && (
        <group position={[-W + 0.08, 0, 1.5]} rotation-y={Math.PI / 2}>
          <Blinds length={depth - 5} height={H - 1.4} m={m} glassBehind />
        </group>
      )}

      {/* Door-end wall (+z): blinds, AC above */}
      <mesh position={[0, H / 2, D]} rotation-y={Math.PI} material={m.wall}>
        <planeGeometry args={[width, H]} />
      </mesh>
      {!plain && (
        <>
      <group position={[-1.2, 0, D - 0.08]} rotation-y={Math.PI}>
        <Blinds length={width - 4.5} height={H - 1.4} m={m} glassBehind={false} />
      </group>
      <group position={[-1.2, H - 1.25, D - 0.55]}>
        <mesh material={m.whiteGloss}>
          <boxGeometry args={[3.2, 0.95, 0.75]} />
        </mesh>
        <mesh position={[0, -0.36, -0.38]} material={m.white}>
          <boxGeometry args={[3.0, 0.08, 0.02]} />
        </mesh>
      </group>
      {/* Column and bookshelf in the back corner */}
      <mesh position={[W - 0.9, H / 2, D - 0.9]} material={m.wall}>
        <boxGeometry args={[1.8, H, 1.8]} />
      </mesh>
      <group position={[W - 2.4, 0, D - 0.75]}>
        {[0.3, 1.4, 2.5, 3.6].map((y) => (
          <mesh key={y} position={[0, y, 0]} material={m.white}>
            <boxGeometry args={[1.4, 0.06, 1]} />
          </mesh>
        ))}
        {[-0.7, 0.7].map((x) => (
          <mesh key={x} position={[x, 2, 0]} material={m.white}>
            <boxGeometry args={[0.06, 4, 1]} />
          </mesh>
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[-0.5 + i * 0.13, 3.95, 0]} material={m.book[i % m.book.length]}>
            <boxGeometry args={[0.1, 0.65, 0.7]} />
          </mesh>
        ))}
      </group>
      {/* Whiteboard on an easel */}
      <group position={[W - 4.6, 0, D - 2]} rotation-y={Math.PI + 0.25}>
        <mesh position={[0, 4.6, 0]} material={m.alu}>
          <boxGeometry args={[3.2, 2.2, 0.06]} />
        </mesh>
        <mesh position={[0, 4.6, 0.035]} material={m.board}>
          <planeGeometry args={[3.05, 2.05]} />
        </mesh>
        {[
          [-1.1, 0.35],
          [1.1, 0.35],
          [0, -0.9],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x / 2, 1.8, z / 2]} rotation={[z < 0 ? -0.25 : 0.12, 0, -x * 0.1]} material={m.steel}>
            <cylinderGeometry args={[0.03, 0.03, 3.8, 6]} />
          </mesh>
        ))}
      </group>
      {/* Plant in a glossy pot */}
      <group position={[W - 3.6, 0, D - 0.9]}>
        <mesh position={[0, 0.55, 0]} material={m.pot}>
          <cylinderGeometry args={[0.32, 0.25, 1.1, 16]} />
        </mesh>
        {[...Array(9)].map((_, i) => (
          <mesh key={i} position={[Math.sin(i * 2.4) * 0.35, 1.5 + (i % 3) * 0.35, Math.cos(i * 2.4) * 0.35]} rotation={[0.6, i * 2.4, 0.3]}>
            <sphereGeometry args={[0.38, 8, 6]} />
            <meshStandardMaterial color={i % 2 ? '#5d8c3a' : '#77a548'} roughness={0.6} />
          </mesh>
        ))}
      </group>
        </>
      )}

      {/* Long wall (+x): door, small whiteboard, glass board, tower fan */}
      <mesh position={[W, H / 2, 0]} rotation-y={-Math.PI / 2} material={m.wall}>
        <planeGeometry args={[depth, H]} />
      </mesh>
      <group position={[W - 0.06, 0, -D + 2.4]} rotation-y={-Math.PI / 2}>
        <mesh position={[0, 3.5, 0]} material={m.wood}>
          <boxGeometry args={[3, 7, 0.12]} />
        </mesh>
        <mesh position={[0.2, 3.7, 0.07]} material={m.frosted}>
          <planeGeometry args={[0.9, 5]} />
        </mesh>
        <mesh position={[-1.15, 3.4, 0.12]} material={m.alu}>
          <boxGeometry args={[0.25, 0.08, 0.1]} />
        </mesh>
      </group>
      {!plain && (
        <>
      <group position={[W - 0.05, 0, -D + 5.6]} rotation-y={-Math.PI / 2}>
        <mesh position={[0, 5.4, 0]} material={m.alu}>
          <boxGeometry args={[2.4, 1.7, 0.05]} />
        </mesh>
        <mesh position={[0, 5.4, 0.03]} material={m.board}>
          <planeGeometry args={[2.25, 1.55]} />
        </mesh>
      </group>
      <group position={[W - 0.05, 0, 1]} rotation-y={-Math.PI / 2}>
        <mesh position={[0, 5, 0]} material={m.alu}>
          <boxGeometry args={[6.2, 4, 0.06]} />
        </mesh>
        <mesh position={[0, 5, 0.035]} material={m.glassDark}>
          <planeGeometry args={[6, 3.8]} />
        </mesh>
      </group>
      <mesh position={[W - 0.6, 1.8, 4.8]} material={m.tvBody}>
        <boxGeometry args={[0.55, 3.6, 0.55]} />
      </mesh>
        </>
      )}

      {/* Ceiling: dark grey slab with a lower bulkhead along the blinds */}
      {showCeiling && (
        <group>
          <mesh position={[0, H, 0]} rotation-x={Math.PI / 2} material={m.ceiling}>
            <planeGeometry args={[width, depth]} />
          </mesh>
          {!plain && (
            <>
          <mesh position={[-W + 0.7, H - 0.6, 0]} material={m.bulkhead}>
            <boxGeometry args={[1.4, 1.2, depth]} />
          </mesh>
          <mesh position={[0, H - 0.6, D - 0.7]} material={m.bulkhead}>
            <boxGeometry args={[width, 1.2, 1.4]} />
          </mesh>
          {/* Red pipes wrapped in faux ivy: one along the room, two across */}
          <Pipe a={[-W + 2.2, pipeY, -D]} b={[-W + 2.2, pipeY, D - 1.4]} m={m} />
          <Ivy a={[-W + 2.2, pipeY, -D + 0.5]} b={[-W + 2.2, pipeY, D - 1.6]} seed={11} m={m} />
          <Pipe a={[-W + 1.4, pipeY - 0.05, -2]} b={[W, pipeY - 0.05, -2]} m={m} />
          <Ivy a={[-W + 1.5, pipeY - 0.05, -2]} b={[W - 0.3, pipeY - 0.05, -2]} seed={23} m={m} />
          <Pipe a={[-W + 1.4, pipeY - 0.05, -D + 0.4]} b={[W, pipeY - 0.05, -D + 0.4]} m={m} />
          <Ivy a={[-W + 1.5, pipeY - 0.05, -D + 0.4]} b={[W - 0.3, pipeY - 0.05, -D + 0.4]} seed={37} m={m} />
          {/* Three crystal pendants over the table */}
          <Pendant x={-0.2} z={-0.8} drop={2.3} m={m} h={H} />
          <Pendant x={0.6} z={0.6} drop={2.9} m={m} h={H} />
          <Pendant x={-0.5} z={1.9} drop={2.6} m={m} h={H} />
            </>
          )}
          {/* Round downlights */}
          {(plain
            ? [-1, 1].flatMap((i) => [-1, 0, 1].map((k) => [(i * width) / 4, (k * depth) / 3.2]))
            : [
                [2.5, -5],
                [2.5, 5],
                [-2.6, 6.5],
                [3.6, 0],
              ]
          ).map(([x, z], i) => (
            <mesh key={i} position={[x, H - 0.01, z]} rotation-x={Math.PI / 2} material={m.downlight}>
              <circleGeometry args={[0.28, 20]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

export function DemoLights({ height }: { height: number }) {
  return (
    <group>
      <hemisphereLight args={['#fffaf2', '#8a8580', 0.32]} />
      <ambientLight intensity={0.06} color="#fff6ea" />
      {[
        [-0.2, -0.8],
        [0.6, 0.6],
        [-0.5, 1.9],
      ].map(([x, z]) => (
        <pointLight key={`${x}${z}`} position={[x, height - 2.8, z]} intensity={7} distance={22} decay={1.7} color="#fff1dc" />
      ))}
      {[
        [2.5, -5],
        [2.5, 5],
        [-2.6, 6.5],
        [3.6, 0],
      ].map(([x, z]) => (
        <pointLight key={`${x}${z}`} position={[x, height - 0.6, z]} intensity={3.5} distance={16} decay={1.7} color="#f4f7ff" />
      ))}
    </group>
  );
}

// ---------------- Furniture ----------------

function officeChairGeometries() {
  const seat = slab(1.6, 1.55, 0.35, 0.28);
  seat.translate(0, 1.55, 0.05);
  const back = slab(1.5, 1.95, 0.45, 0.1);
  back.rotateX(-Math.PI / 2 + 0.16);
  back.translate(0, 3.3, 0.82);
  const backFrame = slab(1.62, 2.07, 0.5, 0.06);
  backFrame.rotateX(-Math.PI / 2 + 0.16);
  backFrame.translate(0, 3.3, 0.86);
  return { seat, back, backFrame };
}

function OfficeChair({ g, body, mesh, accent }: { g: ReturnType<typeof officeChairGeometries>; body: THREE.Material; mesh: THREE.Material; accent: THREE.Material | null }) {
  return (
    <group>
      <mesh geometry={g.seat} material={body} castShadow />
      <mesh geometry={g.backFrame} material={body} />
      <mesh geometry={g.back} material={mesh} />
      {accent && (
        <mesh position={[0, 3.45, 0.82]} rotation-x={0.16} material={accent}>
          <boxGeometry args={[1.52, 0.28, 0.14]} />
        </mesh>
      )}
      {/* Arms */}
      {[-0.82, 0.82].map((x) => (
        <group key={x}>
          <mesh position={[x, 2.15, 0.2]} material={body}>
            <boxGeometry args={[0.12, 0.7, 0.18]} />
          </mesh>
          <mesh position={[x, 2.5, 0.05]} material={body}>
            <boxGeometry args={[0.2, 0.09, 0.95]} />
          </mesh>
        </group>
      ))}
      {/* Gas lift and five-star base with castors */}
      <mesh position={[0, 0.85, 0]} material={body}>
        <cylinderGeometry args={[0.1, 0.12, 1.2, 10]} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <group key={i} rotation-y={a}>
            <mesh position={[0, 0.3, 0.6]} rotation-x={0.12} material={body}>
              <boxGeometry args={[0.14, 0.1, 1.2]} />
            </mesh>
            <mesh position={[0, 0.1, 1.15]} material={body}>
              <sphereGeometry args={[0.11, 8, 6]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function TableMesh({ t, top, base, cloth, runner }: { t: Table; top: THREE.Material; base: THREE.Material; cloth: THREE.Material | null; runner: THREE.Material | null }) {
  const geo = useMemo(() => {
    if (t.kind === 'rect') return slab(t.w, t.d, Math.min(0.9, Math.min(t.w, t.d) * 0.3), 0.12);
    if (t.kind === 'round') return new THREE.CylinderGeometry(t.r, t.r, 0.12, 40).translate(0, -0.06, 0);
    return new THREE.CylinderGeometry(t.r, t.r, 0.1, 32).translate(0, -0.05, 0);
  }, [t]);
  const h = t.kind === 'cocktail' ? 3.6 : TABLE_H;
  if (t.kind === 'rect')
    return (
      <group position={[t.x, 0, t.z]} rotation-y={t.rot}>
        <mesh geometry={geo} position={[0, h, 0]} material={top} castShadow receiveShadow />
        <mesh position={[0, (h - 0.1) / 2, 0]} material={base}>
          <boxGeometry args={[Math.max(0.6, t.w - 1.6), h - 0.1, Math.max(0.6, t.d - 2.4)]} />
        </mesh>
        {runner && (
          <mesh position={[0, h + 0.012, 0]} rotation-x={-Math.PI / 2} material={runner}>
            <planeGeometry args={[Math.min(1.3, t.w * 0.4), t.d - 0.6]} />
          </mesh>
        )}
      </group>
    );
  return (
    <group position={[t.x, 0, t.z]}>
      <mesh geometry={geo} position={[0, h, 0]} material={cloth ?? top} castShadow />
      {cloth ? (
        <mesh position={[0, h / 2, 0]} material={cloth}>
          <cylinderGeometry args={[(t as { r: number }).r, (t as { r: number }).r + 0.15, h, 40, 1, true]} />
        </mesh>
      ) : (
        <mesh position={[0, h / 2, 0]} material={base}>
          <cylinderGeometry args={[0.12, 0.12, h, 10]} />
        </mesh>
      )}
    </group>
  );
}

function Centrepiece({ x, z, colors }: { x: number; z: number; colors: string[] }) {
  const mats = useMemo(() => colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })), [colors]);
  const blooms = useMemo(
    () =>
      [...Array(9)].map((_, i) => {
        const a = i * 2.4;
        const r = i === 0 ? 0 : 0.18 + (i % 3) * 0.06;
        return [Math.cos(a) * r, 0.42 + (i % 4) * 0.05, Math.sin(a) * r] as [number, number, number];
      }),
    [],
  );
  return (
    <group position={[x, TABLE_H, z]}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.16, 0.13, 0.32, 18]} />
        <meshStandardMaterial color="#e9eef0" roughness={0.1} transparent opacity={0.55} />
      </mesh>
      {blooms.map((p, i) => (
        <mesh key={i} position={p} material={mats[i % mats.length]}>
          <sphereGeometry args={[0.1, 10, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function Person({ x, z, rot, i }: { x: number; z: number; rot: number; i: number }) {
  const tones = ['#2d3a4f', '#5a4636', '#3e3e44', '#6b2f36'];
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position={[0, 2.4, 0]}>
        <capsuleGeometry args={[0.55, 2.6, 6, 12]} />
        <meshStandardMaterial color={tones[i % tones.length]} roughness={0.8} />
      </mesh>
      <mesh position={[0, 5.15, 0]}>
        <sphereGeometry args={[0.42, 14, 12]} />
        <meshStandardMaterial color="#b98a66" roughness={0.7} />
      </mesh>
    </group>
  );
}

/**
 * Office furniture for the Demo room in the chosen theme: the hotel-standard
 * look is black mesh chairs on grey tables (as in the photos); Classic White
 * gives white chairs; decor themes add a runner and flowers in their colours.
 */
export function DemoFurniture({ layout, theme }: { layout: Layout; theme: Theme }) {
  const g = useMemo(officeChairGeometries, []);
  const chairColor = theme.chair.color;
  const dark = new THREE.Color(chairColor).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
  const mats = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ color: dark ? '#1b1c1e' : chairColor, roughness: 0.55, metalness: 0.05 });
    const mesh = new THREE.MeshStandardMaterial({ color: dark ? '#26282b' : chairColor, roughness: 0.85, transparent: true, opacity: 0.92 });
    const accent = theme.chair.sash ? new THREE.MeshStandardMaterial({ color: theme.chair.sash, roughness: 0.6 }) : null;
    const top = new THREE.MeshStandardMaterial({ color: '#9ea2a6', roughness: 0.38, metalness: 0.05 });
    const base = new THREE.MeshStandardMaterial({ color: '#6f7377', roughness: 0.7 });
    const decor = theme.stageFlorals || !!theme.chair.sash;
    const runner = decor ? new THREE.MeshStandardMaterial({ color: theme.linen, roughness: 0.9 }) : null;
    const cloth = decor ? new THREE.MeshStandardMaterial({ color: theme.linen, roughness: 0.9, side: THREE.DoubleSide }) : null;
    return { body, mesh, accent, top, base, runner, cloth, decor };
  }, [chairColor, dark, theme]);
  return (
    <group>
      {layout.tables.map((t, i) => (
        <TableMesh key={i} t={t} top={mats.top} base={mats.base} cloth={t.kind === 'rect' ? null : mats.cloth} runner={mats.runner} />
      ))}
      {mats.decor &&
        layout.tables
          .filter((t) => t.kind !== 'cocktail' && t.centerpiece)
          .map((t, i) => <Centrepiece key={i} x={t.x} z={t.z} colors={theme.flowers} />)}
      {layout.chairs.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]} rotation-y={c.rot}>
          <OfficeChair g={g} body={mats.body} mesh={mats.mesh} accent={mats.accent} />
        </group>
      ))}
      {layout.standing.map((p, i) => (
        <Person key={i} {...p} i={i} />
      ))}
    </group>
  );
}
