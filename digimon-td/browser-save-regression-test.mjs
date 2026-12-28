// T11. This test is entirely offline. Only the mock server's game rows
// cross the two loopback origins. All file exports are captured in memory.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { Run, ITEMS, SERVICES, REROLL_COST, WAVES } from './engine-v3.js';
import { prepareSave } from './save-store.js';
import { saveFingerprint } from './save-reconcile.js';
import { runIsolation } from './browser-isolation-test.mjs';

function playTo(wave) {
  const game = new Run(undefined, 2);
  assert(game.selectEgg(game.eggOffers.indexOf('botamon')));
  game.rev = 2;
  for (let step = 0; step < wave; step++) {
    while (game.eggOffers) assert(game.selectEgg(0));
    while (game.offers.length) assert(game.takeCard(game.offers[0].uid, 0));
    if (game.canBuy('heal')) assert(game.buy('heal'));
    assert(game.finishPrep('ice'));
    game.rev++;
    for (let i = 0; game.phase === 'battle' && i < 18000; i++) game.step(1 / 30);
    assert.equal(game.phase, step === 8 ? 'victory' : 'prep');
    game.rev++;
  }
  const run = game.snapshot();
  return { profile: structuredClone(run.profile), run, updatedAt: Date.now() };
}
function asOldSave(current) {
  const old = structuredClone(current);
  delete old.run.rulesVersion;
  delete old.run.endlessPrepPending;
  delete old.run.firstBiomeCredited;
  delete old.run.profile.firstBiomeClears;
  delete old.profile.firstBiomeClears;
  return old;
}
const server = (payload) => ({ a: { user_id: 'a', revision: 1, payload } });

await runIsolation(async (tab, desktop, mobile) => {
  const { js, send, wait, click, act, read, open, close, login, logout, sync } = tab;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const capture = async (name) => {
    if (!process.argv.includes('--screenshots')) return;
    const folder = new URL('./local/ui-035/qa/saves-' + stamp + '/', import.meta.url);
    await fs.mkdir(folder, { recursive: true });
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(new URL(name + '.png', folder), Buffer.from(data, 'base64'));
  };
  const installed = () => wait('!document.querySelector("dialog").open && !!document.querySelector("[data-act=resume]")');
  const conflict = () => wait('!!document.querySelector("dialog[open] [data-act=cloud-choose-remote]")');
  const setRows = (rows) => js('for(const id of Object.keys(mock.rows))delete mock.rows[id];' +
    'Object.assign(mock.rows,' + JSON.stringify(rows) + ');mock.save()');
  const rows = () => js('mock.rows');
  const block = (key = '') => js('mock.blockKey=' + JSON.stringify(key));
  const current = () => read('a');
  const backups = () => read('a', true);
  const fresh = async (url, data = {}) => {
    assert(url === desktop || url === mobile);
    await send('Page.navigate', { url: 'about:blank' });
    await wait('location.href==="about:blank"');
    await send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'local_storage' });
    await send('Emulation.setDeviceMetricsOverride', {
      width: url === mobile ? 390 : 1280, height: url === mobile ? 844 : 900,
      deviceScaleFactor: 1, mobile: url === mobile,
    });
    await tab.navigate(url);
    await setRows(data);
  };
  const load = async (url, data) => {
    await fresh(url, data);
    await login('a');
    await installed();
    await act('resume');
  };
  const stable = async (url, expected) => {
    await tab.navigate(url);
    await installed();
    assert.deepEqual((await current()).run, expected.a.payload.run);
    assert.deepEqual((await current()).profile, expected.a.payload.profile);
    assert.equal((await current()).updatedAt, expected.a.payload.updatedAt);
    assert.deepEqual(await rows(), expected);
    assert.equal(await js('mock.writes.length'), 0);
  };
  const captureExports = async () => {
    await js('mock.files={};URL.createObjectURL=blob=>{mock.blob=blob.text();return "blob:fixture"};' +
      'HTMLAnchorElement.prototype.click=function(){mock.files[this.download]=mock.blob}');
  };
  const checkVersions = async (left, right) => {
    const versions = (await backups()).map((b) => saveFingerprint(b.payload));
    assert(versions.includes(saveFingerprint(left)));
    assert(versions.includes(saveFingerprint(right)));
    assert(versions.length <= 5);
  };
  const first = server(playTo(1));
  await load(desktop, first);
  await act('cycle');
  await wait('mock.rows.a.payload.run.team[0].target===1');
  const concurrent = await rows();
  await load(mobile, first);
  await setRows(concurrent);
  await block('digitd-gdd-v1:a');
  await act('card');
  await open();
  const chosen = await js('JSON.parse(document.querySelector("#saveText").value)');
  assert.equal(chosen.run.team[0].pending, 0);
  assert.notEqual(await js('document.querySelector("#syncStatus").innerText'), 'Sincronizado');
  await sync();
  await conflict();
  await capture('S1-conflito');
  const labels = await js('[...document.querySelectorAll("#modalContent article p")].map(e=>e.innerText)');
  assert.equal(labels.length, 2);
  assert.notEqual(labels[0], labels[1]);
  assert(labels.every((s) => /Mira/.test(s) && /pendente/.test(s)));
  await act('cloud-choose-local');
  await wait('!!document.querySelector("#modalContent [role=alert]")');
  assert.deepEqual((await current()).run, first.a.payload.run);
  assert.deepEqual(await rows(), concurrent, 'quota failure may not commit to cloud');
  await block();
  await act('cloud-choose-local');
  await installed();
  const confirmed = await rows();
  assert.deepEqual(confirmed.a.payload.run, chosen.run);
  assert.deepEqual((await current()).run, chosen.run);
  await checkVersions(chosen, concurrent.a.payload);
  await open();
  assert.equal(await js('document.querySelector("#syncStatus").textContent'), 'Sincronizado');
  await close();
  await stable(mobile, confirmed);
  await stable(mobile, confirmed);
  console.log('PASS S1 explicit choice survives continued quota error, recovery and two reloads without another write');

  await load(mobile, first);
  await setRows(concurrent);
  await block('digitd-gdd-v1:a');
  await act('card');
  await block();
  await sync();
  await conflict();
  await js('mock.hold="before"');
  await act('cloud-choose-local');
  await wait('mock.held===true');
  assert.deepEqual((await current()).run, chosen.run);
  assert.deepEqual(await rows(), concurrent);
  await tab.navigate(mobile);
  await conflict();
  assert.equal(await js('mock.writes.length'), 0);
  await js('mock.hold="after"');
  await act('cloud-choose-local');
  await wait('mock.held===true');
  const withoutReply = await rows();
  assert.deepEqual(withoutReply.a.payload.run, chosen.run);
  await stable(mobile, withoutReply);
  console.log('PASS S1 closing before a remote commit reopens the conflict, closing after it requires no resend');

  // A conflict between the next wave and a branch with more UI actions.
  await load(desktop, first);
  await act('card');
  await act('advance');
  await wait('mock.rows.a.payload.run.wave===2');
  await act('pause');
  const waveTwo = await rows();
  await load(mobile, first);
  await js('mock.offline=true');
  for (let n = 0; n < 3; n++) await act('cycle');
  const other = await current();
  assert(other.run.rev > waveTwo.a.payload.run.rev && other.run.wave < waveTwo.a.payload.run.wave);
  await js('mock.offline=false');
  await setRows(waveTwo);
  await sync();
  await conflict();
  await block('digitd-save-backups-v1:a');
  await act('cloud-choose-remote');
  await wait('document.querySelector("#modalContent [role=alert]")?.innerText.includes("espaço")');
  await capture('S2-sem-espaco');
  assert.deepEqual(await current(), other);
  assert.deepEqual(await rows(), waveTwo);
  await captureExports();
  await act('cloud-export-local');
  assert.deepEqual(await js('Object.keys(mock.files)'), ['DigiTD-local.json']);
  await act('cloud-export-remote');
  assert.deepEqual(await js('mock.files["DigiTD-nuvem.json"].then(JSON.parse)'), waveTwo.a.payload);
  assert.deepEqual(await js('mock.files["DigiTD-local.json"].then(JSON.parse).then(s=>s.run)'), other.run);
  await logout();
  assert.deepEqual(await current(), other);
  await block();
  await login('a');
  await conflict();
  await act('cloud-choose-local');
  await installed();
  await checkVersions(other, waveTwo.a.payload);
  console.log('PASS S2 visible backup error, export, safe sign-out and conflict retry');

  const backupFile = async (wave) => {
    await open();
    const index = (await backups()).findIndex((entry) => entry.payload.run.wave === wave);
    assert(index >= 0);
    await click('[data-act=backup-export][data-index="' + index + '"]');
    return js('mock.files["DigiTD-backup.json"].then(JSON.parse)');
  };
  const selectFile = async () => {
    await js('(async()=>{const dt=new DataTransfer();' +
      'dt.items.add(new File([await mock.files["DigiTD-backup.json"]],"copia.json",{type:"application/json"}));' +
      'const f=document.querySelector("#importFile");f.files=dt.files;f.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await wait('!!document.querySelector("#confirmRestore")');
  };
  const confirmRestore = async () => {
    assert(await js('document.querySelector("[data-act=confirm-import]").disabled'));
    await click('#confirmRestore');
    await act('confirm-import');
  };
  assert.deepEqual(await backupFile(2), waveTwo.a.payload);
  await selectFile();
  assert.match(await js('document.querySelector("#modalContent").innerText'), /caminhos diferentes/);
  const compared = await js('Array.from(document.querySelectorAll(".version-panel"), el => el.innerText)');
  assert.equal(compared.length, 2);
  assert.match(compared[0], /1\s+descoberta\b/);
  assert.match(compared[1], /2\s+descobertas\b/);
  assert.match(compared[1], /0\s+cartas pendentes/);
  assert(!compared.some(text => /Recorde · Onda\s+0/.test(text)));
  await capture('S3-previa');
  await act('cancel-import');
  assert.deepEqual((await current()).run, other.run);
  await selectFile();
  await block('digitd-save-backups-v1:a');
  await confirmRestore();
  await wait('document.querySelector("#modalContent h2")?.innerText.includes("Não foi possível")');
  assert.deepEqual((await current()).run, other.run);
  await block();
  await act('cancel-import');
  await selectFile();
  await confirmRestore();
  await installed();
  assert.deepEqual((await current()).run, waveTwo.a.payload.run);
  await checkVersions(other, waveTwo.a.payload);
  const previous = await backupFile(1);
  await click('.save-code summary');
  assert(await js('document.querySelector("#saveText").getClientRects().length>0'));
  await js('document.querySelector("#saveText").value=' + JSON.stringify(JSON.stringify(previous)));
  await act('import');
  assert.match(await js('document.querySelector("#modalContent").innerText'), /onda anterior/);
  await confirmRestore();
  await installed();
  assert.deepEqual((await current()).run, other.run);
  await checkVersions(other, waveTwo.a.payload);
  await stable(mobile, await rows());
  console.log('PASS S3 file and code restoration with independent confirmation, cancellation, rollback and both backups');

  await open();
  const listed = await backups();
  const selected = listed.findIndex((entry) => entry.payload.run.wave === 2);
  assert(selected >= 0);
  const restoreAt = (index) => click('[data-act=backup-restore][data-index="' + index + '"]');
  await restoreAt(selected);
  // Model a list replacement between preview and confirmation, with an unchanged slot.
  const replaceList = (entries) => js('localStorage.setItem("digitd-save-backups-v1:a",' +
    JSON.stringify(JSON.stringify(entries)) + ')');
  await replaceList(listed.filter((_, i) => i !== selected));
  await confirmRestore();
  await wait('document.querySelector("#modalContent [role=alert]")?.innerText.includes("lista de cópias")');
  assert.deepEqual((await current()).run, other.run);
  await replaceList(listed);
  await act('cancel-import');
  await capture('S3-copias');
  await restoreAt(selected);
  await replaceList([...listed].reverse());
  await confirmRestore();
  await installed();
  assert.deepEqual((await current()).run, waveTwo.a.payload.run);
  await checkVersions(other, waveTwo.a.payload);
  console.log('PASS S3 direct restore rejects a missing copy and identifies a moved copy by content');

  await load(desktop, first);
  for (const [local, remote, choice] of [[1,2,'local'], [3,4,'local'], [4,5,'local'], [1,6,'remote']]) {
    await js('mock.offline=true');
    for (let i = 0; i < 7 && (await current()).run.team[0].target !== local; i++) await act('cycle');
    const here = await current();
    assert.equal(here.run.team[0].target, local);
    await js('mock.offline=false;for(let i=0;i<7&&mock.rows.a.payload.run.team[0].target!==' + remote + ';i++){' +
      'mock.rows.a.payload.run.rev++;mock.concurrentEdit("a",(mock.rows.a.payload.run.team[0].target+1)%7)}');
    const there = (await rows()).a.payload;
    await sync();
    await conflict();
    await act('cloud-choose-' + choice);
    await installed();
    await checkVersions(here, there);
    await act('resume');
  }
  assert.equal((await backups()).length, 5);
  assert.equal((await current()).run.team[0].target, 6);
  console.log('PASS S4 five-slot list retains both branches, including an existing oldest copy');

  await load(desktop, waveTwo);
  const coins = waveTwo.a.payload.run.coins;
  const hud = () => js('({money:document.querySelector(".hud .money").innerText,' +
    'remaining:document.querySelector("#battleStatus").innerText})');
  const initialHud = await hud();
  await act('speed');
  await act('speed');
  await wait('Number(document.querySelector(".hud .money")?.dataset.value)>' + coins, 400);
  await act('pause');
  assert.notDeepEqual(await hud(), initialHud);
  await sync();
  await installed();
  await act('resume');
  assert.deepEqual(await hud(), initialHud);
  assert.equal((await current()).run.coins, coins);
  console.log('PASS S5 manual sync in a paused battle resumes the advertised wave start');

  // Legacy envelopes and an old offer that is no longer usable at full HP.
  const old = asOldSave(playTo(3));
  const unit = old.run.team[0];
  unit.hp = unit.maxHp;
  old.run.offers[0].cards[0] = {
    id: 'heal', name: 'Recuperação', desc: 'Cura 25% do HP máximo', inherit: 'Cura imediata',
    add: {}, aff: [0, 0], global: true,
  };
  const prepared = prepareSave(old);
  assert(prepared.migrated);
  assert.notEqual(prepared.payload.run.offers[0].cards[0].id, 'heal');
  const raw = JSON.stringify(old);
  await fresh(desktop);
  await js('localStorage.setItem("digitd-gdd-v1",' + JSON.stringify(raw) + ')');
  await tab.navigate(desktop);
  await act('resume');
  assert.equal(await js('localStorage.getItem("digitd-gdd-v1")'), raw);
  await act('cycle');
  assert.equal(await js('localStorage.getItem("digitd-gdd-v1:recovery:legacy")'), raw);
  assert.equal((await read()).format, 2);
  assert.equal(await current(), null);
  await open();
  await captureExports();
  await click('#preservedSummary');
  await act('recovery-file');
  assert.equal(await js('mock.files["DigiTD-original.json"]'), raw);
  await login('b');
  await act('guest-skip');
  await wait('!document.querySelector("dialog").open');
  await open();
  assert.equal(await js('!!document.querySelector("[data-act=recovery-file]")'), false);
  console.log('PASS S6 legacy guest original preserved byte-for-byte on the first change');

  await fresh(mobile, server(old));
  await block('digitd-gdd-v1:a:recovery:cloud');
  await login('a');
  await wait('document.querySelector("#syncStatus")?.innerText.includes("pendente")');
  assert.equal(await current(), null);
  assert.deepEqual(await rows(), server(old));
  await block();
  await tab.navigate(mobile);
  await installed();
  const cloudOriginal = () => js('localStorage.getItem("digitd-gdd-v1:a:recovery:cloud")');
  assert.equal(await cloudOriginal(), raw);
  assert.deepEqual((await current()).run, prepared.payload.run);
  assert.deepEqual(await rows(), server(old));
  for (let i = 0; i < 2; i++) {
    await tab.navigate(mobile);
    await installed();
    assert.equal(await js('mock.writes.length'), 0);
    assert.deepEqual(await rows(), server(old));
    assert.deepEqual((await current()).run, prepared.payload.run);
  }
  await open();
  assert.match(await js('document.querySelector("#syncStatus").innerText'), /Original da nuvem preservado/);
  await click('#preservedSummary');
  assert.equal(await js('document.querySelector("#modalContent").innerHTML.includes("digitd-gdd-v1:a")'), false);
  await capture('S7-migracao');
  await captureExports();
  await act('recovery-file');
  assert.equal(await js('mock.files["DigiTD-original.json"]'), raw);
  await sync();
  await installed();
  assert.equal((await rows()).a.revision, 2);
  assert.deepEqual((await rows()).a.payload.run, prepared.payload.run);
  await stable(mobile, await rows());
  assert.equal(await cloudOriginal(), raw);
  console.log('PASS S7 migration protects the original and waits for a deliberate sync or decision');

  // Old account and baseline, offline at upgrade. A real move, not the conversion
  // alone, must be sent once when access to the unchanged old server returns.
  const accountSource = JSON.stringify({ ...old, format: 2, owner: 'a' });
  await fresh(desktop, server(old));
  await js('mock.offlineData=true;localStorage.setItem("digitd-gdd-v1:a",' + JSON.stringify(accountSource) +
    ');localStorage.setItem("digitd-cloud-baseline-v1:a",' + JSON.stringify(saveFingerprint(old)) + ')');
  await login('a');
  await wait('document.querySelector("#syncStatus")?.innerText.includes("pendente")');
  await close();
  await act('resume');
  await act('cycle');
  const offlineCopy = await current();
  assert.equal(offlineCopy.run.team[0].target, 1);
  assert.equal(await js('localStorage.getItem("digitd-gdd-v1:a:recovery:local")'), accountSource);
  assert.deepEqual(await rows(), server(old));
  await js('mock.offlineData=false');
  await sync();
  await installed();
  assert.equal(await cloudOriginal(), raw);
  assert.equal((await rows()).a.revision, 2);
  assert.deepEqual((await rows()).a.payload.run, offlineCopy.run);
  await stable(desktop, await rows());
  console.log('PASS S7 offline upgrade preserves both sources and uploads exactly one deliberate move');

  await fresh(desktop);
  await tab.newRun();
  const guest = await read();
  await login('a');
  await wait('!!document.querySelector("[data-act=guest-copy]")');
  await js('mock.oldButton=document.querySelector("[data-act=guest-copy]")');
  const peer = await tab.newTab();
  try {
    await peer.navigate(desktop);
    await peer.act('guest-skip');
    await peer.wait('mock.rows.a?.payload.run===null');
    await peer.logout();
    await peer.login('b');
    await peer.act('guest-skip');
    await peer.wait('mock.rows.b?.payload.run===null');
    await wait('document.querySelector("#modalContent h2")?.innerText.includes("outra aba")');
    await capture('S8-sessao-alterada');
    assert.equal(await js('!!document.querySelector("[data-act=guest-copy]")'), false);
    await js('mock.oldButton.click()');
    assert.equal((await current()).run, null);
    assert.equal((await read('b')).run, null);
    await peer.logout();
    await peer.login('a');
    await peer.wait('!document.querySelector("dialog").open');
    assert.equal(await peer.js('mock.rows.a.revision'), 1);
    assert.equal(await peer.js('mock.rows.a.payload.run'), null);
    assert.deepEqual(await read(), guest);
    assert.deepEqual(peer.exceptions, []);
  } finally {
    await peer.dispose();
  }
  console.log('PASS S8 real second tab invalidates the old guest offer before any account write');

  const bill = ITEMS.claw.cost + ITEMS.shield.cost + SERVICES.heal + REROLL_COST;
  const firstShop = playTo(WAVES);
  const shop = firstShop.run.coins >= bill ? firstShop : playTo(2 * WAVES);
  const funds = shop.run.coins - bill;
  assert(funds >= 0);
  const order = shop.run.team.map((a) => a.uid);
  const [front, moved] = order;
  [order[0], order[1]] = [moved, front];
  const prompt = shop.run.team[0].pending;
  await load(mobile, server(shop));
  for (const item of ['claw', 'shield', 'heal']) await act('buy','[data-item=' + item + ']');
  await click('#shop [data-jump=decisions]');
  await click('[data-act=reroll][data-id="' + front + '"]');
  await click('[data-jump=partners]');
  await js('const gear=document.querySelector(\'select[data-equip="' + moved + '"]\');gear.value="0";' +
    'gear.dispatchEvent(new Event("change",{bubbles:true}));');
  await click('[data-act=order][data-dir="-1"][data-id="' + moved + '"]');
  await click('[data-act=cycle][data-id="' + moved + '"]');
  await act('card','[data-id="' + front + '"]');
  await wait('mock.rows.a.payload.run.team.find(a=>a.uid===' + front + ').pending===' + (prompt - 1));
  const mobileRows = await rows(), mid = mobileRows.a.payload.run;
  assert.deepEqual(mid, (await current()).run);
  assert.equal(mid.coins, funds);
  assert.deepEqual(mid.inventory, ['shield']);
  assert.equal(mid.team[0].equipment, 'claw');
  assert.equal(mid.team[0].target, 1);
  assert.deepEqual(mid.team.map((a) => a.uid), order);
  assert.equal(mid.team[1].pending, prompt - 1);
  await load(desktop, mobileRows);
  assert.deepEqual((await current()).run, mid);
  assert.deepEqual(await rows(), mobileRows);
  while ((await current()).run.eggOffers) await act('egg');
  const left = mid.team.reduce((n, a) => n + a.pending, 0);
  assert(left > 0);
  for (let i = 0; i < left; i++) await act('card');
  await act('advance');
  await act('speed');
  await act('speed');
  await wait('mock.rows.a.payload.run.wave===' + (mid.wave + 1) + ' && mock.rows.a.payload.run.speed===4');
  const checkpoint = await rows();
  assert.equal(checkpoint.a.payload.run.time, 0);
  await wait('Number(document.querySelector(".hud .money")?.dataset.value)>' + funds, 450);
  const priority = () => js('document.querySelector(".ally-aim").getAttribute("aria-label")');
  const beforePriority = await priority();
  await act('cycle');
  assert.notEqual(await priority(), beforePriority);
  await act('pause');
  assert.deepEqual(await rows(), checkpoint);
  await tab.navigate(mobile);
  await installed();
  assert.deepEqual((await current()).run, mid);
  await setRows(checkpoint);
  await sync();
  await installed();
  assert.deepEqual((await current()).run, checkpoint.a.payload.run);
  assert.deepEqual(await rows(), checkpoint);
  assert.equal(await js('mock.writes.length'), 0);
  console.log('PASS S9 phone shop, PC choices and mid-wave exit, exact checkpoint on phone without write');

  // A confirmed server write is insufficient when the browser cannot persist the baseline.
  await load(mobile, first);
  await block('digitd-cloud-baseline-v1:a');
  await act('cycle');
  await wait('document.querySelector("#saveStatus")?.textContent.includes("pendente")');
  await open();
  assert.notEqual(await js('document.querySelector("#syncStatus").textContent'), 'Sincronizado');
  const accepted = await rows();
  await block();
  await sync();
  await installed();
  await stable(mobile, accepted);
  console.log('PASS T11 baseline quota failure stays pending and reconciliation does not duplicate the accepted write');

  const win = playTo(9);
  assert.equal(win.run.phase, 'victory');
  assert.equal(win.run.endlessPrepPending, true);
  await load(mobile, server(win));
  await act('endless');
  await wait('mock.rows.a.payload.run.phase==="prep"');
  const prep = await rows();
  assert.deepEqual(prep.a.payload.run.offers, win.run.offers);
  assert.equal(prep.a.payload.profile.records.wins, 1);
  await load(desktop, prep);
  await act('card');
  const afterCard = await rows();
  assert.equal(afterCard.a.payload.profile.records.wins, 1);
  assert.equal(afterCard.a.payload.profile.currency, win.profile.currency);
  await stable(desktop, afterCard);
  console.log('PASS T11 victory, pending endless choices and permanent reward survive cross-device resume');

  // Burst of decisions at the largest preparation. A slow first confirmation
  // must not mark later decisions as synced. Repeat with the third write lost.
  for (const interrupt of [false, true]) {
    await load(mobile, prep);
    const burst = await js(`(() => {
      const send = window.fetch;
      const t0 = performance.now();
      mock.transfers = [];
      window.fetch = async (input, options) => {
        if (options?.method === 'PATCH') {
          mock.transfers.push(new Blob([options.body]).size);
          await new Promise(resolve => setTimeout(resolve, 80));
          if (${interrupt} && mock.transfers.length === 3) mock.offline = true;
        }
        const value = await send(input, options);
        mock.lastTransfer = performance.now() - t0;
        return value;
      };
      const elapsed = [];
      document.querySelector('[data-jump=eggs]')?.click();
      for (const type of ['egg','card']) {
        let button;
        while ((button = document.querySelector('[data-act="'+type+'"]'))) {
          if (elapsed.length >= 100) throw Error('Choice loop');
          const start = performance.now();
          document.querySelector('[data-kind="'+type+'"]').click();
          if (button.disabled) throw Error('Preview failed for '+type);
          button.click();
          elapsed.push(performance.now() - start);
        }
      }
      return { choices: elapsed.length, maxLocal: Math.round(Math.max(...elapsed)) };
    })()`);
    const wanted = await current();
    assert(burst.choices > 4 && wanted.run.offers.length === 0);
    assert.equal(wanted.run.rev - prep.a.payload.run.rev, burst.choices);
    await open();
    if (interrupt) {
      await wait('document.querySelector("#syncStatus")?.textContent.includes("pendente")');
      assert.equal((await rows()).a.revision, prep.a.revision + 2);
      assert.deepEqual(await current(), wanted);
      await js('mock.offline=false');
      await sync();
      await installed();
    } else {
      await wait('document.querySelector("#syncStatus")?.textContent==="Sincronizado"');
    }
    const synced = await rows();
    const timing = await js('({ count:mock.transfers.length, ms:Math.round(mock.lastTransfer),' +
      'bytes:mock.transfers.reduce((a,b)=>a+b,0), maxBytes:Math.max(...mock.transfers) })');
    assert.equal(synced.a.revision, prep.a.revision + (interrupt ? 3 : burst.choices));
    assert.deepEqual(synced.a.payload.run, wanted.run);
    assert.deepEqual(synced.a.payload.profile, wanted.profile);
    assert.deepEqual((await current()).run, wanted.run);
    await stable(mobile, synced);
    await load(desktop, synced);
    assert.deepEqual((await current()).run, wanted.run);
    console.log('PASS T11 slow write queue', interrupt ? 'interrupted' : 'continuous', JSON.stringify({ ...burst, ...timing }));
  }
  assert.deepEqual(tab.exceptions, []);
});
