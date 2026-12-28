// Run only in the temporary profile from browser-v3.mjs --ui.
// Use real page controls for all choices. Never insert a save or expose a debug route.
import assert from 'node:assert/strict';
import { fixture, jornada } from './browser-playback.mjs';
import { SPECIES, TARGETS } from './engine-v3.js';

export async function testInterface({ cdp, js, fresh, sleep, shot }) {
  await fixture(cdp);
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: '(' + jornada.toString() + ')()' });
  const key = async (key, code, n, text = '') => {
    const k = { key, code, windowsVirtualKeyCode: n, nativeVirtualKeyCode: n };
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
    await sleep(38);
  };
  const escape = () => key('Escape', 'Escape', 27);
  const tab = () => key('Tab', 'Tab', 9);
  const label = () => js('document.activeElement.dataset.act || document.activeElement.id');
  const fits = async (step) => {
    assert.deepEqual(await js('overflow()'), [0], step);
    assert(
      await js("Array.from(document.querySelectorAll('dialog[open]')).every(d=>d.scrollWidth <= d.clientWidth+1)"),
      step,
    );
  };
  const ax = async () => {
    const { nodes } = await cdp('Accessibility.getFullAXTree');
    const live = nodes.filter((n) => !n.ignored);
    assert(
      live.every((n) => !['button', 'checkbox', 'textbox', 'dialog'].includes(n.role?.value) || !!n.name?.value),
      'unnamed interactive element',
    );
    return live.map((n) => n.name?.value || '').join('\n');
  };
  const activate = async (sel, touch, dx = 0.5, dy = 0.5) => {
    const pt = await js(
      '(' +
        ((sel, dx, dy) => {
          const el = q(sel);
          if (!el?.getClientRects().length || el.disabled) throw Error('Unavailable ' + sel);
          const bounds = el.getBoundingClientRect();
          if (bounds.top < 0 || bounds.bottom > innerHeight || el.closest('dialog'))
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
          const r = el.getBoundingClientRect();
          const x = r.x + dx * r.width,
            y = r.y + dy * r.height;
          if (!el.contains(document.elementFromPoint(x, y))) throw Error('Covered ' + sel);
          return { x, y };
        }).toString() +
        ')(' +
        JSON.stringify(sel) +
        ',' +
        dx +
        ',' +
        dy +
        ')',
    );
    if (touch) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...pt, id: 1 }] });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      const evt = { ...pt, button: 'left', clickCount: 1 };
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...evt });
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...evt });
    }
    await sleep(64);
  };
  const setup = async (w, h, alt = false) => {
    await fresh(w, h, w < 950);
    const press = (sel, x, y) => activate(sel, w < 950, x, y);
    await cdp('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: alt ? 'reduce' : 'no-preference' }],
    });
    assert(await js('document.fonts.ready.then(()=>document.fonts.check("800 20px Oxanium"))'));
    if (alt) {
      await press('[data-act=settings]');
      await press('[data-pref=large-text]');
      await press('[data-pref=contrast]');
      assert(await js('document.documentElement.matches("[data-texto][data-contraste]")'));
      assert(await js('getComputedStyle(q(".btn")).transitionDuration.split(",").every(v=>parseFloat(v)===0)'));
      await escape();
      assert.equal(await label(), 'settings');
    }
    return press;
  };
  const seed = () => js("start(2,'botamon')");
  const game = () => js('run()');
  const aims = () => js("all('.ally-aim').map(b=>b.getAttribute('aria-label'))");
  const reading = () =>
    js(
      "[q('#totalValue').textContent,q('#battleStatus').textContent,q('.hud .money').dataset.value,q('.speed').innerText]",
    );
  // Copy stays concise without hiding decisions, hazards or native controls.
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [1280, 720],
  ]) {
    const press = await setup(w, h);
    assert(await js("!q('.subtitle,.stamp') && q('.home h1') && q('[data-act=new]')"));
    await press('#save');
    assert(await js("!q('.save-code').open && !!q('#modal [data-act=export]') && !!q('#importFile')"));
    await press('.save-code summary');
    assert(await js("q('.save-code').open && q('#saveText').value.length>0"));
    await ax();
    await escape();
    await press('[data-act=new]');
    assert(
      await js(
        "all('.egg').length===3 && all('.egg').every(b=>b.querySelector('strong')&&b.querySelector('.trait')&&b.querySelector('.timing'))",
      ),
    );
    assert(await js("all('.egg .sr-only').every(el=>el.textContent.includes('Escolher'))"));
    await ax();
    await press('[data-egg=botamon]');
    const starter = (await game()).team[0];
    assert.equal(await js("all('[data-act=details]').length"), 1);
    assert.equal(await js("Number(q('.first-ally').dataset.uid)"), starter.uid);
    assert(
      await js("q('.first-prep').innerText.includes('0 HP')&&q('.first-prep').innerText.includes('automático')"),
    );
    const firstAim = '.first-prep [data-act=cycle]';
    await press(firstAim);
    assert.equal((await game()).team[0].target, 1);
    assert(await js("q('.priority').getAttribute('aria-label').includes('Inimigo mais distante')"));
    await press('.first-prep [data-act=details]');
    assert(
      await js(
        "q('#modal').innerText.includes('Inimigo mais distante')&&q('#dialogTitle').innerText.includes('Botamon')",
      ),
    );
    await escape();
    await fits('starter ' + w);
    await press('[data-act=advance]');
    await press('.battle-controls [data-act=pause]');
    assert.match(await js("q('#pauseMenu').innerText"), /reinicia esta onda/);
    await press('#pauseMenu #home');
    const snapshot = await game();
    assert.match(await js("q('.continue').innerText"), /recomeça/);
    await press('[data-act=new]');
    assert.equal(await label(), 'new-cancel');
    assert.match(await js("q('#modal').innerText"), /perderá a equipe/);
    await press('[data-act=new-cancel]');
    assert.deepEqual(await game(), snapshot);
    console.log('PASS essential text, details on demand, checkpoint warning and safe choice', w, h);
  }

  const aim5 = '.ally-aim:last-of-type';
  for (const [w, h, alt] of [
    [320, 568, true],
    [390, 844, false],
    [667, 375, false],
    [1280, 720, true],
    [1440, 900, false],
  ]) {
    const touch = w < 950;
    const press = await setup(w, h, alt);
    await seed();
    await js('ateFim(8);prepararUI();advance();tick(25)');
    await sleep(150);
    await js('tick(1)');
    const initial = await aims();
    assert.equal(initial.length, 5);
    await fits('battle ' + w);
    assert(await js("q('#arena').width===360 && q('#arena').height===570"));
    assert(
      await js(`(()=>{
      const buttons=all('.ally-aim,.battle-controls button').filter(el=>el.getClientRects().length);
      const boxes=buttons.map(el=>el.getBoundingClientRect());
      const min=${touch ? 48 : 44};
      return [q('#arena').getBoundingClientRect(),...boxes].every(r=>r.y>=0 && r.bottom<=innerHeight+1 && r.width>=min-.1 && r.height>=min-.1)
        &&boxes.every((a,i)=>boxes.slice(i+1).every(b=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom)>=7.9));
    })()`),
      'touch gap and containment ' + w,
    );
    const axNames = await ax();
    for (const str of initial) assert(axNames.includes(str));
    const countLabel = await js("q('#battleStatus').getAttribute('aria-label')");
    assert.match(countLabel, /^[\d.]+ inimigos? restantes?$/);
    assert(axNames.includes(countLabel));
    await js("q('.ally-aim').focus({preventScroll:true})");
    for (let i = 1; i < 5; i++) {
      await tab();
      assert(
        await js(
          `document.activeElement===all('.ally-aim')[${i}]&&document.activeElement.matches(':focus-visible')&&scrollY===0`,
        ),
      );
    }
    await js("window.originAim=document.activeElement;window.originField=q('#arena')");
    // Two keyboard activations, four taps/clicks and a final tap on the actual canvas.
    for (let n = 1; n <= 7; n++) {
      if (n === 1) await key('Enter', 'Enter', 13, '\r');
      else if (n === 2) await key(' ', 'Space', 32, ' ');
      else if (n === 7) await press('#arena', 0.9, 0.96);
      else await press(aim5);
      const actual = await aims();
      assert.deepEqual(actual.slice(0, 4), initial.slice(0, 4));
      assert(actual[4].endsWith(TARGETS[n % 7]), actual[4]);
      assert(await js("originAim===all('.ally-aim')[4]&&originField===q('#arena')&&scrollY===0"));
      await fits('cycle ' + n + ' ' + w);
    }
    assert.deepEqual(await aims(), initial);
    const before = await reading();
    const teamBtn = '[data-act=team-data]';
    const inspect = '.roster .partner:last-child [data-act=details]';
    if (touch) await press(teamBtn);
    await press(touch ? '#modal .partner:last-child [data-act=details]' : inspect);
    assert(await js("q('#modal').open&&q('#dialogTitle').innerText.startsWith('5')"));
    await js('tick(200)');
    assert.deepEqual(await reading(), before);
    await escape();
    assert.equal(await label(), touch ? 'team-data' : 'details');
    assert.deepEqual(await aims(), initial);
    await press('[data-act=speed]');
    assert.equal((await reading())[3], '1×');
    await escape();
    assert(await js("q('#pauseMenu').open"));
    await press('#pauseMenu ' + teamBtn);
    await press('#modal .partner:last-child [data-act=details]');
    await escape();
    assert(await js("q('#pauseMenu').open&&!q('#modal').open"));
    assert.equal(await label(), 'team-data');
    await press('#pauseMenu #collection');
    await js('tick(400)');
    await press('[data-act=back-to-run]');
    assert(await js("q('#pauseMenu').open"));
    assert.equal(await label(), 'collection');
    await escape();
    assert.equal(await label(), 'pause');
    assert.deepEqual(await aims(), initial);
    assert.deepEqual(await reading(), [...before.slice(0, 3), '1×']);
    assert(await js('scrollY===0'));
    await shot('interface-battle-' + w);
    console.log('PASS arena, focus, all priorities, inspection, speed, manual pause and collection', w, h);
  }

  for (const [w, h] of [
    [390, 844],
    [1280, 720],
  ]) {
    const press = await setup(w, h);
    await press('#collection');
    await press('[data-filter=seen]');
    assert(await js("!q('.shelf button') && q('.shelf .notice').textContent.includes('Digiovo')"));
    await press('[data-act=menu]');
    await seed();
    await js('ateFim(1)');
    assert(
      await js("q('.offer h2') && !q('.prep-list') && !!q('.advance [data-jump=partners]')"),
      'A lone partner needs one offer and direct access to the formation',
    );
    await press('.advance [data-jump=partners]');
    assert.equal(await js('document.activeElement.id'), 'teamTitle');
    await press('#partners [data-jump=decisions]');
    await js('ateFim(5)');
    const before = await game();
    const [first, second] = before.team;
    assert.equal(first.species, second.species);
    assert.notEqual(first.uid, second.uid);
    const select = '[data-act=select-offer][data-id="' + second.uid + '"]';
    await press(select);
    assert.deepEqual(await game(), before);
    const offer = () => js("q('.offer').dataset.offer");
    assert.equal(Number(await offer()), second.uid);
    await press('[data-act=order][data-dir="-1"][data-id="' + second.uid + '"]');
    const reordered = await game();
    assert.deepEqual(
      reordered.team.slice(0, 2).map((a) => a.uid),
      [second.uid, first.uid],
    );
    assert.deepEqual(reordered.offers, before.offers);
    assert.equal(Number(await offer()), second.uid);
    assert(await js("q('.offer h2 .slot').textContent.endsWith('1')"));
    assert(
      await js(
        "all('.offer .upgrade').every(el=>el.querySelector('.effect')&&el.querySelector('.inherit')&&el.querySelector('.affinity'))",
      ),
    );
    assert(
      await js(`all('.offer .upgrade').every(card=>{
        const at=sel=>card.querySelector(sel).getBoundingClientRect().top;
        return at('.effect')<at('.inherit')&&at('.inherit')<at('.affinity');
      })`),
      'Keep current effect, inheritance and affinity in reading order',
    );
    assert(await js("!q('.offer .note') && !!q('.advance [disabled]') && !!q('.advance p')"));
    await press('.offer [data-act=details]');
    assert(await js("q('#dialogTitle').textContent.startsWith('1 · ')"));
    await press('#modal .detail-paths + details summary');
    await js("q('#modal').scrollTo(0,q('#modal').scrollHeight)");
    assert(await js("q('#modal').scrollTop + q('#modal').clientHeight>=q('#modal').scrollHeight-1"));
    await escape();
    assert.equal(await label(), 'details');
    await press('.offer [data-act=card]');
    const after = await game();
    assert.equal(after.team[0].pending, second.pending - 1);
    assert.deepEqual(after.team[1], first);
    assert.equal(after.rev, reordered.rev + 1);
    await fits('prep ' + w);
    await press('#collection');
    const initial = await game();
    const p = await js('state().profile');
    const secret = Object.values(SPECIES).filter((s) => !p.seen.includes(s.id) && !p.unlocked.includes(s.id));
    assert(secret.length > 0);
    await press('[data-filter=seen]');
    assert(await js("q('[data-filter=seen]').getAttribute('aria-pressed')==='true'"));
    const seen = await js("all('.species').map(el=>el.dataset.id)");
    assert.deepEqual(seen.slice().sort(), p.seen.slice().sort());
    await press('[data-act=species][data-id="' + first.species + '"]');
    assert(
      await js("q('#dialogTitle').textContent.includes(" + JSON.stringify(SPECIES[first.species].name) + ')'),
    );
    const paths = SPECIES[first.species].next;
    assert(paths.some((id) => !p.seen.includes(id)));
    const entries = await js("all('#modal .paths>section').map(el=>[el.outerHTML,!!el.querySelector('li')])");
    assert.equal(entries.length, paths.length);
    const names = await ax();
    for (const [i, id] of paths.entries()) {
      const [html, criteria] = entries[i];
      const discovered = p.seen.includes(id);
      assert.equal(criteria, discovered, 'criteria for a secret path');
      if (!discovered) {
        assert(!html.includes(SPECIES[id].name) && !html.includes('/' + id + '.png') && !html.includes(' KP'));
        assert(!names.includes(SPECIES[id].name));
      }
    }
    await escape();
    assert.equal(await label(), 'species');
    assert(await js("q('[data-filter=seen]').getAttribute('aria-pressed')==='true'"));
    await press('[data-filter=unlocked]');
    assert(await js("all('.species').every(el=>state().profile.unlocked.includes(el.dataset.id))"));
    await press('[data-filter=all]');
    let count = 0,
      page = 0;
    for (;;) {
      const content = await js("q('.shelf').outerHTML");
      const accessible = await ax();
      if (await js("!!q('.shelf .unknown')")) {
        assert.match(await js("q('.shelf-head').innerText"), /Desconhecida/);
        assert(await js("all('.unknown').every(el=>el.querySelector('.sr-only')?.textContent==='Desconhecida')"));
      }
      for (const s of secret) {
        assert(!content.includes('data-id="' + s.id + '"') && !content.includes('/' + s.id + '.png'));
        assert(!accessible.split('\n').some((name) => name === s.name || name.startsWith(s.name + ' ')), s.id);
      }
      count += await js("q('.shelf').childElementCount");
      page++;
      if (!(await js("!!q('.pagination button:last-child:enabled')"))) break;
      assert(page < 12);
      await press('.pagination button:last-child');
      assert(await js("document.activeElement===q('.shelf')"));
      await fits('collection page ' + page);
    }
    assert.equal(count, Object.keys(SPECIES).length);
    await press('[data-act=back-to-run]');
    assert.deepEqual(await game(), initial);
    assert.equal(await label(), 'collection');
    console.log(
      'PASS same species, individual selection and order, card, paths, filters, privacy and pages',
      w,
      h,
      page,
    );
  }
}
