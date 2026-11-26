// Procedural canvas textures, so the prototype needs no external image assets.
import * as THREE from 'three';
import type { Theme } from './themes';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finish(c: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Carpet for a theme; one tile = 16 ft. */
export function carpetTexture(theme: Theme): THREE.CanvasTexture {
  const S = 1024;
  const [c, g] = canvas(S, S);
  const { base, motif, accent, pattern } = theme.carpet;
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const r = rng(7);
  // Wool noise
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.025 + r() * 0.03})`;
    g.fillRect(r() * S, r() * S, 2, 2);
  }
  if (pattern === 'damask') drawDamask(g, S, motif, accent);
  else if (pattern === 'geometric') drawGeometric(g, S, motif, accent);
  else if (pattern === 'plain') drawPlain(g, S, motif, accent, r);
  else drawFloral(g, S, base, motif, accent, r);
  return finish(c);
}

/** Repeating damask medallions on a diamond grid. */
function drawDamask(g: CanvasRenderingContext2D, S: number, motif: string, accent: string) {
  const n = 6; // medallions per tile edge (one every ~2.7 ft)
  const cs = S / n;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      for (const [ox, oy, big] of [
        [0, 0, true],
        [0.5, 0.5, false],
      ] as const) {
        const x = (i + ox) * cs;
        const y = (j + oy) * cs;
        const rad = big ? cs * 0.3 : cs * 0.14;
        g.save();
        g.translate(x, y);
        g.fillStyle = big ? motif : accent;
        g.globalAlpha = big ? 0.5 : 0.4;
        for (let k = 0; k < 4; k++) {
          g.rotate(Math.PI / 2);
          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(rad * 0.5, -rad * 0.2, rad * 0.9, -rad * 0.5, rad, 0);
          g.bezierCurveTo(rad * 0.9, rad * 0.5, rad * 0.5, rad * 0.2, 0, 0);
          g.fill();
          g.beginPath();
          g.ellipse(rad * 0.62, rad * 0.62, rad * 0.22, rad * 0.1, Math.PI / 4, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        g.restore();
      }
    }
  g.strokeStyle = accent;
  g.globalAlpha = 0.35;
  g.lineWidth = 2;
  for (let k = -n; k <= 2 * n; k++) {
    g.beginPath();
    g.moveTo(k * cs, 0);
    g.lineTo(k * cs + S, S);
    g.moveTo(k * cs, S);
    g.lineTo(k * cs + S, 0);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Interlocking lattice with small diamonds at the joints. */
function drawGeometric(g: CanvasRenderingContext2D, S: number, motif: string, accent: string) {
  const n = 8; // 2 ft cells
  const cs = S / n;
  g.lineWidth = 6;
  g.strokeStyle = motif;
  g.globalAlpha = 0.7;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const x = i * cs;
      const y = j * cs;
      g.beginPath();
      g.moveTo(x, y - cs / 2);
      g.lineTo(x + cs / 2, y);
      g.lineTo(x, y + cs / 2);
      g.lineTo(x - cs / 2, y);
      g.closePath();
      g.stroke();
    }
  g.fillStyle = accent;
  g.globalAlpha = 0.85;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const x = (i + 0.5) * cs;
      const y = (j + 0.5) * cs;
      g.beginPath();
      g.moveTo(x, y - cs * 0.12);
      g.lineTo(x + cs * 0.12, y);
      g.lineTo(x, y + cs * 0.12);
      g.lineTo(x - cs * 0.12, y);
      g.closePath();
      g.fill();
    }
  g.globalAlpha = 1;
}

/** Near-plain wool with a faint tonal fleck. */
function drawPlain(g: CanvasRenderingContext2D, S: number, motif: string, accent: string, r: () => number) {
  // Large soft tonal variation, like light pile shading on a real carpet.
  for (let i = 0; i < 60; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 80 + r() * 220;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) g.fillRect(x - rad + dx, y - rad + dy, rad * 2, rad * 2);
  }
  // Tone-on-tone trellis, barely visible, so the floor never reads as flat paint.
  g.strokeStyle = motif;
  g.globalAlpha = 0.18;
  g.lineWidth = 3;
  const cs = S / 8;
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 8; j++) {
      const x = i * cs;
      const y = j * cs;
      g.beginPath();
      g.ellipse(x, y, cs * 0.5, cs * 0.28, Math.PI / 4, 0, Math.PI * 2);
      g.stroke();
    }
  g.globalAlpha = 1;
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = r() < 0.5 ? motif : accent;
    g.globalAlpha = 0.12;
    g.fillRect(r() * S, r() * S, 2.5, 1.2);
  }
  g.globalAlpha = 1;
}

let pileNormal: THREE.Texture | null = null;
/** Cut-pile carpet normal map: fine fibre noise (one tile ≈ 2 ft). */
export function carpetNormal(): THREE.Texture {
  if (pileNormal) return pileNormal;
  const S = 512;
  const r = rng(21);
  // height field: fibre tufts
  const h = new Float32Array(S * S);
  for (let i = 0; i < 26000; i++) {
    const cx = Math.floor(r() * S);
    const cy = Math.floor(r() * S);
    const rad = 1 + r() * 2.2;
    const amp = 0.4 + r() * 0.6;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > rad) continue;
        const x = (cx + dx + S) % S;
        const y = (cy + dy + S) % S;
        h[y * S + x] += amp * (1 - d / rad);
      }
  }
  const [c, g] = canvas(S, S);
  const img = g.createImageData(S, S);
  const at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * 0.9;
      const ny = (at(x, y - 1) - at(x, y + 1)) * 0.9;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * S + x) * 4;
      img.data[i] = (nx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  pileNormal = finish(c, 1, 1, false);
  return pileNormal;
}

/** House carpet: scattered floral rosettes and vines. */
function drawFloral(g: CanvasRenderingContext2D, S: number, base: string, motif: string, accent: string, r: () => number) {
  const wrapDraw = (x: number, y: number, fn: (x: number, y: number) => void) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) fn(x + dx, y + dy);
  };
  // Vines
  g.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = r() * S;
    const y = r() * S;
    const a = r() * Math.PI * 2;
    const len = 120 + r() * 160;
    wrapDraw(x, y, (x, y) => {
      g.strokeStyle = motif;
      g.globalAlpha = 0.55;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + Math.cos(a) * len * 0.4, y + Math.sin(a + 1) * len * 0.4, x + Math.cos(a - 0.6) * len * 0.8, y + Math.sin(a) * len * 0.8, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
      // leaves
      for (let k = 0; k < 5; k++) {
        const t = (k + 1) / 6;
        g.save();
        g.translate(x + Math.cos(a) * len * t, y + Math.sin(a) * len * t);
        g.rotate(a + (k % 2 ? 0.9 : -0.9));
        g.fillStyle = accent;
        g.globalAlpha = 0.6;
        g.beginPath();
        g.ellipse(9, 0, 11, 4.5, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    });
  }
  g.globalAlpha = 1;
  // Rosettes
  const rosette = (x: number, y: number, rad: number) => {
    const petals = 8;
    for (let ring = 0; ring < 3; ring++) {
      const rr = rad * (1 - ring * 0.3);
      g.fillStyle = ring === 1 ? accent : motif;
      g.globalAlpha = ring === 1 ? 0.7 : 0.85;
      for (let p = 0; p < petals; p++) {
        const a = (p / petals) * Math.PI * 2 + ring * 0.4;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * rr * 0.55, y + Math.sin(a) * rr * 0.55, rr * 0.45, rr * 0.2, a, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = base;
    g.beginPath();
    g.arc(x, y, rad * 0.16, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 14; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 26 + r() * 30;
    wrapDraw(x, y, (x, y) => rosette(x, y, rad));
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * S;
    const y = r() * S;
    wrapDraw(x, y, (x, y) => rosette(x, y, 9 + r() * 6));
  }
}

/** Soft vertical light pool for wall uplighters (white; tinted by material colour). */
let uplightTex: THREE.CanvasTexture | null = null;
export function uplightTexture(): THREE.CanvasTexture {
  if (uplightTex) return uplightTex;
  const [c, g] = canvas(128, 256);
  const img = g.createImageData(128, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 128; x++) {
      const u = (x - 64) / 64;
      const v = 1 - y / 256; // 0 at floor, 1 at top
      const spread = 0.35 + v * 0.65;
      const a = Math.max(0, 1 - (u / spread) ** 2) * Math.pow(1 - v, 1.4) * (0.6 + 0.4 * Math.min(1, v * 6));
      const i = (y * 128 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  g.putImageData(img, 0, 0);
  uplightTex = finish(c);
  return uplightTex;
}

/** Geometric jali (lattice). `hole` colour shows through the cut-outs. */
export function jaliTexture(bar: string, hole: string, cells = 8): THREE.CanvasTexture {
  const S = 512;
  const [c, g] = canvas(S, S);
  g.fillStyle = bar;
  g.fillRect(0, 0, S, S);
  const cs = S / cells;
  g.fillStyle = hole;
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const cx = (i + 0.5) * cs;
      const cy = (j + 0.5) * cs;
      // eight-point star
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const rad = k % 2 ? cs * 0.2 : cs * 0.36;
        g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      g.closePath();
      g.fill();
      // corner diamonds
      g.beginPath();
      g.moveTo(i * cs, j * cs - cs * 0.1);
      g.lineTo(i * cs + cs * 0.1, j * cs);
      g.lineTo(i * cs, j * cs + cs * 0.1);
      g.lineTo(i * cs - cs * 0.1, j * cs);
      g.closePath();
      g.fill();
    }
  return finish(c);
}

/** Projection screen content. */
export function screenTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1600, 900);
  const grad = g.createLinearGradient(0, 0, 0, 900);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#ece9e3');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1600, 900);
  g.textAlign = 'center';
  g.fillStyle = '#4a4440';
  g.font = '600 64px "Cormorant Garamond", Georgia, serif';
  g.fillText('ITC HOTEL', 800, 380);
  g.font = '500 22px Inter, sans-serif';
  g.fillText('R E S P O N S I B L E   L U X U R Y', 800, 425);
  g.strokeStyle = '#b89a5e';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(680, 465);
  g.lineTo(920, 465);
  g.stroke();
  g.fillStyle = '#7d2b49';
  g.font = '600 54px "Cormorant Garamond", Georgia, serif';
  g.fillText('ITC MARATHA', 800, 545);
  g.font = '500 20px Inter, sans-serif';
  g.fillText('M U M B A I', 800, 585);
  return finish(c);
}

/** Carved wood panel (tree-of-life style relief, as seen in the U-shape photo). */
export function carvedWoodTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 384);
  g.fillStyle = '#7a4524';
  g.fillRect(0, 0, 512, 384);
  const r = rng(3);
  g.strokeStyle = '#4a2612';
  g.lineWidth = 3;
  for (let i = 0; i < 70; i++) {
    const x = 30 + r() * 452;
    const y = 30 + r() * 324;
    g.beginPath();
    g.arc(x, y, 6 + r() * 12, r() * 6, r() * 6 + 3);
    g.stroke();
  }
  g.strokeStyle = '#a8673a';
  g.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = 30 + r() * 452;
    const y = 30 + r() * 324;
    g.beginPath();
    g.ellipse(x, y, 7, 3, r() * 3, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = '#3a1d0e';
  g.lineWidth = 14;
  g.strokeRect(7, 7, 498, 370);
  return finish(c);
}

/** Simple framed artwork (muted architectural sketch). */
export function artTexture(seed: number): THREE.CanvasTexture {
  const [c, g] = canvas(300, 380);
  const r = rng(seed);
  g.fillStyle = '#efe7d6';
  g.fillRect(0, 0, 300, 380);
  g.strokeStyle = '#8f8270';
  g.lineWidth = 1.5;
  // a dome + arches, loosely
  g.beginPath();
  g.arc(150, 170, 60 + r() * 10, Math.PI, 0);
  g.stroke();
  for (let i = 0; i < 5; i++) {
    const x = 50 + i * 50;
    g.beginPath();
    g.moveTo(x - 15, 290);
    g.lineTo(x - 15, 230);
    g.arc(x, 230, 15, Math.PI, 0);
    g.lineTo(x + 15, 290);
    g.stroke();
  }
  g.strokeRect(30, 170, 240, 120);
  g.strokeStyle = '#c4a46a';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 290, 370);
  return finish(c);
}
