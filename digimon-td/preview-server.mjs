// Local preview. Never serve reports, raw art, profiles, source documents or fixtures.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const host = '127.0.0.1';
const manifest = JSON.parse(await readFile(new URL('./assets/manifest.json', import.meta.url), 'utf8'));
const files = new Set([
  'index.html',
  'v3.css',
  'ui/tokens.css',
  'ui/componentes.css',
  'ui/arte.js',
  'ui/jogo.css',
  'ui/base.js',
  'ui/colecao.js',
  'ui/aventura.js',
  'ui/combate.js',
  'ui/campo.js',
  'ui/entrada.js',
  'ui/cartas.js',
  'ui/direcao.css',
  'ui/arena.css',
  'ui/album.css',
  'ui/entrada.css',
  'ui/preparo.css',
  'ui/fonts/Oxanium.ttf',
  'ui/fonts/OFL.txt',
  'game-v3.js',
  'controls-v3.js',
  'engine-v3.js',
  'ui-v3.js',
  'rules-v3.js',
  'save-store.js',
  'cloud-sync.js',
  'save-reconcile.js',
  'data.js',
  'legacy.html',
  'style.css',
  'app.js',
  'engine.js',
  'assets/manifest.json',
  'assets/arena.webp',
  'assets/placeholder.png',
]);
for (const value of Object.values(manifest)) {
  if (typeof value === 'string' && /^(eggs|sprites|ui|fx|icons)\/[\w-]+\.(png|webp)$/.test(value))
    files.add('assets/' + value);
}
export const previewFiles = Object.freeze([...files].sort());
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
};

// Simulated tests block all connections, even when a test double fails to install.
export function createPreviewServer({ offline = true, entry = 'index.html' } = {}) {
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.host !== host + ':' + server.address().port || !['GET', 'HEAD'].includes(req.method))
        throw Error();
      const path = new URL(req.url, 'http://' + host).pathname;
      const file = path.replace(/^\/(?:digimon-td\/)?/, '') || entry;
      if (!files.has(file)) throw Error();
      const data = await readFile(new URL(file, import.meta.url));
      const headers = {
        'Content-Type': types[extname(file)],
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      };
      if (offline)
        headers['Content-Security-Policy'] =
          "default-src 'self'; connect-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:";
      res.writeHead(200, headers);
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  return server;
}
