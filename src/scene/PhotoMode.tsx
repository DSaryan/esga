// Photo mode: renders the current view with a GPU path tracer (global
// illumination, soft shadows, real glass) and lets the user download it.
//
// three-gpu-pathtracer does not read InstancedMesh, so the live scene is first
// flattened into plain meshes (one merged mesh per geometry + material + colour).
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WebGLPathTracer } from 'three-gpu-pathtracer';

export interface PhotoProgress {
  status: 'building' | 'rendering' | 'done' | 'error';
  samples: number;
  target: number;
  message?: string;
}

function photoMaterial(src: THREE.Material, color?: THREE.Color): THREE.Material {
  let m: THREE.Material;
  const basic = src as THREE.MeshBasicMaterial;
  if (basic.isMeshBasicMaterial && basic.map && !src.userData.emitter) {
    // Baked-room surfaces: keep the photo texture, drop the baked light (the
    // path tracer lights them itself).
    m = new THREE.MeshStandardMaterial({ map: basic.map, color: basic.color.clone(), roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  } else if (basic.isMeshBasicMaterial && src.userData.metal) {
    m = new THREE.MeshStandardMaterial({ color: basic.color.clone(), roughness: 0.35, metalness: 1, side: THREE.DoubleSide });
  } else if (basic.isMeshBasicMaterial && !src.userData.emitter && basic.lightMap) {
    m = new THREE.MeshStandardMaterial({ color: basic.color.clone(), roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  } else if (basic.isMeshBasicMaterial) {
    // Unlit materials (flames, bulbs) become light emitters.
    const b = src as THREE.MeshBasicMaterial;
    const c = b.color.clone();
    const peak = Math.max(c.r, c.g, c.b) || 1;
    m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: c.multiplyScalar(1 / peak), emissiveIntensity: (src.userData.emitter ? 3 : 12) * peak, map: null });
  } else m = src.clone();
  if (color && 'color' in m) ((m as THREE.MeshStandardMaterial).color as THREE.Color).multiply(color);
  return m;
}

/**
 * The path tracer merges every mesh into one buffer, so all geometries must
 * share one layout: non-indexed, plain Float32 position / normal / uv only.
 */
function uniform(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const out = new THREE.BufferGeometry();
  const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
    const n = a.count;
    const arr = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) arr[i * size + k] = k < a.itemSize ? a.getComponent(i, k) : 0;
    return new THREE.BufferAttribute(arr, size);
  };
  const pos = src.getAttribute('position');
  out.setAttribute('position', plain(pos, 3));
  const nrm = src.getAttribute('normal');
  if (nrm) out.setAttribute('normal', plain(nrm, 3));
  else out.computeVertexNormals();
  const uv = src.getAttribute('uv');
  out.setAttribute('uv', uv ? plain(uv, 2) : new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  if (src !== g) src.dispose();
  return out;
}

let envTex: THREE.DataTexture | null = null;
/** Small warm sky-to-floor gradient, used only as faint fill (the room is closed). */
function warmEquirect(): THREE.DataTexture {
  if (envTex) return envTex;
  const w = 64;
  const h = 32;
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = top (sky) … 1 = bottom
    const k = 0.35 * (1 - v) + 0.08;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = k * 1.0;
      data[i + 1] = k * 0.9;
      data[i + 2] = k * 0.75;
      data[i + 3] = 1;
    }
  }
  envTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.needsUpdate = true;
  return envTex;
}

/** Flatten the visible scene (instances included) into a static scene for path tracing. */
function flatten(src: THREE.Scene): { scene: THREE.Scene; dispose: () => void } {
  src.updateMatrixWorld(true);
  const out = new THREE.Scene();
  // The path tracer needs an equirect (data) environment, not a PMREM cube.
  out.environment = warmEquirect();
  out.environmentIntensity = 1;
  out.background = new THREE.Color('#0d0b0a');
  const groups = new Map<string, { geo: THREE.BufferGeometry[]; mat: THREE.Material }>();
  const add = (key: string, g: THREE.BufferGeometry, makeMat: () => THREE.Material) => {
    if (!groups.has(key)) groups.set(key, { geo: [], mat: makeMat() });
    groups.get(key)!.geo.push(g);
  };
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();

  src.traverseVisible((o) => {
    if ((o as THREE.Light).isLight) {
      const l = o as THREE.Light;
      if (
        (l as THREE.PointLight).isPointLight ||
        (l as THREE.SpotLight).isSpotLight ||
        (l as THREE.DirectionalLight).isDirectionalLight ||
        (l as THREE.RectAreaLight).isRectAreaLight
      ) {
        const c = l.clone() as THREE.PointLight;
        o.getWorldPosition(c.position);
        o.getWorldQuaternion(c.quaternion);
        out.add(c);
        if ((l as THREE.SpotLight).isSpotLight) {
          const t = new THREE.Object3D();
          (l as THREE.SpotLight).target.getWorldPosition(t.position);
          out.add(t);
          (c as unknown as THREE.SpotLight).target = t;
        }
      }
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    // Photo flower cards are a real-time trick: the path tracer gets the 3D blooms instead.
    const fb = mesh.userData.fallback as { geometry: THREE.BufferGeometry; material: THREE.Material } | undefined;
    const mat = fb ? fb.material : (mesh.material as THREE.Material);
    if (mat.blending === THREE.AdditiveBlending) return; // fake light pools: replaced by real lights
    const geom = fb ? fb.geometry : mesh.geometry;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      const im = mesh as THREE.InstancedMesh;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m4);
        m4.premultiply(im.matrixWorld);
        let key = `${geom.uuid}|${mat.uuid}`;
        let colour: THREE.Color | undefined;
        if (im.instanceColor) {
          im.getColorAt(i, col);
          key += `|${col.getHexString()}`;
          colour = col.clone();
        }
        add(key, uniform(geom).applyMatrix4(m4), () => photoMaterial(mat, colour));
      }
    } else {
      add(`${geom.uuid}|${mat.uuid}`, uniform(geom).applyMatrix4(mesh.matrixWorld), () => photoMaterial(mat));
    }
  });

  const made: THREE.Mesh[] = [];
  for (const { geo, mat } of groups.values()) {
    const merged = geo.length === 1 ? geo[0] : mergeGeometries(geo, false);
    geo.forEach((g) => g !== merged && g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    out.add(mesh);
    made.push(mesh);
  }
  return {
    scene: out,
    dispose: () =>
      made.forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }),
  };
}

/** Mount only while photo mode is on: it takes over rendering of the canvas. */
export function PhotoMode({ target = 128, onProgress }: { target?: number; onProgress: (p: PhotoProgress) => void }) {
  const { gl, scene, camera } = useThree();
  const pt = useRef<WebGLPathTracer | null>(null);
  const ready = useRef(false);
  const last = useRef(0);
  const done = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const prevTone = gl.toneMapping;
    const prevExposure = gl.toneMappingExposure;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.0;
    onProgress({ status: 'building', samples: 0, target });
    const tracer = new WebGLPathTracer(gl);
    // Small tiles keep each frame's GPU work short, so the OS GPU watchdog never
    // resets the context; resolution is capped at ~1.25x CSS pixels.
    tracer.tiles.set(4, 4);
    // Cap the traced image at ~1100 px wide (sharp enough for a proposal,
    // light enough for laptop GPUs).
    const cssW = gl.domElement.width / gl.getPixelRatio();
    tracer.renderScale = Math.min(1, 1100 / (cssW * gl.getPixelRatio()));
    tracer.bounces = 4;
    tracer.transmissiveBounces = 4;
    tracer.filterGlossyFactor = 0.5;
    tracer.minSamples = 1;
    tracer.renderDelay = 0;
    tracer.fadeDuration = 0;
    tracer.dynamicLowRes = false;
    tracer.textureSize.set(512, 512);
    pt.current = tracer;
    if (import.meta.env.DEV) Object.assign(window, { __pt: tracer });
    let flat: ReturnType<typeof flatten> | null = null;
    // Let the overlay paint before the heavy scene build (when visible; hidden
    // tabs throttle timers, so start straight away there).
    const build = () => {
      if (cancelled) return;
      try {
        flat = flatten(scene);
        // Synchronous BVH build (a second or two); the overlay is already showing.
        tracer.setScene(flat.scene, camera);
        if (cancelled) return;
        ready.current = true;
        onProgress({ status: 'rendering', samples: 0, target });
      } catch (e) {
        console.error('[photo]', e);
        onProgress({ status: 'error', samples: 0, target, message: String(e) });
      }
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (document.hidden) {
      const ch = new MessageChannel();
      ch.port1.onmessage = build;
      ch.port2.postMessage(0);
    } else timer = setTimeout(build, 60);
    const lost = (e: Event) => {
      e.preventDefault();
      cancelled = true;
      onProgress({ status: 'error', samples: 0, target, message: 'GPU context lost' });
    };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', lost);
      cancelled = true;
      clearTimeout(timer);
      ready.current = false;
      done.current = false;
      // WebGLPathTracer.dispose() in 0.0.23 touches a missing field; dispose parts directly.
      try {
        tracer.dispose();
      } catch {
        const t = tracer as unknown as Record<string, { dispose?: () => void } | undefined>;
        ['_pathTracer', '_lowResPathTracer', '_quad'].forEach((k) => t[k]?.dispose?.());
      }
      flat?.dispose();
      gl.toneMapping = prevTone;
      gl.toneMappingExposure = prevExposure;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Priority 1: this hook renders the frame instead of R3F.
  useFrame(() => {
    try {
      frame();
    } catch (e) {
      console.error('[photo] frame', e);
      ready.current = false;
      pt.current = null;
      onProgress({ status: 'error', samples: 0, target, message: String(e) });
    }
  }, 1);

  function frame() {
    const tracer = pt.current;
    if (!tracer || !ready.current) {
      gl.render(scene, camera);
      return;
    }
    if (done.current) {
      tracer.pausePathTracing = true;
      tracer.renderSample();
      return;
    }
    tracer.renderSample();
    const n = Math.floor(tracer.samples);
    if (n >= target) {
      done.current = true;
      onProgress({ status: 'done', samples: n, target });
    } else if (n - last.current >= 4) {
      last.current = n;
      onProgress({ status: 'rendering', samples: n, target });
    }
  }

  return null;
}
