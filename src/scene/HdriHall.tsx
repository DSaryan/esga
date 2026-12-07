// A real, empty hall from a 360° HDRI capture. The photo is projected from the
// capture point onto a box the size of the real hall (floor, four walls,
// ceiling), so walls stay flat and upright and the floor perspective holds as
// the camera moves. The same capture lights our furniture (image-based lighting).
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { Venue } from '../data/venues';

export type HdriSpec = NonNullable<Venue['hdri']>;

const vertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/**
 * GLSL: inverseACES(col) undoes three's ACES filmic tone mapping (at uniform
 * `exposure`), so a photo drawn through the post-processing chain comes out as
 * photographed. Needs `uniform float exposure;` declared before it.
 */
export const INVERSE_ACES = /* glsl */ `
  // The photo is already a finished image, but the post-processing chain ends in ACES
  // tone mapping (for the furniture). Undo ACES here so the hall comes out as photographed.
  vec3 inverseRRT(vec3 y) {
    y = clamp(y, 0.0, 0.985);
    vec3 a = 1.0 - 0.983729 * y;
    vec3 b = 0.0245786 - 0.4329510 * y;
    vec3 c = -0.000090537 - 0.238081 * y;
    return (-b + sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a);
  }
  vec3 inverseACES(vec3 col) {
    const mat3 ACESInputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 ACESOutputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    vec3 y = inverse(ACESOutputMat) * col;
    vec3 x = inverseRRT(y);
    return max(inverse(ACESInputMat) * x, 0.0) / (exposure / 0.6);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 capture;
  uniform float rot;
  uniform sampler2D floorTile;
  uniform float useTile;
  uniform vec2 tileOrigin;
  uniform float tileAngle;
  uniform float tilePeriod;
  uniform float exposure;
  uniform float gloss;
  varying vec3 vWorld;
  #define PI 3.141592653589793
  ${INVERSE_ACES}
  void main() {
    vec3 d = normalize(vWorld - capture);
    // World direction -> direction in the panorama's own frame.
    float c = cos(rot), s = sin(rot);
    vec3 p = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
    vec2 uv = vec2(atan(p.z, p.x) / (2.0 * PI) + 0.5, asin(clamp(p.y, -1.0, 1.0)) / PI + 0.5);
    // Mip level from derivatives that do not jump at the wrap seam (u = 0|1):
    // compare u with a copy shifted by half a turn and keep the smaller slope.
    float u2 = fract(uv.x + 0.5);
    vec2 dx = vec2(dFdx(uv.x), dFdx(uv.y)), dy = vec2(dFdy(uv.x), dFdy(uv.y));
    vec2 dx2 = vec2(dFdx(u2), dx.y), dy2 = vec2(dFdy(u2), dy.y);
    if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
    vec3 col = textureGrad(map, uv, dx, dy).rgb;
    if (useTile > 0.5 && vWorld.y < 0.05) {
      // Floor: the photo is soft up close, so take the room's light and colour from a
      // blurred copy of it and the fine pattern from a sharp tile cut from the same floor.
      vec2 q = vWorld.xz - tileOrigin;
      vec2 e1 = vec2(cos(tileAngle), sin(tileAngle)), e2 = vec2(-sin(tileAngle), cos(tileAngle));
      vec2 t = vec2(dot(q, e1), dot(q, e2)) / tilePeriod;
      vec3 detail = texture2D(floorTile, vec2(t.x, 1.0 - t.y)).rgb;
      vec3 mean = textureLod(floorTile, vec2(0.5), 12.0).rgb;
      vec3 light = textureLod(map, uv, 7.0).rgb;
      col = light * detail / max(mean, vec3(1e-3));
    }
    vec3 outCol = inverseACES(col);
    float a = 1.0;
    if (vWorld.y < 0.05) {
      // Polished floor: the mirrored furniture under it shows through, more at grazing
      // angles (Fresnel). Blending gives out*a + mirror*(1-a); dividing by a keeps the
      // floor itself unchanged, so the reflection only adds light.
      vec3 v = normalize(cameraPosition - vWorld);
      float f = pow(1.0 - clamp(v.y, 0.0, 1.0), 5.0);
      a = 1.0 - gloss * mix(0.05, 0.5, f);
      outCol /= a;
    }
    gl_FragColor = vec4(outCol, a);
  }
`;

export function HdriHall({ hdri }: { hdri: HdriSpec }) {
  const { gl, scene, camera, get } = useThree();
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __scene: scene, __three: { camera, controls: () => get().controls } });
  }, [scene, camera, get]);
  useEffect(() => {
    let live = true;
    const rot = THREE.MathUtils.degToRad(hdri.rotation);
    const pmrem = new THREE.PMREMGenerator(gl);
    let env: THREE.Texture | null = null;
    let group: THREE.Group | null = null;
    let bg: THREE.Texture | null = null;
    const prevExposure = gl.toneMappingExposure;
    gl.toneMappingExposure = hdri.exposure;
    const prev = { env: scene.environment, bg: scene.background, envI: scene.environmentIntensity, envR: scene.environmentRotation.clone() };

    new RGBELoader().load(hdri.env, (hdr) => {
      if (!live) return hdr.dispose();
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      env = pmrem.fromEquirectangular(hdr).texture;
      hdr.dispose();
      scene.environment = env;
      scene.environmentIntensity = hdri.envIntensity;
      scene.environmentRotation.set(0, rot, 0);
    });
    let tile: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.load(hdri.floor.tile, (t) => {
      if (!live) return t.dispose();
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = gl.capabilities.getMaxAnisotropy();
      tile = t;
      group?.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
        if (m?.uniforms?.floorTile) {
          m.uniforms.floorTile.value = t;
          m.uniforms.useTile.value = 1;
        }
      });
    });
    loader.load(hdri.background, (tex) => {
      if (!live) return tex.dispose();
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.anisotropy = gl.capabilities.getMaxAnisotropy();
      tex.wrapS = THREE.RepeatWrapping;
      bg = tex;
      const { width, depth, height, centerZ } = hdri.box;
      const make = (side: THREE.Side) => {
        const m = new THREE.ShaderMaterial({
          uniforms: {
            map: { value: tex },
            capture: { value: new THREE.Vector3(0, hdri.height, 0) },
            rot: { value: rot },
            floorTile: { value: tile },
            useTile: { value: tile ? 1 : 0 },
            tileOrigin: { value: new THREE.Vector2(...hdri.floor.origin) },
            tileAngle: { value: THREE.MathUtils.degToRad(hdri.floor.angle) },
            tilePeriod: { value: hdri.floor.period },
            exposure: { value: hdri.exposure },
            gloss: { value: hdri.floor.gloss ?? 0.6 },
          },
          vertexShader: vertex,
          fragmentShader: fragment,
          side,
          transparent: true,
        });
        m.toneMapped = false;
        return m;
      };
      group = new THREE.Group();
      group.name = 'hdri-hall';
      // The hall: seen from inside. BoxGeometry faces are +x, -x, +y, -y, +z, -z; the
      // back (+z) wall is drawn separately so recesses (the mezzanine) can open into it.
      const inside = make(THREE.BackSide);
      const none = new THREE.MeshBasicMaterial({ visible: false });
      const hall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [inside, inside, inside, inside, none, inside]);
      hall.position.set(0, height / 2, centerZ);
      group.add(hall);
      const backZ = centerZ + depth / 2;
      // Back wall pieces between the recess openings (recesses span the full height there).
      const cuts = hdri.recesses.map((r) => [r.x0, r.x1]).sort((a, b) => a[0] - b[0]);
      let from = -width / 2;
      for (const [a, b] of [...cuts, [width / 2, width / 2]]) {
        if (a > from + 0.01) {
          const wall = new THREE.Mesh(new THREE.PlaneGeometry(a - from, height), inside);
          wall.position.set((from + a) / 2, height / 2, backZ);
          wall.rotation.y = Math.PI; // faces into the hall (-z)
          group.add(wall);
        }
        from = Math.max(from, b);
      }
      // Recesses behind the back wall: open towards the hall (their -z face is not drawn).
      for (const r of hdri.recesses) {
        const g = new THREE.BoxGeometry(r.x1 - r.x0, r.y1 - r.y0, r.z1 - r.z0);
        const box = new THREE.Mesh(g, [inside, inside, inside, inside, inside, none]);
        box.position.set((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2);
        group.add(box);
      }
      // Solid things in the hall (the stage platform): seen from outside.
      const solid = make(THREE.FrontSide);
      for (const b of hdri.blocks) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), solid);
        mesh.position.set(b.x, b.h / 2, b.z);
        group.add(mesh);
      }
      // Draw the hall first among see-through things (contact shadows go on top of it).
      group.traverse((o) => (o.renderOrder = -1));
      scene.add(group);
    });
    scene.background = new THREE.Color('#1c1b1a');
    return () => {
      live = false;
      if (group) {
        scene.remove(group);
        group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.geometry.dispose();
            for (const mat of ([] as THREE.Material[]).concat(m.material)) mat.dispose();
          }
        });
      }
      bg?.dispose();
      tile?.dispose();
      env?.dispose();
      pmrem.dispose();
      gl.toneMappingExposure = prevExposure;
      scene.environment = prev.env;
      scene.background = prev.bg;
      scene.environmentIntensity = prev.envI;
      scene.environmentRotation.copy(prev.envR);
    };
  }, [gl, scene, hdri]);
  return null;
}
