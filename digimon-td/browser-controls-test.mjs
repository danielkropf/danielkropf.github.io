// Run in an isolated Chrome profile with node browser-v3.mjs --controls.
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fixture } from './browser-playback.mjs';
import { SERVICES, ITEMS, REROLL_COST } from './engine-v3.js';

export async function controls({ cdp, js, fresh, reload, sleep, shot, downloads }) {
  await fixture(cdp);
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
  const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 };
  const hold = async (selector, button = enter, repeats = 4) => {
    assert(await js(`(() => {const b=q('${selector}'); b.focus(); return document.activeElement===b;})()`), selector);
    const text = button === enter ? '\r' : ' ';
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', text, ...button });
    await sleep(470);
    for (let i = 0; i < repeats; ++i) {
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', text, ...button, autoRepeat: true });
      await sleep(40);
    }
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...button });
  };
  const center = (selector) => js(`(() => {
    const b=q('${selector}');
    b.scrollIntoView({block:'center',behavior:'instant'});
    const r=b.getBoundingClientRect();
    const x=Math.floor(r.x+r.width/2),y=Math.floor(r.y+r.height/2);
    if(!b.contains(document.elementFromPoint(x,y)))throw Error('Button covered: ${selector}');
    return {x,y};
  })()`);
  const press = async (point, mobile, count = 1, at) => {
    if (mobile) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point], timestamp: at });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: at && at + 0.012 });
    } else {
      const mouse = { ...point, button: 'left', clickCount: count };
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', timestamp: at, ...mouse });
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', timestamp: at && at + 0.012, ...mouse });
    }
  };
  const pair = async (sel, mobile) => {
    const point = await center(sel);
    // Give both physical gestures explicit timestamps. Waiting on CDP also includes
    // paint and layout time, which can put the second tap outside the 180 ms guard.
    const delay = mobile ? 105 : 80;
    const at = Date.now() / 1000;
    await press(point, mobile, 1, at);
    await sleep(delay);
    await press(point, mobile, 2, at + delay / 1000);
    await sleep(60);
  };
  const state = () => js('state()');
  const pending = (s) => s.run.team.reduce((n, a) => n + a.pending, 0);
  const shop = async (width = 1366, height = 768) => {
    await fresh(width, height);
    assert.equal(await js("prep(78,'botamon',3)"), 3);
    const s = await state();
    assert.deepEqual([s.run.team[0].maturity, s.run.team[0].xp, s.run.team[0].pending], [5, 0, 2]);
    assert.equal(s.profile.firstBiomeClears, 1);
    assert.equal(s.run.lastWave.eggUnlocked, 'pabumon');
    return s;
  };
  // Regression 02. A confirmation must be a new gesture. An old, hidden dialog
  // must not be able to dispatch a leftover button after cancellation.
  for (const [w, h] of [[1366, 660], [320, 568], [390, 844]]) {
    const original = await shop(w, h);
    await js("action('menu')");
    if (w === 320) {
      await js(`action('settings');click('[data-pref=large-text]');click('#closeModal');scrollTo(0,56)`);
      assert(await js("document.body.classList.contains('large-text')"));
    }
    await pair('[data-act=new]', w < 600);
    assert.deepEqual(await state(), original);
    await shot('double-' + w);
    await reload();
    assert.deepEqual(await state(), original);
    assert(await js("!!q('[data-act=resume]')"));
    console.log('PASS protected double activation and F5', w, h);
  }
  let before = await shop();
  await js("action('menu')");
  await hold('[data-act=new]');
  assert(await js("q('dialog').open && document.activeElement.dataset.act==='new-cancel'"));
  assert.deepEqual(await state(), before);
  await shot('confirm-keyboard');
  await js("action('new-cancel');action('new-confirm')");
  assert.deepEqual(await state(), before);
  await js("action('new')");
  await press(await center('[data-act=new-confirm]'), false);
  let after = await state();
  assert.notEqual(after.run.id, before.run.id);
  assert.equal(after.run.phase, 'egg');
  assert.equal(after.profile.records.runs, 1);
  assert.equal(after.profile.firstBiomeClears, 1);
  assert.equal(after.profile.history[0].id, before.run.id);
  assert(after.profile.unlocked.includes('pabumon'));
  await reload();
  assert.deepEqual(await state(), after);
  console.log('PASS held Enter, cancel, hidden confirmation, independent confirmation and reload');

  // Regression 06. Repeated keydown was previously routed to the next control.
  before = await shop();
  await js("stage('shop')");
  await hold('[data-item=heal]');
  assert.deepEqual(await state(), before);
  await hold('[data-act=buy]');
  after = await state();
  assert.equal(after.run.coins, before.run.coins - SERVICES.heal);
  assert.equal(after.run.rev, before.run.rev + 1);
  assert.deepEqual(after.run.inventory, []);
  await hold('[data-item=claw]');
  assert.deepEqual(await state(), after);
  await hold('[data-act=buy]');
  let current = await state();
  assert.equal(current.run.coins, after.run.coins - ITEMS.claw.cost);
  assert.equal(current.run.rev, after.run.rev + 1);
  assert.deepEqual(current.run.inventory, ['claw']);
  await js(`stage('partners');{ const s=q('select[data-equip="1"]');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true})); }`);
  assert.equal((await state()).run.team[0].equipment, 'claw');
  await hold('[data-act=equip][data-id="1"]');
  after = await state();
  assert.equal(after.run.team[0].equipment, null);
  assert.deepEqual(after.run.inventory, ['claw']);
  assert.equal(pending(after), pending(before));
  await js("stage('decisions');pick('card')");
  await hold('[data-act=card]');
  current = await state();
  assert.equal(pending(current), pending(before) - 1);
  assert.equal(current.run.rev, after.run.rev + 1);
  await hold('[data-act=reroll]:not(:disabled)');
  after = await state();
  assert.equal(after.run.coins, current.run.coins - REROLL_COST);
  assert.equal(after.run.rev, current.run.rev + 1);
  await reload();
  assert.deepEqual(await state(), after);
  console.log('PASS held Enter on heal, purchase, removal, card, reroll and reload');

  before = await shop();
  await hold('[data-kind=card]',space);
  assert.deepEqual(await state(),before);
  await hold('[data-act=card]', space);
  after = await state();
  assert.equal(pending(after), pending(before) - 1);
  assert.equal(after.run.rev, before.run.rev + 1);
  await reload();
  assert.deepEqual(await state(), after);
  console.log('PASS held Space, one choice on release and reload');

  for (const [width, height] of [[390, 844], [1280, 720]]) {
    before = await shop(width, height);
    await js("stage('shop')");
    await pair('[data-item=claw]', width < 600);
    assert.deepEqual(await state(),before);
    await pair('[data-act=buy]', width < 600);
    after = await state();
    assert.deepEqual(after.run.inventory, ['claw']);
    assert.equal(after.run.rev, before.run.rev + 1);
    await sleep(450);
    await js("stage('decisions');pick('card')");
    await pair('[data-act=card]', width < 600);
    current = await state();
    assert.equal(pending(current), pending(after) - 1);
    assert.equal(current.run.rev, after.run.rev + 1);
    console.log('PASS single charge, single card', width);
  }

  // Regression 13. A new offer can occupy the same spot within a click series.
  before = await shop(390, 844);
  const selector = '[data-act=card][data-id="1"]';
  await press(await center('[data-kind=card][data-id="1"]'), true);
  const id1 = await js(`q('${selector}').dataset.card`);
  await press(await center(selector), true);
  assert(await js("q('[data-act=card]').disabled"));
  await press(await center('[data-kind=card][data-id="1"]'), true);
  const id2 = await js(`q('${selector}').dataset.card`);
  assert.notEqual(id1, id2);
  const point = await center(selector);
  await sleep(245);
  await press(point, true, 2);
  after = await state();
  assert.equal(pending(after), pending(before) - 2);
  assert.equal(after.run.rev, before.run.rev + 2);
  await shot('different-cards');
  console.log('PASS distinct successive touch choices', id1, id2);

  // Pause in place during inspection. Leaving for the menu restores the checkpoint.
  await fresh(320, 568);
  await js("start(2,'botamon');advance();tick(35);action('cycle');action('pause')");
  const reading = () => js(`[q('#battleStatus').textContent, q('[data-act=pause]').getAttribute('aria-pressed'),
    q('.ally-aim').getAttribute('aria-label'), q('.hud .money').dataset.value, q('#totalValue').textContent]`);
  const battle = await reading();
  before = await state();
  assert.equal(battle[1], 'true');
  assert(+battle[3] > 0);
  await js("click('#collection');tick(300);click('.shelf [data-id=botamon]');action('species','[data-id=botamon]')");
  assert(await js("q('dialog').open && q('#modalContent').textContent.includes('Botamon')"));
  assert.equal(await js("q('dialog').scrollTop"), 0);
  await shot('collection-entry');
  await js("click('#closeModal');action('back-to-run');tick(300)");
  assert.deepEqual(await reading(), battle);
  assert.deepEqual(await state(), before);
  await js("action('team-data');action('details');tick(300);click('#closeModal');action('pause')");
  assert.equal((await reading())[0], battle[0]);
  assert.equal((await reading())[1], 'false');
  await js("action('pause');click('#home');action('resume')");
  assert.equal(+(await reading())[3], 0);
  assert.deepEqual(await state(), before);
  console.log('PASS XP boundary, egg objective, species sheet, collection pause, aiming and checkpoint');

  // Native download and OS file input, confined to the disposable test profile.
  await mkdir(downloads, { recursive: true });
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await shop();
  await js("action('card'); action('save')");
  const saved = await state();
  await press(await center('[data-act=export]'), false);
  const filename = 'DigiTD-save.json';
  const file = path.join(downloads, filename);
  for (let i = 0; i < 100 && !(await readdir(downloads)).includes(filename); i++) await sleep(50);
  const copy = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(Object.keys(copy).sort(), ['profile', 'run', 'updatedAt']);
  assert.deepEqual(copy.run, saved.run);
  assert.deepEqual(copy.profile, saved.profile);
  await fresh(390, 844);
  await js("prep(2,'botamon',1); action('save')");
  const existing = await state();
  const { root } = await cdp('DOM.getDocument');
  const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#importFile' });
  await cdp('DOM.setFileInputFiles', { nodeId, files: [file] });
  for (let i = 0; i < 100 && !(await js("!!q('#confirmRestore')")); i++) await sleep(30);
  assert(await js("q('dialog').open && !!q('[data-act=confirm-import]:disabled')"));
  assert.deepEqual(await state(), existing);
  await press(await center('#confirmRestore'), true);
  await sleep(450);
  await press(await center('[data-act=confirm-import]'), true);
  await sleep(120);
  await reload();
  const restored = await state();
  assert.deepEqual(restored.run, saved.run);
  assert.deepEqual(restored.profile, saved.profile);
  console.log('PASS Chrome download, JSON file import with consent, exact decisions after F5');
}
