import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import os from 'node:os';
const root = process.cwd(),
  temp = await fs.realpath(os.tmpdir()),
  profile = await fs.mkdtemp(path.join(temp, 'digitd-browser-'));
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const f = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!f.startsWith(root + path.sep)) throw Error();
    const body = await fs.readFile(f);
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port;
const chrome = spawn(
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
try {
  let port;
  for (let i = 0; i < 100; i++) {
    try {
      port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
      break;
    } catch {
      await sleep(100);
    }
  }
  assert(port, 'Chrome debug port missing');
  const page = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(
    (t) => t.type === 'page',
  );
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  let seq = 0;
  const pending = new Map(),
    exceptions = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        m.error ? p.reject(m.error) : p.resolve(m.result);
      }
    }
    if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails);
  };
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const js = async (expression) => {
    const reply = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (reply.exceptionDetails)
      throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result.value;
  };
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  if (process.argv.includes('--journeys')) {
    const { journeys } = await import('./browser-journey-test.mjs');
    await journeys({ url, cdp, js, sleep });
    assert.deepEqual(exceptions, []);
  } else {
    for (const [w, h, mobile] of [
      [320, 568, true],
      [390, 844, true],
      [1280, 900, false],
    ]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      await cdp('Page.navigate', { url });
      await sleep(400);
      await cdp('Page.navigate', { url: 'about:blank' });
      await sleep(200);
      await cdp('Storage.clearDataForOrigin', { origin: url, storageTypes: 'all' });
      await cdp('Page.navigate', { url });
      await sleep(650);
      await js('document.querySelector("[data-act=new]").click()');
      await sleep(150);
      assert.equal(await js('document.querySelectorAll("[data-act=egg]").length'), 3);
      assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true);
      await js('document.querySelector("[data-act=egg]").click()');
      assert.equal(await js('document.querySelectorAll(".ally").length'), 1);
      await js('document.querySelector("[data-act=advance]").click()');
      await sleep(300);
      assert.equal(await js('!!document.querySelector("canvas")'), true);
      assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true);
      await js('document.querySelector("[data-act=cycle]").click()');
      assert.equal(
        await js('document.querySelector(".ally").innerText.includes("Inimigo mais distante")'),
        true,
      );
      await js('document.querySelector("[data-act=details]").click()');
      assert.equal(await js('document.querySelector("dialog").open'), true);
      await js('document.querySelector("#closeModal").click()');
      await js(
        'document.querySelector("[data-act=speed]").click();document.querySelector("[data-act=speed]").click()',
      );
      assert.equal(await js('document.querySelector("[data-act=speed]").innerText.includes("4")'), true);
      if (w === 390) {
        for (let i = 0; i < 60 && !(await js('!!document.querySelector("[data-act=card]")')); i++)
          await sleep(350);
        assert(await js('!!document.querySelector("[data-act=card]")'), 'first wave did not offer card');
        const screenshot = await cdp('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(root, '.test-v3-prep.png'), Buffer.from(screenshot.data, 'base64'));
        while (await js('!!document.querySelector("[data-act=card]")'))
          await js('document.querySelector("[data-act=card]").click()');
        await js('document.querySelector("[data-act=advance]").click()');
        await sleep(300);
      }
      const screenshot = await cdp('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(root, '.test-v3-' + w + '.png'), Buffer.from(screenshot.data, 'base64'));
      await js('document.querySelector("#home").click()');
      assert(await js('!!document.querySelector("[data-act=resume]")'));
      await cdp('Page.reload');
      await sleep(350);
      await js('document.querySelector("[data-act=resume]").click()');
      assert(await js('!!document.querySelector("canvas")'));
      await js('document.querySelector("#save").click()');
      assert(await js('!!document.querySelector("#saveText")'));
      await js('document.querySelector("#closeModal").click()');
      console.log('PASS viewport', w, h);
    }
    assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
    console.log(
      'PASS browser: egg, battle, targeting, inspect, speed, prep, resume, export UI, no JS exceptions',
    );
  }
} finally {
  ws?.close();
  chrome.kill();
  server.close();
  await sleep(1000);
  assert.equal(path.dirname(await fs.realpath(profile)), temp);
  assert(path.basename(profile).startsWith('digitd-browser-'));
  try {
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  } catch (e) {
    console.warn('Temporary browser profile cleanup needed:', profile, e.code);
  }
}
