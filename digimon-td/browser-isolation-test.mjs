// Node 24+, Chrome. No fixtures, credentials or requests to a real backend.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { createPreviewServer } from './preview-server.mjs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

// Runs before the page's ES modules. A simulated server survives page reloads.
function installMock() {
  if (location.hostname !== '127.0.0.1') return;
  const rows = JSON.parse(sessionStorage.getItem('fake-server') || '{}');
  const mock = (window.mock = {
    rows,
    offline: false,
    dropped: false,
    stale: 0,
    refreshes: 0,
    writes: [],
    errors: [],
    save() {
      sessionStorage.setItem('fake-server', JSON.stringify(rows));
    },
    concurrentEdit(id, target) {
      const row = rows[id];
      row.revision++;
      row.payload.run.team[0].target = target;
      mock.save();
    },
  });
  window.fetch = async (input, options = {}) => {
    const url = new URL(input, location.href);
    const data = options.body ? JSON.parse(options.body) : null;
    const method = options.method || 'GET';
    if (mock.offline || (mock.offlineData && url.pathname.startsWith('/rest/')))
      throw new TypeError('offline-test');
    if (url.pathname === '/auth/v1/token') {
      const id = data.email?.split('@')[0] || data.refresh_token;
      if (data.refresh_token) mock.refreshes++;
      const expires_in = mock.expireLogin && !data.refresh_token ? 1 : 3600;
      return Response.json({ user: { id }, access_token: id, refresh_token: id, expires_in });
    }
    if (url.pathname === '/auth/v1/logout') return Response.json({});
    const id = options.headers?.Authorization?.split(' ')[1];
    const owner = method === 'POST' ? data.user_id : url.searchParams.get('user_id')?.slice(3);
    if (url.pathname !== '/rest/v1/digitd_save' || !['a', 'b'].includes(id) || owner !== id) {
      mock.errors.push('unexpected endpoint or owner');
      return Response.json({}, { status: 403 });
    }
    const row = rows[id];
    if (method === 'GET') return Response.json(row ? [row] : []);
    if (method === 'POST' && row) return Response.json({}, { status: 409 });
    if (method === 'PATCH' && (!row || url.searchParams.get('revision') !== 'eq.' + row.revision)) {
      mock.stale++;
      return Response.json([]);
    }
    if (!['POST', 'PATCH'].includes(method) || data.revision !== (row?.revision || 0) + 1) {
      mock.errors.push('invalid revision');
      return Response.json({}, { status: 400 });
    }
    // A navigation destroys the waiting document. Tests can close it on either
    // side of the mock server's commit, with no timers or real network traffic.
    if (mock.hold === 'before') {
      mock.held = true;
      await new Promise(() => {});
    }
    rows[id] = { ...data, user_id: id };
    mock.writes.push({ id, run: data.payload.run?.id });
    mock.save();
    if (mock.hold === 'after') {
      mock.held = true;
      await new Promise(() => {});
    }
    if (mock.dropped) {
      mock.dropped = false;
      throw new TypeError('response-lost');
    }
    return Response.json([rows[id]]);
  };
  // Seed corrupt bytes AFTER the previous page's pagehide handler.
  const bad = sessionStorage.getItem('bad-save');
  if (bad) {
    localStorage.setItem('digitd-gdd-v1', bad);
    sessionStorage.removeItem('bad-save');
  }
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (this === localStorage &&
      ((mock.quota && key === 'digitd-gdd-v1') || (mock.blockKey && key.startsWith(mock.blockKey))))
      throw new DOMException('quota-test', 'QuotaExceededError');
    return setItem.call(this, key, value);
  };
}

async function connect(browser, profile, targetId) {
  let port;
  for (let i = 0; i < 150 && !port; i++) {
    assert.equal(browser.exitCode, null, 'Chrome exited before opening a test tab');
    try {
      port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
    } catch {
      await sleep(100);
    }
  }
  assert(port, 'Chrome debugging port missing');
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const page = tabs.find((t) => t.type === 'page' && (!targetId || t.id === targetId));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  const pending = new Map(),
    exceptions = [];
  let seq = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.method === 'Runtime.exceptionThrown') exceptions.push(msg.params.exceptionDetails.text);
    const p = pending.get(msg.id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(msg.id);
    if (msg.error) p.reject(Error(msg.error.message));
    else p.resolve(msg.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => reject(Error('Timeout ' + method)), 10000);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const js = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails)
      throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installMock.toString() + ')()' });
  return { ws, js, send, exceptions };
}

function driver({ js, send, exceptions }, desktop) {
  const wait = async (expression, attempts = 100) => {
    for (let i = 0; i < attempts; i++) {
      if (await js(expression)) return;
      await sleep(50);
    }
    throw Error(
      'Timeout ' +
        expression +
        ' / ' +
        (await js('(document.querySelector("dialog[open]") || document.body).innerText.slice(0,500)')),
    );
  };
  const el = (selector) => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const click = async (selector) => {
    const node = el(selector);
    await wait(node + ' && !' + node + '.disabled');
    await js(node + '.click()');
  };
  const act = async (action, attrs = '') => {
    const exists = (selector) => js('!!'+el(selector));
    const jump = dest => click('[data-act=jump][data-jump='+dest+']');
    if (action === 'cycle' && !await exists('[data-act=cycle]')) await jump('partners');
    if (['egg','card','buy'].includes(action)) {
      if (await exists('#partners') || (action!=='buy' && await exists('#shop'))) await jump('decisions');
      if (action==='egg' && await exists('[data-jump=eggs]')) await jump('eggs');
      if (action==='buy' && !await exists('#shop')) await jump('shop');
      const selector = '[data-act=preview][data-kind=' + action + ']' + attrs;
      await click(selector);
      assert(await exists(selector+'[aria-pressed=true]'));
      return click('[data-act='+action+']');
    }
    return click('[data-act=' + action + ']'+attrs);
  };
  const read = (uid = '', backup = false) => {
    const key = (backup ? 'digitd-save-backups-v1' : 'digitd-gdd-v1') + (uid ? ':' + uid : '');
    return js('JSON.parse(localStorage.getItem(' + JSON.stringify(key) + '))');
  };
  const open = async () => {
    if (await js('document.querySelector("#modal").open')) return;
    if (await js('!!document.querySelector("#arena") && !document.querySelector("#pauseMenu").open')) await act('pause');
    if (await js('!!document.querySelector("#partners")')) await click('#partners [data-jump=decisions]');
    if (await js('!!document.querySelector("[data-act=prep-menu]")')) await act('prep-menu');
    await click('#save');
  };
  const close = async () => {
    if (await js('document.querySelector("dialog").open')) await click('#closeModal');
  };
  const login = async (uid) => {
    await open();
    await wait('!!document.querySelector("#cloudEmail")');
    await js(
      'document.querySelector("#cloudEmail").value=' +
        JSON.stringify(uid + '@example.invalid') +
        ';document.querySelector("#cloudPassword").value="mock-only"',
    );
    await act('cloud-login');
  };
  const logout = async () => {
    await open();
    await act('cloud-logout');
    await wait('!!document.querySelector("#cloudEmail")');
    await close();
  };
  const sync = async () => {
    await open();
    await act('cloud-load');
  };
  const newRun = async () => {
    await close();
    await act('new');
    await wait('document.querySelectorAll("[data-kind=egg]").length===3');
    await act('egg','[data-egg=botamon]');
  };
  const navigate = async (url = desktop) => {
    await send('Page.navigate', { url: 'about:blank' });
    await wait('location.href==="about:blank"');
    await send('Page.navigate', { url });
    await wait('!!document.querySelector("[data-act=new]")');
  };
  return { js, send, exceptions, wait, el, click, act, read, open, close, login, logout, sync, newRun, navigate };
}

async function scenarios({ js, send, exceptions, wait, click, act, read, open, close, login, logout, sync, newRun, navigate }, desktop, mobile) {
  await navigate();
  await newRun();
  const guest = (await read()).run.id;
  await login('a');
  await wait('!!document.querySelector("[data-act=guest-skip]")');
  assert.equal(await js('mock.writes.length'), 0, 'guest cannot be uploaded before consent');
  await act('guest-skip');
  await newRun();
  const first = (await read('a')).run;
  assert.notEqual(first.id, guest);
  await wait('mock.rows.a?.payload.run?.phase === "prep"');
  assert.equal(await js('mock.rows.a.payload.run.id'), first.id);
  assert.equal((await read()).run.id, guest);
  console.log('PASS separate guest and account A, no automatic adoption');

  await js('mock.offline=true');
  await act('cycle');
  await wait('!!document.querySelector("#saveStatus")?.innerText.trim()');
  assert.equal((await read('a')).run.team[0].target, 1);
  assert.equal(await js('mock.rows.a.payload.run.team[0].target'), 0);
  await js('mock.offline=false');
  await sync();
  await wait('mock.rows.a.payload.run.team[0].target===1');
  await close();
  if (await js('!!document.querySelector("[data-act=resume]")')) await act('resume');
  await js('mock.dropped=true');
  await act('cycle');
  await wait('mock.rows.a.payload.run.team[0].target===2');
  const accepted = await js('mock.rows.a.revision');
  await sync();
  await wait(
    '!document.querySelector("dialog").open || document.querySelector("#syncStatus")?.innerText.includes("Sincronizado")',
  );
  assert.equal(await js('mock.rows.a.revision'), accepted, 'lost acknowledgement must not duplicate a write');
  console.log('PASS offline changes and lost response recover without duplicate write');

  for (const choice of ['remote', 'local']) {
    await close();
    if (await js('!!document.querySelector("[data-act=resume]")')) await act('resume');
    const target = choice === 'remote' ? 5 : 1;
    await js('mock.concurrentEdit("a",' + target + '); mock.stale=0');
    await act('cycle');
    const local = (await read('a')).run.team[0].target;
    assert.notEqual(local, target);
    await wait('mock.stale>0');
    await sync();
    await wait('!!document.querySelector("[data-act=cloud-choose-remote]")');
    assert.equal(await js('mock.rows.a.payload.run.team[0].target'), target);
    await act('cloud-choose-' + choice);
    await wait('!document.querySelector("dialog").open');
    const expected = choice === 'remote' ? target : local;
    assert.equal((await read('a')).run.team[0].target, expected);
    assert.equal(await js('mock.rows.a.payload.run.team[0].target'), expected);
    const backups = (await read('a', true)).map((b) => b.payload.run?.team?.[0]?.target);
    assert(backups.includes(local) && backups.includes(target), 'both versions should be recoverable');
    console.log('PASS stale revision, explicit ' + choice + ' choice, two recovery copies');
  }
  await logout();
  assert.equal((await read()).run.id, guest);
  await login('b');
  await wait('!!document.querySelector("[data-act=guest-copy]")');
  assert.equal(await js('mock.writes.filter(w=>w.id==="b").length'), 0);
  await act('guest-copy');
  await wait('mock.rows.b?.payload.run?.id===' + JSON.stringify(guest));
  assert.equal((await read('b')).run.id, guest);
  assert.equal(
    await js('mock.writes.some(w=>w.id==="b" && w.run===' + JSON.stringify(first.id) + ')'),
    false,
  );
  await close();
  await open();
  assert.equal(await js('document.querySelectorAll("[data-act=backup-export]").length'), 0);
  await logout();
  await login('a');
  await wait('!!document.querySelector("[data-act=resume]") && !document.querySelector("dialog").open');
  await open();
  assert.equal(await js('JSON.parse(document.querySelector("#saveText").value).run.id'), first.id);
  assert((await js('document.querySelectorAll("[data-act=backup-export]").length')) >= 2);
  await logout();
  assert.deepEqual(await js('mock.errors'), []);
  console.log('PASS B adopts guest explicitly, A resumes independently, backups scoped');

  await act('resume');
  const persisted = await read();
  const previousStatus = await js('document.querySelector("#saveStatus")?.innerText');
  await js('mock.quota=true');
  await act('cycle');
  assert.deepEqual(await read(), persisted);
  await wait(
    'document.querySelector("#saveStatus")?.innerText && document.querySelector("#saveStatus").innerText !== ' +
      JSON.stringify(previousStatus),
  );
  await js('mock.quota=false');
  await open();
  assert.equal(await js('JSON.parse(document.querySelector("#saveText").value).run.team[0].target'), 1);
  await close();
  await act('cycle');
  assert.equal((await read()).run.team[0].target, 2);
  console.log('PASS quota failure visible, previous slot preserved, later save recovers');

  // Two distinct loopback ports have independent browser storage. Relay only
  // server records to simulate the same cloud, never client state or sessions.
  const signedIn = () =>
    wait('!!document.querySelector("[data-act=resume]") && !document.querySelector("dialog").open');
  const transfer = async (url, useMobile) => {
    const rows = await js('mock.rows');
    assert.deepEqual(await js('mock.errors'), []);
    await send('Emulation.setDeviceMetricsOverride', {
      width: useMobile ? 390 : 1280,
      height: useMobile ? 844 : 900,
      deviceScaleFactor: 1,
      mobile: useMobile,
    });
    await navigate(url);
    await js('Object.assign(mock.rows,' + JSON.stringify(rows) + ');mock.save()');
  };
  await login('a');
  await signedIn();
  await act('resume');
  await act('advance');
  await wait('mock.rows.a.payload.run.phase==="battle"');
  await wait('mock.rows.a.payload.run.wave===1');
  const wave = await js('mock.rows.a.payload.run');
  await logout();
  await transfer(mobile, true);
  assert.equal(await read('a'), null);
  await js('mock.expireLogin=true');
  await login('a');
  await signedIn();
  assert.equal(await js('mock.refreshes'), 1);
  assert.deepEqual((await read('a')).run, wave);
  await act('resume');
  await act('speed');
  await act('speed');
  await wait('!!document.querySelector("[data-act=card]")', 400);
  await act('card');
  await wait('mock.rows.a.payload.run.phase==="prep" && !mock.rows.a.payload.run.offers.length');
  const next = await js('mock.rows.a.payload.run');
  assert.equal(next.wave, 1);
  assert(next.kills > 0);
  await logout();
  await transfer(desktop, false);
  assert.equal((await read('a')).run.phase, 'battle');
  const rev = await js('mock.rows.a.revision');
  await login('a');
  await signedIn();
  assert.deepEqual((await read('a')).run, next);
  assert.equal(await js('mock.rows.a.revision'), rev, 'returning client must not roll back remote progress');
  await logout();
  console.log(
    'PASS two browser origins: desktop checkpoint → mobile token refresh, wave and card → desktop resume',
  );

  const bad = '{"profile":';
  await js('sessionStorage.setItem("bad-save",' + JSON.stringify(bad) + ')');
  await navigate();
  await wait('!!document.querySelector("#saveStatus")?.innerText.trim()');
  await open();
  await wait('!!document.querySelector("[data-act=recover-export]")');
  await close();
  await navigate();
  assert.equal(
    await js('localStorage.getItem("digitd-gdd-v1")'),
    bad,
    'pagehide must preserve corrupt source',
  );
  await open();
  // Trap download in memory; the test does not write a file to Downloads.
  await js(
    'HTMLAnchorElement.prototype.click = function(){mock.download=this.download};' +
      'URL.createObjectURL = blob => {mock.raw=blob.text();return "blob:fixture"}',
  );
  await act('recover-export');
  assert.equal(await js('mock.raw'), bad);
  await act('recover-reset');
  assert(await js('!!document.querySelector("#modal[open] [data-act=recover-apply]")'));
  assert(await js('document.activeElement.dataset.act!=="recover-apply"'));
  await act('cancel-import');
  assert.equal(await js('localStorage.getItem("digitd-gdd-v1")'), bad);
  await act('recover-reset');
  await act('recover-apply');
  await wait(
    'Object.keys(localStorage).some(k => k.startsWith("digitd-gdd-v1:recovery:") && localStorage[k]===' +
      JSON.stringify(bad) +
      ')',
  );
  assert.equal((await read('a')).run.id, first.id);
  assert.equal((await read('b')).run.id, guest);
  assert.deepEqual(exceptions, []);
  console.log('PASS malformed bytes survive reload, export and confirmed reset, accounts intact');
}

export async function runIsolation(test) {
  await fs.access(chromePath);
  const servers = [createPreviewServer(), createPreviewServer()];
  const temp = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temp, 'digitd-isolation-'));
  let chrome, client;
  try {
    for (const server of servers) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    }
    chrome = spawn(
      chromePath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-sync',
        '--disable-component-update',
        '--no-proxy-server',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
        'about:blank',
      ],
      { stdio: 'ignore', windowsHide: true },
    );
    await once(chrome, 'spawn');
    client = await connect(chrome, profile);
    const [desktop, mobile] = servers.map((server) => 'http://127.0.0.1:' + server.address().port + '/');
    const primary = driver(client, desktop);
    primary.newTab = async () => {
      const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', background: true });
      const peer = await connect(chrome, profile, targetId);
      return {
        ...driver(peer, desktop),
        async dispose() {
          peer.ws.close();
          await client.send('Target.closeTarget', { targetId });
        },
      };
    };
    await test(primary, desktop, mobile);
  } finally {
    client?.ws.close();
    for (const server of servers) {
      server.close();
      server.closeAllConnections();
    }
    if (chrome?.pid && chrome.exitCode === null) {
      const exited = once(chrome, 'exit');
      chrome.kill();
      await exited;
    }
    assert.equal(path.dirname(await fs.realpath(profile)), temp);
    assert(path.basename(profile).startsWith('digitd-isolation-'));
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
  }
}

if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runIsolation(scenarios);
