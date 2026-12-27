import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const email = process.env.DIGITD_TEST_EMAIL,
  password = process.env.DIGITD_TEST_PASSWORD;
assert(email && password, 'Use an isolated disposable fixture account');
import os from 'node:os';
const root = process.cwd(),
  temp = await fs.realpath(os.tmpdir()),
  profile = await fs.mkdtemp(path.join(temp, 'digitd-cloud-'));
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
  assert(port);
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
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const wait = async (expr) => {
    for (let i = 0; i < 75; i++) {
      if (await js(expr)) return;
      await sleep(200);
    }
    throw Error(
      'Timeout ' +
        expr +
        ' ' +
        (await js('document.querySelector("#modalContent")?.innerText?.slice(0,300)')),
    );
  };
  const click = (selector) => js('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const signin = async () => {
    await click('#save');
    await wait('!!document.querySelector("#cloudEmail")');
    await js(
      'document.querySelector("#cloudEmail").value=' +
        JSON.stringify(email) +
        ';document.querySelector("#cloudPassword").value=' +
        JSON.stringify(password),
    );
    await click('[data-act=cloud-login]');
  };
  const clean = async () => {
    await cdp('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    await cdp('Storage.clearDataForOrigin', { origin: url, storageTypes: 'all' });
    await cdp('Page.navigate', { url });
    await wait('!!document.querySelector("[data-act=new]")');
  };
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await clean();
  await signin();
  await wait('!!document.querySelector("[data-act=resume]")&&!document.querySelector("dialog").open');
  const owner = await js('JSON.parse(localStorage.getItem("digitd-cloud-session-v1")).user.id');
  assert(owner);
  const readSlot = (prefix = 'digitd-gdd-v1:') =>
    js('JSON.parse(localStorage.getItem(' + JSON.stringify(prefix + owner) + '))');
  const remote = await readSlot();
  assert.equal(remote.run.wave, 1);
  await click('#save');
  assert.equal(await js('document.querySelector("#syncStatus").textContent'), 'Sincronizado');
  await click('#closeModal');
  await clean();
  await click('[data-act=new]');
  await click('[data-act=egg]');
  const local = await js('JSON.parse(localStorage.getItem("digitd-gdd-v1"))');
  assert.notEqual(local.run.id, remote.run.id);
  // Stage an independent offline copy of this fixture, distinct from the guest.
  await js(
    'localStorage.setItem(' +
      JSON.stringify('digitd-gdd-v1:' + owner) +
      ',JSON.stringify({...JSON.parse(localStorage.getItem("digitd-gdd-v1")),owner:' +
      JSON.stringify(owner) +
      '}))',
  );
  await signin();
  await wait('!!document.querySelector("[data-act=cloud-choose-local]")');
  await click('[data-act=cloud-choose-remote]');
  await wait('!!document.querySelector("[data-act=resume]")&&!document.querySelector("dialog").open');
  assert.equal((await readSlot()).run.id, remote.run.id);
  assert((await readSlot('digitd-save-backups-v1:')).some((b) => b.payload.run.id === local.run.id));
  assert.equal(await js('JSON.parse(localStorage.getItem("digitd-gdd-v1")).run.id'), local.run.id);
  await cdp('Page.reload');
  await wait('!!document.querySelector("[data-act=resume]")&&!document.querySelector("dialog").open');
  assert.equal((await readSlot()).run.id, remote.run.id);
  assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
  console.log(
    'PASS real browser, mobile viewport: authenticated remote resume, divergent save choice, recovery copy, refresh',
  );
} finally {
  ws?.close();
  chrome.kill();
  server.close();
  await sleep(1000);
  assert.equal(path.dirname(await fs.realpath(profile)), temp);
  assert(path.basename(profile).startsWith('digitd-cloud-'));
  try {
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  } catch (e) {
    console.warn('Temporary browser profile cleanup needed:', profile, e.code);
  }
}
