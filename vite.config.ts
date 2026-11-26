import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

export default defineConfig({
  plugins: [react(), snapshotPlugin(), photosPlugin()],
  server: { port: 5173 },
});
