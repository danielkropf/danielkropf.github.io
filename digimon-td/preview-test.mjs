// Inspect the exact local preview surface. No repository writes or remote requests.
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, posix } from 'node:path';
import assert from 'node:assert/strict';
import { createPreviewServer, previewFiles } from './preview-server.mjs';
import { babies, SPECIES, ENEMY_CATALOG } from './engine-v3.js';

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.ttf': 'font/ttf', '.txt': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const server = createPreviewServer().listen(0, '127.0.0.1');
if (!server.listening) await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + '/digimon-td/';
const manifest = [];
try {
  const { version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
  const visited = new Set();
  const active = new Set();
  const visual = /^(?:ui\/.*\.(?:css|js)|v3\.css|(?:game|controls|ui)-v3\.js)$/;
  const dependencies = async (name) => {
    if (visited.has(name)) return;
    visited.add(name);
    assert(previewFiles.includes(name), 'Missing dependency ' + name);
    if (extname(name) === '.ttf') return;
    const body = await readFile(new URL(name, import.meta.url), 'utf8');
    if (name === 'index.html') assert(body.includes('Teste ' + version + '<'));
    const pattern = {
      '.html': /(?:src|href)=["']([^"']+)["']/g,
      '.js': /\b(?:from|import)\s*["'](\.\.?\/[^"']+)["']/g,
      '.css': /url\(['"]?([^'")]+)['"]?\)/g,
    }[extname(name)];
    if (pattern) {
      for (const [, path] of body.matchAll(pattern)) {
        const resource = new URL(path, url + name);
        const next = posix.join(posix.dirname(name), path.split(/[?#]/,1)[0]);
        if (visual.test(next)) {
          assert.equal(resource.search, '?v=' + version, 'Update visual release in '+name+' → '+next);
          active.add(next);
        }
        if (extname(next) in types && !['.webp', '.png'].includes(extname(next))) await dependencies(next);
        else assert(previewFiles.includes(next), 'Missing asset ' + next);
      }
    }
  };
  await dependencies('index.html');
  await dependencies('legacy.html');
  for (const id of [...Object.keys(SPECIES), ...Object.keys(ENEMY_CATALOG)])
    assert(previewFiles.includes('assets/sprites/' + id + '.png'), id);
  for (const id of babies) assert(previewFiles.includes('assets/eggs/' + id + '.png'), id);
  for (const path of previewFiles) {
    if (!path.startsWith('assets/')) assert(visited.has(path), 'Unreferenced file ' + path);
    const response = await fetch(url + path + (active.has(path) ? '?v=' + version : ''));
    assert.equal(response.status, 200, path);
    assert(response.headers.get('content-type').startsWith(types[extname(path)]));
    assert(response.headers.get('content-security-policy').includes("connect-src 'none'"));
    const contents = Buffer.from(await response.arrayBuffer());
    assert.deepEqual(contents, await readFile(new URL(path, import.meta.url)));
    assert(contents.length > 0);
    manifest.push({ path, bytes: contents.length, sha256: createHash('sha256').update(contents).digest('hex') });
  }
  for (const entry of [origin, url]) {
    assert.equal((await fetch(entry)).status, 200);
    assert.equal((await fetch(entry, { method: 'HEAD' })).status, 200);
    assert.equal((await fetch(entry, { method: 'POST' })).status, 404);
  }
  for (const path of ['README.md', 'AGENTS.md', 'package.json', 'cloud-schema.sql', 'docs/DECISOES.md',
    'local/qa-033/escopo.txt', 'assets/source/pack.py', 'ui/fonts/other.txt', 'docs/design/tokens.css', 'assets/sprites/unknown.png', 'browser-v3.mjs'])
    assert.equal((await fetch(url + path)).status, 404, path);
  if (process.argv.includes('--manifest')) console.log(JSON.stringify({ version, files: manifest }, null, 2));
  else console.log('PASS', version, manifest.length, 'files, active and legacy entry points, assets and private exclusions');
} finally {
  server.close();
}
