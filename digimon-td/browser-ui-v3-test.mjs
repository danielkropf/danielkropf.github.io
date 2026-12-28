// Run only in the temporary profile from browser-v3.mjs --ui.
// Use real page controls for all choices. Never insert a save or expose a debug route.
import assert from 'node:assert/strict';
import { fixture, jornada } from './browser-playback.mjs';
import { SPECIES, TARGETS, SERVICES, ITEMS, REROLL_COST } from './engine-v3.js';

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
  const filter = (key, value) => js(`(() => {
    const el = q('select[data-${key}]');
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change', {bubbles:true}));
    return el.value;
  })()`);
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
        "all('.egg-pick').length===3 && all('.egg-pick').every(b=>b.querySelector('strong')&&b.querySelector('.face-main')&&b.querySelector('.cadence-value'))",
      ),
    );
    assert(await js("!q('.team-health') && !!q('[data-act=egg]:disabled') && all('.vacancies span').length===5"));
    await ax();
    const egg = await game();
    await press('[data-egg=botamon]');
    assert.deepEqual(await game(),egg);
    assert(await js("q('.fan [data-center]').dataset.egg==='botamon'"));
    await press('[data-act=egg]');
    const starter = (await game()).team[0];
    assert.equal(await js("all('.first-prep [data-act=details]').length"), 1);
    assert.equal(await js("Number(q('.first-prep [data-offer]').dataset.offer)"), starter.uid);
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
    assert(await js("['width','height'].every(k=>Math.abs(q('#arena')[k] - q('#arena').getBoundingClientRect()[k]*Math.min(2,devicePixelRatio))<=1) && !!q('.field-shield')"));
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
    // Two keyboard activations, four taps/clicks and a tap directly on the fifth portrait. The arena has no duplicate hit zones.
    for (let n = 1; n <= 7; n++) {
      if (n === 1) await key('Enter', 'Enter', 13, '\r');
      else if (n === 2) await key(' ', 'Space', 32, ' ');
      else if (n === 7) await press(aim5+' img');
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
    await press('.battle-controls [data-act=pause]');
    await press('#pauseMenu '+teamBtn);
    await press('#modal .partner:last-child [data-act=details]');
    assert(await js("q('#modal').open&&q('#dialogTitle').innerText.startsWith('5')"));
    await js('tick(200)');
    assert.deepEqual(await reading(), before);
    await escape();
    assert.equal(await label(), 'team-data');
    await escape();
    assert.equal(await label(), 'pause');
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
    assert.equal(await filter('discovery','seen'),'seen');
    assert(await js("!q('.shelf .album-card') && q('.shelf .notice').textContent.includes('Digiovo')"));
    await press('[data-act=menu]');
    await seed();
    await js('ateFim(1)');
    assert(
      await js("q('.offer h2') && !q('.prep-list') && !!q('.field-shortcuts [data-jump=partners]')"),
      'A lone partner needs one offer and direct access to the formation',
    );
    await press('.field-shortcuts [data-jump=partners]');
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
    const offer = () => js("q('.offer [data-offer]').dataset.offer");
    assert.equal(Number(await offer()), second.uid);
    await press('[data-jump=partners]');
    await press('[data-act=order][data-dir="-1"][data-id="' + second.uid + '"]');
    await press('#partners [data-jump=decisions]');
    const reordered = await game();
    assert.deepEqual(
      reordered.team.slice(0, 2).map((a) => a.uid),
      [second.uid, first.uid],
    );
    assert.deepEqual(reordered.offers, before.offers);
    assert.equal(Number(await offer()), second.uid);
    assert(await js("q('.offer [data-act=details]').ariaLabel.includes('parceiro 1,')"));
    assert(
      await js(
        "all('.offer .power-face').every(el=>el.querySelector('.face-main')&&el.querySelector('.inherit')&&el.querySelector('.affinity'))",
      ),
    );
    for (let i=0; i<3; i++) {
      await press('.offer .power-face[data-index="'+i+'"]');
      assert.deepEqual(await game(), reordered);
      assert(await js(`q('.offer .power-face[data-center]').dataset.index==='${i}'`));
      assert(await js(`(()=>{
        const card=q('.offer [data-center]'), confirm=q('.offer .confirm-choice');
        const a=card.getBoundingClientRect(), b=confirm.getBoundingClientRect();
        return Math.abs(card.offsetWidth-b.width)<1.1 && Math.abs((a.left+a.right)-(b.left+b.right))<2;
      })()`),'Confirmation matches the central card');
    }
    assert(
      await js(`all('.offer .power-face[data-center]').every(card=>{
        const at=sel=>card.querySelector(sel).getBoundingClientRect().top;
        return at('.face-main')<at('.inherit')&&at('.inherit')<at('.affinity');
      })`),
      'Keep current effect, inheritance and affinity in reading order',
    );
    assert(await js("!q('.offer .note') && !q('[data-act=advance]:enabled') && !!q('.partner-caption b')"));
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
    await press('[data-act=prep-menu]');
    await press('#collection');
    const initial = await game();
    const p = await js('state().profile');
    const secret = Object.values(SPECIES).filter((s) => !p.seen.includes(s.id) && !p.unlocked.includes(s.id));
    assert(secret.length > 0);
    assert.equal(await filter('discovery','seen'),'seen');
    assert(await js("q('select[data-discovery]').value==='seen'"));
    const seen = await js("all('.species').map(el=>el.dataset.id)");
    assert.deepEqual(seen.slice().sort(), p.seen.slice().sort());
    await press('.shelf .species[data-id="' + first.species + '"]');
    await press('[data-act=species][data-id="' + first.species + '"]');
    assert(
      await js("q('#dialogTitle').textContent.includes(" + JSON.stringify(SPECIES[first.species].name) + ')'),
    );
    const paths = SPECIES[first.species].next;
    assert(paths.some((id) => !p.seen.includes(id)));
    const entries = await js("all('#modal .paths>[data-path]').map(el=>el.outerHTML)");
    assert.equal(entries.length, paths.length);
    const names = await ax();
    for (const [i, id] of paths.entries()) {
      const html = entries[i], discovered = p.seen.includes(id);
      await press('#modal .paths>[data-path]:nth-child('+(i+1)+')');
      assert(await js("!!q('.tree-overlay:not([hidden]) #treeTitle') && q('.tree-stage').hidden"));
      assert.equal(await js("!!q('.tree-overlay .path-criteria li')"),discovered,'criteria for a secret path');
      if (!discovered) {
        assert(!html.includes(SPECIES[id].name) && !html.includes('/' + id + '.png') && !html.includes(' KP'));
        assert(!names.includes(SPECIES[id].name) && !(await ax()).includes(SPECIES[id].name));
      }
      await press('[data-tree-close]');
      assert(await js("q('.tree-overlay').hidden && !q('.tree-stage').hidden"));
    }
    const save = await js('state()');
    await press('#modal [data-skill]');
    assert(await js(`q('.skill-gallery').children.length>=3 &&
      !q('.skill-gallery [data-act]') &&
      all('.skill-gallery article').every(x=>x.matches('.power-face')&&x.querySelector('.inherit')&&x.querySelector('.affinity'))`));
    await js("q('.skill-gallery').focus()");
    await key('ArrowRight','ArrowRight',39);
    assert(await js("q('.skill-gallery').scrollLeft>0"));
    await escape();
    assert(await js("q('#modal').open&&q('.tree-overlay').hidden&&document.activeElement.matches('[data-skill]')"));
    await escape();
    assert.equal(await label(), 'species');
    assert.deepEqual(await js('state()'),save,'Catalog modified the save');
    assert(await js("q('select[data-discovery]').value==='seen'"));
    await filter('discovery','unlocked');
    assert.deepEqual((await js("all('.species').map(el=>el.dataset.id)")).sort(),p.unlocked.slice().sort());
    await filter('discovery','all');
    const content = await js("q('.shelf').outerHTML");
    const accessible = await ax();
    assert.equal(await js("all('.shelf .unknown').length"), secret.length);
    assert(await js("all('.unknown').every(el=>el.querySelector('.sr-only')?.textContent==='Desconhecida')"));
    for (const s of secret) {
      assert(!content.includes('data-id="' + s.id + '"') && !content.includes('/' + s.id + '.png'));
      assert(!accessible.split('\n').some((name) => name === s.name || name.startsWith(s.name + ' ')), s.id);
    }
    assert.equal(await js("q('.shelf').childElementCount"),Object.keys(SPECIES).length);
    await js("q('.shelf .album-card[aria-pressed=true]').focus()");
    await key('End','End',35);
    assert(await js("document.activeElement===q('.shelf').lastElementChild&&!!q('.album-preview .card-back')&&!q('[data-act=species]')"));
    await key('Home','Home',36);
    assert(await js("document.activeElement===q('.shelf').firstElementChild"));
    await filter('stage',String(SPECIES[first.species].stage));
    await filter('sort','name');
    assert(await js("all('.shelf .species').every(x=>x.dataset.stageId===q('[data-stage]').value)&&!q('.unknown')"));
    await press('[data-search-toggle]');
    await cdp('Input.insertText',{text:SPECIES[first.species].name});
    assert.deepEqual(await js("all('.shelf .species').map(x=>x.dataset.id)"),[first.species]);
    await fits('album '+w);
    await escape();
    await press('[data-act=back-to-run]');
    assert.deepEqual(await game(), initial);
    assert.equal(await label(), 'collection');
    await escape();
    assert.equal(await label(), 'prep-menu');
    console.log('PASS repeated partners by ID, order, fan, tree, gallery, filters, privacy, keyboard and return', w,h);
  }
  // A shop purchase may invalidate a card without changing its slot or its owner.
  // Both button lifetimes and the engine state are checked, including a saved reference.
  for (const [w, h] of [[320,568], [390,844], [1280,720]]) {
    const press=await setup(w,h);
    await js("start(1,'botamon');ateFim(3)");
    const r=await game();
    const uid=r.team[0].uid;
    const first=g=>g.offers.find(o=>o.uid===uid).cards[0].id;
    const count=g=>g.team.reduce((n,a)=>n+a.pending,0);
    assert.equal(first(r),'heal');
    await press('.fan [data-card=heal]');
    assert.deepEqual(await game(),r);
    await js("window.oldCard=q('[data-act=card]');window.oldOption=q('.fan [data-card=heal]');void 0");
    await press('[data-jump=shop]');
    assert(await js("!!q('.trading-team[inert]') && !!q('[data-act=buy]:disabled')"));
    await press('.trade-service[data-item=heal]');
    assert.deepEqual(await game(),r);
    await press('[data-act=buy]');
    const healed=await game();
    assert.equal(healed.rev,r.rev+1);
    assert.equal(healed.coins,r.coins-SERVICES.heal);
    assert.equal(healed.team[0].hp,healed.team[0].maxHp);
    assert.equal(count(healed),count(r));
    assert.equal(first(healed),'cd');
    await press('.fan [data-item=core]');
    assert(healed.coins < ITEMS.core.cost);
    assert(await js("q('[data-act=buy]').disabled && q('[data-act=buy]').innerText.includes('Faltam')"));
    await press('#shop [data-jump=decisions]');
    await js('oldOption.click();oldCard.click()');
    assert.deepEqual(await game(),healed);
    assert(await js("!!q('.fan [data-card=cd][data-index=\"0\"]') && !q('.pick[aria-pressed=true]')&&q('[data-act=card]').disabled"));
    await press('.fan [data-card=cd]');
    await js("window.unsent=q('.confirm-choice');void 0");
    await press('[data-act=reroll]');
    const after=await game();
    assert.equal(after.coins,healed.coins-REROLL_COST);
    assert.equal(after.rev,healed.rev+1);
    await js('unsent.click()');
    assert.deepEqual(await game(),after);
    assert(await js("q('[data-act=card]').disabled"));
    await fits('stale offer '+w);
    await js("ateFim(6);stage('shop')");
    assert(await js("!!q('#shop') && !q('[data-item=route]')"),'No map without a fork');
    console.log('PASS healed offer invalidation, insufficient funds, reroll and no fork',w);
  }
  const press=await setup(390,844);
  await seed();
  await js(`window.firstSnapshot=JSON.stringify(state());window.write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(){throw new DOMException('No space','QuotaExceededError')}`);
  await press('[data-act=advance]');
  assert(await js("q('.pause[data-warning]')?.ariaLabel.includes('Sem espaço') && firstSnapshot===JSON.stringify(state())"));
  await press('.pause[data-warning]');
  assert(await js("q('[data-save-notice]').innerText.includes('Sem espaço')"));
  await js('Storage.prototype.setItem=window.write');
  await press('#pauseMenu #save');
  await press('[data-act=retry-save]');
  await press('#closeModal');
  assert(await js("q('#pauseMenu').open&&!q('.pause[data-warning]')&&q('[data-save-notice]').hidden&&run().phase==='battle'"));
  console.log('PASS quota warning clears only after saving the checkpoint');
}
