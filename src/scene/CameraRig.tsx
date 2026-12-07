// Camera presets (entrance, stage, corner, overview) with smooth transitions,
// plus a first-person walk mode (drag to look, WASD / arrows / on-screen pad).
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';

export type ViewId = 'entrance' | 'centre' | 'stage' | 'corner' | 'overview' | 'walk';

/** Shared, mutable input for the on-screen walk pad. */
export const walkInput = { forward: 0, turn: 0 };
/** When a chair, table or bouquet was last clicked (selection), so the walk does not also move there. */
export const pickGuard = { t: 0 };

const EYE = 5.4;

/** Dev only: ?cam=x,y,z,tx,ty,tz fixes the opening camera (for render checks). */
const DEV_CAM = (() => {
  if (!import.meta.env.DEV || typeof location === 'undefined') return null;
  const v = new URLSearchParams(location.search).get('cam')?.split(',').map(Number);
  return v && v.length === 6 && v.every(Number.isFinite) ? v : null;
})();

/** Viewpoints for a small meeting room (Demo org): eye height, inside the walls. */
function roomPreset(view: ViewId, w: number, d: number) {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (view) {
    case 'centre':
      return { pos: V(-5.4, 5.6, 6.8), target: V(1.2, 2.4, -4.5) };
    case 'stage':
      return { pos: V(2.8, 5.1, -d / 2 + 4.5), target: V(-1.5, 2.6, 4) };
    case 'corner':
      return { pos: V(w / 2 - 1.4, 7.4, -d / 2 + 1.6), target: V(-1, 2.2, 2) };
    case 'overview':
      return { pos: V(w * 0.35, Math.max(w, d) * 1.15, d * 0.7), target: V(0, 0, 0) };
    case 'walk':
      return { pos: V(0, EYE, d / 2 - 2.5), target: V(0, EYE, -d / 2) };
    case 'entrance':
    default:
      return { pos: V(-w / 2 + 2.2, 5.4, d / 2 - 1.6), target: V(0.6, 2.8, -d / 2 + 2) };
  }
}

function preset(view: ViewId, w: number, d: number) {
  if (d < 30) return roomPreset(view, w, d);
  if (DEV_CAM && view === 'entrance') return { pos: new THREE.Vector3(DEV_CAM[0], DEV_CAM[1], DEV_CAM[2]), target: new THREE.Vector3(DEV_CAM[3], DEV_CAM[4], DEV_CAM[5]) };
  switch (view) {
    // Entrance, Centre and Near the stage stand where the photos of the same
    // names were taken: in the centre aisle, looking at the stage.
    case 'centre':
      return { pos: new THREE.Vector3(0, 5.8, d * 0.1), target: new THREE.Vector3(0, 4.2, -d / 2) };
    case 'stage':
      return { pos: new THREE.Vector3(0, 5.6, -d / 2 + 19), target: new THREE.Vector3(0, 4.6, -d / 2) };
    case 'corner':
      return { pos: new THREE.Vector3(w / 2 - 3, 9.8, d / 2 - 3), target: new THREE.Vector3(-w * 0.1, 2.5, -d * 0.12) };
    case 'overview': {
      // Wide rooms need more distance to fit a portrait-ish viewport.
      const s = Math.max(w, d) * (w > d ? 1.35 : 1.05);
      return { pos: new THREE.Vector3(w * 0.3, s, d * 0.85 + (w > d ? w * 0.25 : 0)), target: new THREE.Vector3(0, 0, 0) };
    }
    case 'walk':
    case 'entrance':
    default:
      return { pos: new THREE.Vector3(0, view === 'walk' ? EYE : 6.2, d / 2 - 3.5), target: new THREE.Vector3(0, view === 'walk' ? EYE : 4, -d / 2) };
  }
}

export function CameraRig({ view, nonce, width, depth, frozen = false }: { view: ViewId; nonce: number; width: number; depth: number; frozen?: boolean }) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitImpl>(null);
  const anim = useRef<{ fromP: THREE.Vector3; fromT: THREE.Vector3; toP: THREE.Vector3; toT: THREE.Vector3; t: number } | null>(null);
  const look = useRef({ yaw: 0, pitch: 0 });
  const keys = useRef<Record<string, boolean>>({});
  /** Click-to-walk: glide to a point on the floor (Matterport style). */
  const glide = useRef<{ from: THREE.Vector3; to: THREE.Vector3; t: number } | null>(null);

  // Start a transition whenever the view (or room) changes.
  useEffect(() => {
    const goal = preset(view, width, depth);
    const fromT = controls.current ? controls.current.target.clone() : new THREE.Vector3();
    anim.current = { fromP: camera.position.clone(), fromT, toP: goal.pos, toT: goal.target, t: 0 };
    if (view === 'walk') look.current = { yaw: 0, pitch: -0.04 };
  }, [view, nonce, width, depth, camera]);

  // Walk-mode input
  useEffect(() => {
    if (view !== 'walk') return;
    const el = gl.domElement;
    let drag: { x: number; y: number; moved: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      look.current.yaw += (e.clientX - drag.x) * 0.004;
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + (e.clientY - drag.y) * 0.003, -0.9, 0.9);
      drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      const click = drag && drag.moved < 6;
      drag = null;
      if (!click) return;
      // A click (not a drag): walk to the spot on the floor under the pointer, unless
      // the click selected something (the selection's click event fires right after this).
      setTimeout(() => {
        if (performance.now() - pickGuard.t < 300) return;
        walkTo(e);
      }, 0);
    };
    const walkTo = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      if (!hit) return;
      const to = new THREE.Vector3(
        THREE.MathUtils.clamp(hit.x, -width / 2 + 2, width / 2 - 2),
        EYE,
        THREE.MathUtils.clamp(hit.z, -depth / 2 + 3, depth / 2 - 2),
      );
      const from = camera.position.clone();
      if (to.distanceTo(from) < 0.5) return;
      look.current.yaw = Math.atan2(to.x - from.x, -(to.z - from.z));
      glide.current = { from, to, t: 0 };
    };
    // Scroll: step forward / back.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = new THREE.Vector3(Math.sin(look.current.yaw), 0, -Math.cos(look.current.yaw));
      const to = camera.position.clone().addScaledVector(dir, THREE.MathUtils.clamp(-e.deltaY * 0.03, -4, 4));
      to.x = THREE.MathUtils.clamp(to.x, -width / 2 + 2, width / 2 - 2);
      to.z = THREE.MathUtils.clamp(to.z, -depth / 2 + 3, depth / 2 - 2);
      glide.current = { from: camera.position.clone(), to, t: 0.5 };
    };
    // Ignore keys typed into form fields (arrows there change the guest count).
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest?.('input, select, textarea');
    const kd = (e: KeyboardEvent) => {
      if (typing(e)) return;
      keys.current[e.key.toLowerCase()] = true;
      if (e.key.startsWith('Arrow')) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => (keys.current[e.key.toLowerCase()] = false);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('wheel', wheel);
      glide.current = null;
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      keys.current = {};
    };
  }, [view, gl, camera, width, depth]);

  useFrame((_, dt) => {
    if (frozen) return; // photo mode: camera must not move while path tracing
    const a = anim.current;
    if (a) {
      a.t = Math.min(1, a.t + dt / 1.1);
      const e = a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2;
      camera.position.lerpVectors(a.fromP, a.toP, e);
      const tgt = new THREE.Vector3().lerpVectors(a.fromT, a.toT, e);
      if (controls.current) controls.current.target.copy(tgt);
      camera.lookAt(tgt);
      if (a.t >= 1) anim.current = null;
      return;
    }
    if (view === 'walk') {
      const k = keys.current;
      const f = (k['w'] || k['arrowup'] ? 1 : 0) - (k['s'] || k['arrowdown'] ? 1 : 0) + walkInput.forward;
      const turn = (k['d'] || k['arrowright'] ? 1 : 0) - (k['a'] || k['arrowleft'] ? 1 : 0) + walkInput.turn;
      look.current.yaw += turn * dt * 1.3;
      const { yaw, pitch } = look.current;
      const dir = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
      const g = glide.current;
      if (g) {
        g.t = Math.min(1, g.t + dt / 0.9);
        const e = 1 - (1 - g.t) ** 3;
        camera.position.lerpVectors(g.from, g.to, e);
        if (g.t >= 1 || f || turn) glide.current = null;
      }
      camera.position.addScaledVector(dir, f * dt * 9);
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -width / 2 + 2, width / 2 - 2);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -depth / 2 + 3, depth / 2 - 2);
      camera.position.y = EYE;
      camera.lookAt(camera.position.x + dir.x, EYE - Math.tan(pitch), camera.position.z + dir.z);
      return;
    }
    if (view !== 'overview') {
      // Keep the camera inside the room (ceiling is shown).
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -width / 2 + 1, width / 2 - 1);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -depth / 2 + 1, depth / 2 - 1);
      camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.5, 12.4);
    }
  });

  return (
    <OrbitControls
      ref={controls as never}
      makeDefault
      enabled={view !== 'walk' && !anim.current && !frozen}
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={view === 'overview' ? Math.PI * 0.45 : Math.PI * 0.62}
      minDistance={3}
      maxDistance={view === 'overview' ? 260 : 80}
    />
  );
}
