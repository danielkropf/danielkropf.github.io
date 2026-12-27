// Local preview. Never serve reports, raw art, profiles, source documents or fixtures.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const host = '127.0.0.1';
const port = Number(process.env.DIGITD_PORT || 8032);
const files = new Set([
  'index.html',
  'v3.css',
  'game-v3.js',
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
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
};

export const server=createServer(async (req, res) => {
  try {
    if (req.headers.host !== host + ':' + port || !['GET', 'HEAD'].includes(req.method)) throw Error();
    const path = new URL(req.url, 'http://' + host).pathname;
    const file = path.replace(/^\/(?:digimon-td\/)?/, '') || 'index.html';
    if (!files.has(file) && !/^assets\/(eggs|sprites|ui|fx|icons)\/[\w-]+\.(png|webp)$/.test(file))
      throw Error();
    const data = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(port, host, () => console.log('DigiTD local · http://' + host + ':' + port + '/digimon-td/'));
