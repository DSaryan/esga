import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

/**
 * Serves the setup photos in generated/360/ at /photos/<file>, plus
 * /photos/index.json ({file: version}). In dev, adding or replacing a photo
 * tells the page to pick it up; in a build the photos are copied to dist/photos/.
 */
function photosPlugin(): Plugin {
  const dir = fileURLToPath(new URL('./generated/360', import.meta.url));
  const isPhoto = (f: string) => /^[\w.-]+\.(jpe?g|png|webp)$/i.test(f);
  const list = (): Record<string, number> => {
    try {
      return Object.fromEntries(readdirSync(dir).filter(isPhoto).map((f) => [f, Math.round(statSync(join(dir, f)).mtimeMs)]));
    } catch {
      return {};
    }
  };
  const TYPE: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  return {
    name: 'photos',
    configureServer(server) {
      server.watcher.add(dir);
      const changed = (file: string) => file.startsWith(dir) && server.ws.send({ type: 'custom', event: 'photos:changed' });
      server.watcher.on('add', changed).on('change', changed).on('unlink', changed);
      server.middlewares.use('/photos', (req, res, next) => {
        const name = decodeURIComponent((req.url ?? '/').split('?')[0].replace(/^\//, ''));
        if (name === 'index.json') {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          return res.end(JSON.stringify(list()));
        }
        if (!isPhoto(name)) return next();
        const file = join(dir, name);
        if (!existsSync(file)) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader('Content-Type', TYPE[name.split('.').pop()!.toLowerCase()]);
        createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      const photos = list();
      for (const f of Object.keys(photos)) this.emitFile({ type: 'asset', fileName: `photos/${f}`, source: readFileSync(join(dir, f)) });
      this.emitFile({ type: 'asset', fileName: 'photos/index.json', source: JSON.stringify(photos) });
    },
  };
}

/**
 * Dev-only: POST a data URL to /__snapshot to save the canvas as a file in a
 * temp folder (used to review photo-mode renders). Not part of the build.
 */
function snapshotPlugin(): Plugin {
  return {
    name: 'snapshot',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__snapshot', (req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const { name, data } = JSON.parse(body) as { name: string; data: string };
          // Outside the project so the dev server's watcher doesn't reload the page.
          const dir = process.env.SNAPSHOT_DIR ?? join(tmpdir(), 'esga-snapshots');
          mkdirSync(dir, { recursive: true });
          const file = join(dir, name.replace(/[^a-z0-9._-]/gi, '_'));
          writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
          res.end(file);
        });
      });
    },
  };
}

/**
 * Dev-only: the venue's own inventory of 3D pieces and saved designs.
 *
 *   POST /api/to3d?name=&kind=   an image (rebuilt in 3D by TRELLIS on a Hugging Face Space,
 *                                with the HF_TOKEN in .env.local, never sent to the browser)
 *                                or a .glb; saved to the inventory and returned
 *   GET  /api/library            every saved piece          PATCH / DELETE /api/library/<id>
 *   GET  /api/designs            every saved design         POST   /api/designs   DELETE /api/designs/<id>
 *
 * Files live in generated/models/ (<hash>.glb, <hash>.jpg, library.json, designs.json)
 * and are served at /models/<file>, so a piece is made once and reused for every customer.
 */
function to3dPlugin(): Plugin {
  const dir = fileURLToPath(new URL('./generated/models', import.meta.url));
  const libFile = join(dir, 'library.json');
  const designFile = join(dir, 'designs.json');
  const readJson = <T,>(f: string, fallback: T): T => {
    try {
      return JSON.parse(readFileSync(f, 'utf8')) as T;
    } catch {
      return fallback;
    }
  };
  const writeJson = (f: string, v: unknown) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(f, JSON.stringify(v, null, 2));
  };
  type Piece = { id: string; name: string; kind: string; url: string; thumb: string | null; created: number };
  type Design = { id: string; name: string; layoutKey: string; edits: unknown; created: number };
  const token = () => {
    try {
      return readFileSync(fileURLToPath(new URL('./.env.local', import.meta.url)), 'utf8').match(/^\s*HF_TOKEN\s*=\s*"?([^"\n]+)"?\s*$/m)?.[1].trim();
    } catch {
      return undefined;
    }
  };
  const running = new Map<string, Promise<void>>();
  async function generate(image: Buffer, out: string) {
    const { Client, handle_file } = await import('@gradio/client');
    const hf_token = token() as `hf_${string}` | undefined;
    const app = await Client.connect('trellis-community/TRELLIS', hf_token ? { hf_token } : {});
    await app.predict('/start_session', {}).catch(() => {});
    const pre = await app.predict('/preprocess_image', { image: handle_file(new Blob([image])) });
    const r = await app.predict('/generate_and_extract_glb', {
      image: (pre.data as unknown[])[0],
      multiimages: [],
      seed: 0,
      ss_guidance_strength: 7.5,
      ss_sampling_steps: 12,
      slat_guidance_strength: 3,
      slat_sampling_steps: 12,
      multiimage_algo: 'stochastic',
      mesh_simplify: 0.95,
      texture_size: 1024,
    });
    const files = r.data as ({ url?: string } | null)[];
    const url = files[1]?.url ?? files[2]?.url;
    if (!url) throw new Error('The 3D service returned no model');
    const res = await fetch(url, { headers: hf_token ? { Authorization: `Bearer ${hf_token}` } : {} });
    if (!res.ok) throw new Error(`Could not download the model (${res.status})`);
    writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  }
  const readBody = (req: import('node:http').IncomingMessage, limit: number) =>
    new Promise<Buffer | null>((resolve) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size <= limit) chunks.push(c);
      });
      req.on('end', () => resolve(size > limit ? null : Buffer.concat(chunks)));
    });
  const reply = (res: import('node:http').ServerResponse, code: number, body: unknown) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  return {
    name: 'to3d',
    apply: 'serve',
    configureServer(server) {
      server.watcher.unwatch(dir);
      server.middlewares.use('/models', (req, res, next) => {
        const name = (req.url ?? '/').split('?')[0].replace(/^\//, '');
        const file = join(dir, name);
        if (!/^[a-f0-9]{16}\.(glb|jpg)$/.test(name) || !existsSync(file)) return next();
        res.setHeader('Content-Type', name.endsWith('.glb') ? 'model/gltf-binary' : 'image/jpeg');
        res.setHeader('Cache-Control', 'max-age=31536000, immutable');
        createReadStream(file).pipe(res);
      });

      server.middlewares.use('/api/library', async (req, res) => {
        const lib = readJson<Piece[]>(libFile, []);
        if (req.method === 'GET') return reply(res, 200, lib);
        const id = (req.url ?? '').replace(/^\//, '').split('?')[0];
        if (req.method === 'DELETE' && id) {
          writeJson(libFile, lib.filter((p) => p.id !== id));
          return reply(res, 200, { ok: true });
        }
        if (req.method === 'PATCH' && id) {
          const body = await readBody(req, 64 * 1024);
          try {
            const patch = JSON.parse(body?.toString() ?? '') as Partial<Piece>;
            const next = lib.map((p) =>
              p.id !== id ? p : { ...p, ...(patch.name ? { name: String(patch.name).slice(0, 60) } : {}), ...(patch.kind && ['chair', 'table', 'decor'].includes(patch.kind) ? { kind: patch.kind } : {}) },
            );
            writeJson(libFile, next);
            return reply(res, 200, next.find((p) => p.id === id) ?? null);
          } catch {
            return reply(res, 400, { error: 'Bad change' });
          }
        }
        reply(res, 405, { error: 'Not allowed' });
      });

      server.middlewares.use('/api/designs', async (req, res) => {
        const designs = readJson<Design[]>(designFile, []);
        if (req.method === 'GET') return reply(res, 200, designs);
        const id = (req.url ?? '').replace(/^\//, '').split('?')[0];
        if (req.method === 'DELETE' && id) {
          writeJson(designFile, designs.filter((d) => d.id !== id));
          return reply(res, 200, { ok: true });
        }
        if (req.method === 'POST') {
          const body = await readBody(req, 2 * 1024 * 1024);
          try {
            const d = JSON.parse(body?.toString() ?? '') as Design;
            if (!d.name || !d.layoutKey || !d.edits) throw new Error();
            const saved: Design = { id: createHash('sha1').update(`${Date.now()}${d.name}`).digest('hex').slice(0, 12), name: String(d.name).slice(0, 80), layoutKey: d.layoutKey, edits: d.edits, created: Date.now() };
            writeJson(designFile, [saved, ...designs]);
            return reply(res, 200, saved);
          } catch {
            return reply(res, 400, { error: 'Bad design' });
          }
        }
        reply(res, 405, { error: 'Not allowed' });
      });

      server.middlewares.use('/api/to3d', async (req, res) => {
        if (req.method !== 'POST') return reply(res, 405, { error: 'Not allowed' });
        const q = new URL(req.url ?? '/', 'http://x').searchParams;
        const body = await readBody(req, 20 * 1024 * 1024);
        if (!body) return reply(res, 413, { error: 'The file is larger than 20 MB.' });
        if (!body.length) return reply(res, 400, { error: 'No file was sent.' });
        const hash = createHash('sha1').update(body).digest('hex').slice(0, 16);
        const out = join(dir, `${hash}.glb`);
        const isGlb = body.subarray(0, 4).toString() === 'glTF';
        mkdirSync(dir, { recursive: true });
        try {
          if (!existsSync(out)) {
            if (isGlb) writeFileSync(out, body);
            else {
              if (!running.has(hash)) running.set(hash, generate(body, out).finally(() => running.delete(hash)));
              await running.get(hash);
            }
          }
          // Keep the reference photo as the inventory picture (browsers show any image type).
          if (!isGlb && !existsSync(join(dir, `${hash}.jpg`))) writeFileSync(join(dir, `${hash}.jpg`), body);
          const lib = readJson<Piece[]>(libFile, []);
          let piece = lib.find((p) => p.id === hash);
          if (!piece) {
            piece = {
              id: hash,
              name: (q.get('name') || 'Untitled piece').replace(/\.[a-z0-9]+$/i, '').slice(0, 60),
              kind: ['chair', 'table', 'decor'].includes(q.get('kind') ?? '') ? q.get('kind')! : 'decor',
              url: `/models/${hash}.glb`,
              thumb: isGlb ? null : `/models/${hash}.jpg`,
              created: Date.now(),
            };
            writeJson(libFile, [piece, ...lib]);
          }
          reply(res, 200, piece);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          server.config.logger.error(`[to3d] ${msg}`);
          reply(res, 502, { error: /quota|GPU/i.test(msg) ? 'The free 3D service is out of GPU time for today. Try again later, pick a piece from the inventory, or upload a .glb model.' : `3D model could not be made: ${msg}` });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), snapshotPlugin(), photosPlugin(), to3dPlugin()],
  server: { port: 5173 },
});
