// A chair or table rebuilt in 3D from the customer's reference photo (see
// /api/to3d in vite.config.ts), drawn at every place it was swapped in. The
// model is turned to face the way the layout expects, stood on the floor,
// centred, and scaled to the real piece's size, so it sits exactly where the
// original was and holds up from every angle.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CustomModel } from './edits';
import type { Item } from './Flowers';

interface Loaded {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}
const cache = new Map<string, Promise<Loaded>>();

function load(url: string): Promise<Loaded> {
  if (!cache.has(url))
    cache.set(
      url,
      new GLTFLoader().loadAsync(url).then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const parts: THREE.BufferGeometry[] = [];
        let material: THREE.Material | null = null;
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
          for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'uv' && k !== 'normal') g.deleteAttribute(k);
          if (!g.getAttribute('normal')) g.computeVertexNormals();
          parts.push(g.index ? g.toNonIndexed() : g);
          material ??= ([] as THREE.Material[]).concat(m.material)[0];
        });
        if (!parts.length) throw new Error('The model has no mesh');
        const geometry = parts.length > 1 ? (mergeGeometries(parts) ?? parts[0]) : parts[0];
        // Photo-scanned models carry their colour in a texture: keep it, make it a matte
        // physical surface so it takes the hall's light like the rest of the furniture.
        const src = material as THREE.MeshStandardMaterial | null;
        const mat = new THREE.MeshStandardMaterial({
          map: src?.map ?? null,
          color: src?.map ? '#ffffff' : (src?.color ?? new THREE.Color('#cccccc')),
          roughness: 0.72,
          metalness: 0,
          side: THREE.DoubleSide,
        });
        if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
        return { geometry, material: mat };
      }),
    );
  return cache.get(url)!;
}

/**
 * Geometry normalised for placement: turned by rotY, standing on y = 0, centred.
 * chair: real size, 3 ft tall. table: a unit box (instances scale it to the table's footprint and height).
 * unit: 1 ft tall, true proportions (instances scale it to the height wanted).
 */
type Fit = 'chair' | 'table' | 'unit';
function normalised(src: THREE.BufferGeometry, rotY: number, fit: Fit) {
  const g = src.clone().rotateY(rotY);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const size = b.getSize(new THREE.Vector3());
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  if (fit === 'chair') g.scale(3 / size.y, 3 / size.y, 3 / size.y);
  else if (fit === 'unit') g.scale(1 / size.y, 1 / size.y, 1 / size.y);
  else g.scale(1 / size.x, 1 / size.y, 1 / size.z);
  g.computeBoundingSphere();
  return g;
}

export function CustomInstances({ model, items, fit }: { model: CustomModel; items: Item[]; fit: Fit }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setError(false);
    load(model.url).then(
      (l) => live && setLoaded(l),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, [model.url]);
  const geometry = useMemo(() => (loaded ? normalised(loaded.geometry, model.rotY, fit) : null), [loaded, model.rotY, fit]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    items.forEach((it, i) => im.setMatrixAt(i, it.m));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [items, geometry]);
  if (error || !geometry || !loaded || !items.length) return null;
  return <instancedMesh key={`${items.length}-${geometry.uuid}`} ref={ref} args={[geometry, loaded.material, items.length]} />;
}
