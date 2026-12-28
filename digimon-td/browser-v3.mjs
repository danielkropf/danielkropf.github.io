import { once } from 'node:events';
import { createPreviewServer } from './preview-server.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import os from 'node:os';
const root = process.cwd(),
  temp = await fs.realpath(os.tmpdir()),
  profile = await fs.mkdtemp(path.join(temp, 'digitd-browser-'));
const server = createPreviewServer().listen(0, '127.0.0.1');
if (!server.listening) await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + '/digimon-td/';
const artifactDir = path.join(root, 'local', 'browser', new Date().toISOString().replace(/[:.]/g, '-'));
await fs.mkdir(artifactDir, { recursive: true });
const shot = async (cdp, label) => {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(artifactDir, label + '.png'), Buffer.from(data, 'base64'), { flag: 'wx' });
};
console.log('Capturas locais ·', artifactDir);
const chrome = spawn(
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  [
    '--headless=new',
    '--disable-gpu',
    '--disable-background-networking',
    '--disable-sync',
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
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['https://*'] });
  const fresh = async (width, height, mobile = width < 600) => {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
    await cdp('Page.navigate', { url });
    await ready();
  };
  const ready = async () => {
    for (let i = 0; i < 150; i++) {
      if (await js('document.readyState==="complete" && !!document.querySelector("[data-act=new]")')) return;
      await sleep(40);
    }
    throw Error('The menu did not load. ' + JSON.stringify(exceptions));
  };
  const reload = async () => {
    await js('document.body.dataset.leaving="1"');
    await cdp('Page.reload', { ignoreCache: true });
    for (let i = 0; i < 100; i++) {
      await sleep(30);
      if (await js('!!document.body && !document.body.dataset.leaving')) return ready();
    }
    throw Error('Reload timeout');
  };
  const harness = { url, cdp, js, sleep, fresh, reload, shot: (name) => shot(cdp, name) };
  if (process.argv.includes('--ui')) {
    const { testInterface } = await import('./browser-ui-v3-test.mjs');
    await testInterface(harness);
    assert.deepEqual(exceptions, []);
  } else if (process.argv.includes('--controls')) {
    const { controls } = await import('./browser-controls-test.mjs');
    await controls({ ...harness, downloads: path.join(profile, 'downloads') });
    assert.deepEqual(exceptions, []);
  } else if (process.argv.includes('--journeys')) {
    const { journeys } = await import('./browser-journey-test.mjs');
    await journeys(harness);
    assert.deepEqual(exceptions, []);
  } else {
    for (const [w, h, mobile] of [
      [320, 568, true],
      [390, 844, true],
      [1280, 900, false],
    ]) {
      await fresh(w, h, mobile);
      await js('document.querySelector("[data-act=new]").click()');
      await sleep(150);
      assert.equal(await js('document.querySelectorAll("[data-kind=egg]").length'), 3);
      assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true);
      assert(await js('document.querySelector("[data-act=egg]").disabled'));
      await js('document.querySelector("[data-kind=egg][data-egg=botamon]").click()');
      assert(await js('!!document.querySelector("[data-act=egg][data-egg=botamon]:enabled")'));
      await js('document.querySelector("[data-act=egg]").click()');
      assert.equal(await js('document.querySelectorAll(".field-unit").length'), 1);
      await js('document.querySelector("[data-act=advance]").click()');
      await sleep(300);
      assert.equal(await js('!!document.querySelector("#arena")'), true);
      assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true);
      await js('document.querySelector("[data-act=cycle]").click()');
      assert.equal(
        await js('document.querySelector(".ally-aim").getAttribute("aria-label").includes("Inimigo mais distante")'),
        true,
      );
      await js(`{
        document.querySelector('[data-act=pause]').click();
        document.querySelector('#pauseMenu [data-act=team-data]').click();
        document.querySelector('#modal [data-act=details]').click();
      }`);
      assert.equal(await js('document.querySelector("dialog").open'), true);
      await js('document.querySelector("#closeModal").click()');
      assert(await js('document.querySelector("#pauseMenu").open'));
      await js('document.querySelector("#pauseMenu [data-act=pause]").click()');
      await js(
        'document.querySelector("[data-act=speed]").click();document.querySelector("[data-act=speed]").click()',
      );
      assert.equal(await js('document.querySelector("[data-act=speed]").innerText.includes("4")'), true);
      if (w === 390) {
        for (let i = 0; i < 60 && !(await js('!!document.querySelector("[data-act=card]")')); i++)
          await sleep(350);
        assert(await js('!!document.querySelector("[data-act=card]")'), 'first wave did not offer card');
        await shot(cdp, 'prep');
        await js('document.querySelector("[data-kind=card]").click();document.querySelector("[data-act=card]").click()');
        await js('document.querySelector("[data-act=advance]").click()');
        await sleep(300);
      }
      await shot(cdp, 'battle-' + w);
      await js('document.querySelector("[data-act=pause]").click();document.querySelector("#home").click()');
      assert(await js('!!document.querySelector("[data-act=resume]")'));
      await cdp('Page.reload');
      await sleep(350);
      await js('document.querySelector("[data-act=resume]").click()');
      assert(await js('!!document.querySelector("#arena")'));
      await js('document.querySelector("[data-act=pause]").click();document.querySelector("#save").click()');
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
