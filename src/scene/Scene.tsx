import { ContactShadows } from '@react-three/drei';
import { advance, Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { HallSection } from '../data/venues';
import type { Layout } from '../layout/layout';
import { CameraRig, ViewId } from './CameraRig';
import type { RoomVariant } from './BakedRoom';
import { Decor } from './Decor';
import { DemoFurniture, DemoLights, DemoRoom } from './DemoRoom';
import type { SceneEdits, Selection } from './edits';
import { Furniture } from './Furniture';
import { HdriHall, type HdriSpec } from './HdriHall';
import { StageDecor } from './StageDecor';
import { PhotoMode, PhotoProgress } from './PhotoMode';
import { ceilingPlan, Room } from './Room';
import type { Theme } from './themes';

function Environment() {
  const { gl, scene, camera, get } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.45;
    scene.background = new THREE.Color('#1a1714');
    // Dev hooks for reviewing renders: camera access and manual frame stepping.
    if (import.meta.env.DEV) Object.assign(window, { __scene: scene, __three: { camera, controls: () => get().controls, advance } });
    return () => {
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, camera, get]);
  return null;
}

/**
 * The real hall's ceiling lights, for our furniture: a soft key light from overhead
 * that casts real shadows (seat under the chair back, chairs under the table edge,
 * on the floor round each table). Without it the furniture is lit only by the soft
 * all-round HDRI light and every white cover reads as flat clay.
 */
function HallKeyLight({ box }: { box: HdriSpec['box'] }) {
  const { scene, invalidate } = useThree();
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight('#fff4e4', 1.5);
    // A little off vertical (towards the window wall) so shadows show round each base.
    l.position.set(16, box.height + 30, box.centerZ + 12);
    l.target.position.set(0, 0, box.centerZ);
    l.castShadow = true;
    l.shadow.mapSize.set(4096, 4096);
    const c = l.shadow.camera;
    c.left = -box.width / 2;
    c.right = box.width / 2;
    c.top = box.depth / 2;
    c.bottom = -box.depth / 2;
    c.near = 1;
    c.far = box.height + 60;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.04;
    l.shadow.radius = 6;
    l.shadow.blurSamples = 16;
    return l;
  }, [box]);
  useEffect(() => {
    scene.add(light, light.target);
    return () => {
      scene.remove(light, light.target);
      light.dispose();
    };
  }, [scene, light]);
  // Furniture remounts as the layout changes: keep every solid mesh casting and receiving
  // (a few dozen meshes, all instanced, so walking them each frame is cheap).
  useFrame(() => {
    let changed = false;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.noShadow) return;
      // The hall photo, flower cards (alpha quads) and see-through glass stay out.
      const solid = ([] as THREE.Material[]).concat(m.material).every((x) => !(x as THREE.ShaderMaterial).isShaderMaterial && !x.transparent && x.visible);
      const cast = solid && m.matrixWorld.elements[5] > 0; // not the mirror image
      if (m.castShadow !== cast || m.receiveShadow !== solid) changed = true;
      m.castShadow = cast;
      m.receiveShadow = solid;
    });
    // The canvas renders on demand: draw once more so new meshes show their shadows.
    if (changed) invalidate();
  });
  return (
    // Floor: the hall photo cannot take shadows itself, so a catcher just above it does.
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.015, box.centerZ]} receiveShadow renderOrder={0} userData={{ noShadow: true }}>
      <planeGeometry args={[box.width, box.depth]} />
      <shadowMaterial transparent opacity={0.38} color="#1a120c" depthWrite={false} />
    </mesh>
  );
}

function Lights({ width, depth, sections }: { width: number; depth: number; sections: HallSection[] }) {
  let x0 = -width / 2;
  const centres = sections.map((s) => {
    const c = x0 + s.width / 2;
    x0 += s.width;
    return c;
  });
  return (
    <group>
      <hemisphereLight args={['#fff3dc', '#5a4836', 0.38]} />
      <ambientLight intensity={0.06} color="#ffe9c7" />
      <directionalLight position={[width * 0.2, 30, depth * 0.3]} intensity={0.45} color="#fff1da" />
      {centres.flatMap((cx) =>
        [-depth / 3, 0, depth / 3].map((z) => <pointLight key={`${cx}${z}`} position={[cx, 11, z]} intensity={70} distance={60} decay={1.4} color="#ffd9a0" />),
      )}
    </group>
  );
}

/**
 * Photo-mode only: the cove-lit ceiling trays become real area lights and the
 * chandeliers real point lights, so the path tracer gets clean, physically
 * plausible lighting instead of relying on small emissive surfaces.
 */
function PhotoLights({ width, depth, sections }: { width: number; depth: number; sections: HallSection[] }) {
  const lights = useMemo(() => {
    const plan = ceilingPlan(width, depth, sections);
    const out: THREE.Object3D[] = [];
    const useArea = !(import.meta.env.DEV && (window as unknown as { __noArea?: boolean }).__noArea);
    for (const t of plan.trays) {
      if (useArea) {
        const area = new THREE.RectAreaLight('#ffe2b8', 7, t.w * 0.9, t.d * 0.9);
        area.position.set(t.x, 15.8, t.z);
        area.rotation.set(-Math.PI / 2, 0, 0);
        out.push(area);
      }
      const bulb = new THREE.PointLight('#ffcf8f', 260, 0, 2);
      bulb.position.set(t.x, 11.6, t.z);
      out.push(bulb);
    }
    return out;
  }, [width, depth, sections]);
  return (
    <group>
      {lights.map((l) => (
        <primitive key={l.uuid} object={l} />
      ))}
    </group>
  );
}

/** Venues with a Blender-built, light-baked room. Add ?baked=0 to the URL to compare with the modelled room. */
// Ballrooms 2 and 3 reuse Ballroom 1's room: 2 has Ballroom 1's right wall on
// both sides, 3 is Ballroom 1 mirrored (as on the hotel's floor plan).
const BAKED: Record<string, { url: string; variant: RoomVariant }> = {
  br1: { url: '/models/br1.glb', variant: 'as-built' },
  br2: { url: '/models/br1.glb', variant: 'right-both' },
  br3: { url: '/models/br1.glb', variant: 'mirror' },
};
function bakedRoomFor(sections: HallSection[]) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('baked') === '0') return undefined;
  return sections.length === 1 ? BAKED[sections[0].id] : undefined;
}

export interface SceneProps {
  layout: Layout;
  sections: HallSection[];
  theme: Theme;
  view: ViewId;
  viewNonce: number;
  layoutKey: string;
  /** When true the view is frozen and path traced (experimental, ?pathtrace). */
  photo: boolean;
  onPhotoProgress: (p: PhotoProgress) => void;
  /** Increment to capture a high-resolution still of the current view. */
  snapshotNonce: number;
  onSnapshot: (url: string) => void;
  onReady?: () => void;
  /** A single meeting room (Demo org) instead of the ballroom wing. */
  room?: { width: number; depth: number; height: number; plain?: boolean };
  /** A real hall from a 360° capture (Demo 2) instead of the modelled ballroom. */
  hdri?: HdriSpec;
  /** The customer's per-item changes (tablecloths, bouquets, swapped furniture). */
  edits?: SceneEdits;
  selection?: Selection;
  onPick?: (s: Selection) => void;
  onPlace?: (p: { x: number; y: number; z: number }) => void;
}

/**
 * High-resolution still: temporarily raises the render resolution (2–3x),
 * lets the full post-processing chain render, captures the canvas, restores.
 */
function Snapshot({ nonce, onSnapshot, photo }: { nonce: number; onSnapshot: (url: string) => void; photo: boolean }) {
  const { gl, setDpr } = useThree();
  const pending = useRef<{ frames: number; prev: number } | null>(null);
  useEffect(() => {
    if (!nonce) return;
    // A finished path-traced photo lives only at the current size: resizing the
    // canvas resets the tracer and the capture comes out black. Save it as shown.
    if (photo) {
      onSnapshot(gl.domElement.toDataURL('image/jpeg', 0.95));
      return;
    }
    const prev = gl.getPixelRatio();
    const w = gl.domElement.clientWidth || 800;
    setDpr(Math.min(3, Math.max(prev * 2, 2800 / w)));
    pending.current = { frames: 0, prev };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  useFrame(() => {
    const p = pending.current;
    if (!p) return;
    // A few frames for the composer targets to resize and AO to settle.
    if (++p.frames < 5) return;
    const url = gl.domElement.toDataURL('image/jpeg', 0.93);
    pending.current = null;
    setDpr(p.prev);
    onSnapshot(url);
  });
  return null;
}

/** Experimental GPU path tracing, enabled with ?pathtrace in the URL. */
export const PATH_TRACE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('pathtrace');

/** Calls onReady after the first couple of frames have actually been drawn. */
function ReadySignal({ onReady }: { onReady?: () => void }) {
  const { gl } = useThree();
  useEffect(() => {
    let n = 0;
    let id = 0;
    const tick = () => (++n >= 3 ? onReady?.() : (id = requestAnimationFrame(tick)));
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [gl, onReady]);
  return null;
}

export function Scene({ layout, sections, theme, view, viewNonce, layoutKey, photo, onPhotoProgress, snapshotNonce, onSnapshot, onReady, room, hdri, edits, selection, onPick, onPlace }: SceneProps) {
  const { width, depth } = layout;
  const overview = view === 'overview';
  return (
    <Canvas
      dpr={[1, 2]}
      // Real shadows only in the HDRI halls (HallKeyLight); R3F owns gl.shadowMap.
      shadows={hdri && !photo ? 'variance' : false}
      camera={{ fov: 58, near: 0.3, far: 900, position: [0, 6.2, depth / 2 - 3.5] }}
      gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.84, preserveDrawingBuffer: true }}
    >
      {!hdri && <Environment />}
      {hdri ? (
        <>
          <HdriHall hdri={hdri} />
          <HallKeyLight box={hdri.box} />
          <Furniture layout={layout} theme={theme} edits={edits} selection={selection} onPick={onPick} onPlace={onPlace} />
          {/* Mirror image under the polished floor (the floor shader lets it show through). */}
          <group scale={[1, -1, 1]}>
            <Furniture layout={layout} theme={theme} edits={edits} />
          </group>
          <Decor layout={layout} theme={theme} photo={false} />
          {hdri.stage && <StageDecor stage={hdri.stage} theme={theme} />}
        </>
      ) : room ? (
        <>
          <DemoLights height={room.height} />
          <DemoRoom width={room.width} depth={room.depth} height={room.height} showCeiling={!overview} plain={room.plain} />
          <DemoFurniture layout={layout} theme={theme} />
        </>
      ) : (
        <>
          {photo ? <PhotoLights width={width} depth={depth} sections={sections} /> : <Lights width={width} depth={depth} sections={sections} />}
          <Room width={width} depth={depth} sections={sections} theme={theme} stage={layout.stage} showCeiling={!overview} baked={bakedRoomFor(sections)} />
          <Furniture layout={layout} theme={theme} />
          <Decor layout={layout} theme={theme} photo={photo} />
        </>
      )}
      {!photo && <ContactShadows key={layoutKey} position={[0, 0.02, 0]} scale={[width, depth]} resolution={1024} blur={1.6} far={4} opacity={0.5} frames={1} />}
      <CameraRig view={view} nonce={viewNonce} width={width} depth={depth} frozen={photo} />
      {photo ? (
        <PhotoMode onProgress={onPhotoProgress} />
      ) : hdri ? (
        // The real hall: soft contact shadows (AO) and glow on the lights, no colour grade
        // (the hall shader undoes ACES so the photo keeps its own colours).
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={2.4} distanceFalloff={0.7} intensity={2.6} quality="high" halfRes />
          <Bloom luminanceThreshold={0.95} luminanceSmoothing={0.25} intensity={0.35} mipmapBlur />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          {/* A camera's grain and lens falloff, so the furniture and the photo read as one shot. */}
          <Vignette offset={0.32} darkness={0.42} />
          <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.32} />
          <SMAA />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={2.2} distanceFalloff={0.6} intensity={2.4} quality="medium" halfRes />
          <Bloom luminanceThreshold={1.1} luminanceSmoothing={0.2} intensity={0.4} mipmapBlur />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          {/* Grade towards the hotel photos: less yellow, a little more contrast. */}
          <HueSaturation saturation={-0.16} />
          <BrightnessContrast brightness={-0.02} contrast={0.1} />
          <SMAA />
        </EffectComposer>
      )}
      <Snapshot nonce={snapshotNonce} onSnapshot={onSnapshot} photo={!!photo} />
      <ReadySignal onReady={onReady} />
    </Canvas>
  );
}
